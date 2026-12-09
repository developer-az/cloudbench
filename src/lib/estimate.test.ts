import { describe, expect, it } from 'vitest';
import billRaw from '../data/bill.json';
import computeRaw from '../data/compute.json';
import type { BillExtras, ComputeSnapshot } from '../types';
import { compareWorkload, egressCost, postgresCost, serverlessCost, storageCost } from './estimate';
import { centsToNano, formatHourly, formatMonthly, formatPercent } from './money';

const snapshot = computeRaw as ComputeSnapshot;
const extras = billRaw as BillExtras;
const at = (vcpu: number, memoryGb: number, hoursPerMonth = 730, storageGb = 0, egressGb = 0) =>
  compareWorkload(snapshot, extras, { vcpu, memoryGb, hoursPerMonth, storageGb, egressGb });

const storageFor = (provider: 'AWS' | 'Azure' | 'GCP') =>
  extras.storage.find((s) => s.provider === provider)!;
const egressFor = (provider: 'AWS' | 'Azure' | 'GCP') =>
  extras.egress.find((e) => e.provider === provider)!;

describe('compareWorkload', () => {
  it('prices the same 2 vCPU / 8 GB shape on all three providers', () => {
    const offers = at(2, 8);
    expect(offers.map((o) => o.provider)).toEqual(['GCP', 'Azure', 'AWS']);
    expect(offers.map((o) => formatMonthly(o.monthlyNanoUsd))).toEqual([
      '$48.92',
      '$70.08',
      '$73.58',
    ]);
  });

  it('matches on the shape, not the instance name', () => {
    const offers = at(2, 8);
    expect(offers.map((o) => o.instance)).toEqual([
      'e2-standard-2',
      'Standard_D2s_v5',
      'm7i.large',
    ]);
    for (const offer of offers) {
      expect(offer.vcpu).toBeGreaterThanOrEqual(2);
      expect(offer.memoryGb).toBeGreaterThanOrEqual(8);
    }
  });

  it('picks the next size up when no instance fits exactly', () => {
    const offers = at(3, 8);
    expect(offers.map((o) => o.vcpu)).toEqual([4, 4, 4]);
    expect(formatMonthly(offers[0]!.monthlyNanoUsd)).toBe('$97.84');
  });

  it('scales linearly with the 4 and 8 vCPU sizes', () => {
    expect(at(4, 16).map((o) => formatMonthly(o.monthlyNanoUsd))).toEqual([
      '$97.84',
      '$140.16',
      '$147.17',
    ]);
    expect(at(8, 32).map((o) => formatMonthly(o.monthlyNanoUsd))).toEqual([
      '$195.67',
      '$280.32',
      '$294.34',
    ]);
  });

  it('measures every offer against the cheapest', () => {
    const [gcp, azure, aws] = at(2, 8);
    expect(gcp!.vsCheapestNanoUsd).toBe(0);
    expect(formatMonthly(azure!.vsCheapestNanoUsd)).toBe('$21.16');
    expect(formatMonthly(aws!.vsCheapestNanoUsd)).toBe('$24.67');
    expect(gcp!.shareOfMax).toBeCloseTo(48918336600 / 73584000000, 6);
    expect(aws!.shareOfMax).toBe(1);
  });

  it('uses the hours given, not a fixed month', () => {
    const offers = at(2, 8, 1);
    expect(offers[0]!.monthlyNanoUsd).toBe(67011420);
    expect(offers[0]!.hourlyNanoUsd).toBe(67011420);
  });

  it('adds storage and egress to the same workload', () => {
    const offers = at(2, 8, 730, 100, 500);
    const byName = Object.fromEntries(offers.map((o) => [o.provider, o]));

    expect(formatMonthly(byName.AWS!.storageNanoUsd)).toBe('$8.00');
    expect(formatMonthly(byName.AWS!.egressNanoUsd)).toBe('$36.00');
    expect(formatMonthly(byName.AWS!.monthlyNanoUsd)).toBe('$117.58');

    expect(formatMonthly(byName.Azure!.storageNanoUsd)).toBe('$9.60');
    expect(formatMonthly(byName.Azure!.egressNanoUsd)).toBe('$32.00');
    expect(formatMonthly(byName.Azure!.monthlyNanoUsd)).toBe('$111.68');

    expect(formatMonthly(byName.GCP!.egressNanoUsd)).toBe('$55.76');
    expect(formatMonthly(byName.GCP!.monthlyNanoUsd)).toBe('$114.68');
    expect(offers[0]!.provider).toBe('Azure');
  });

  it('returns nothing when no instance is big enough', () => {
    expect(at(16, 64)).toEqual([]);
  });
});

describe('storage and egress rules', () => {
  it('rounds Azure storage up to its 128 GB billing tier', () => {
    expect(formatMonthly(storageCost(storageFor('Azure'), 50))).toBe('$9.60');
    expect(formatMonthly(storageCost(storageFor('Azure'), 129))).toBe('$19.20');
  });

  it('bills AWS and GCP storage by the gigabyte', () => {
    expect(formatMonthly(storageCost(storageFor('AWS'), 50))).toBe('$4.00');
    expect(formatMonthly(storageCost(storageFor('GCP'), 50))).toBe('$5.00');
  });

  it('gives each provider its monthly egress allowance', () => {
    expect(egressCost(egressFor('AWS'), 50)).toBe(0);
    expect(egressCost(egressFor('GCP'), 0.5)).toBe(0);
    expect(formatMonthly(egressCost(egressFor('AWS'), 250))).toBe('$13.50');
    expect(formatMonthly(egressCost(egressFor('Azure'), 250))).toBe('$12.00');
    expect(formatMonthly(egressCost(egressFor('GCP'), 250))).toBe('$27.82');
  });
});

describe('formatting', () => {
  it('keeps the digits providers publish', () => {
    expect(formatHourly(67011420)).toBe('$0.0670');
    expect(formatHourly(100800000)).toBe('$0.1008');
    expect(formatMonthly(48918336600)).toBe('$48.92');
  });

  it('formats ratios as percentages', () => {
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(0.6663)).toBe('66.6%');
  });

  it('converts cents into the nano scale without losing a factor of a thousand', () => {
    expect(centsToNano(275_000)).toBe(2_750_000_000_000);
    expect(formatMonthly(centsToNano(275_000))).toBe('$2,750.00');
  });
});

describe('serverless', () => {
  const usage = { requests: 5_000_000, durationMs: 200, memoryMb: 512 };
  const priceFor = (provider: 'AWS' | 'Azure' | 'GCP') =>
    extras.serverless.find((s) => s.provider === provider)!;

  it('prices the same usage on each billing model', () => {
    expect(formatMonthly(serverlessCost(priceFor('AWS'), usage))).toBe('$9.33');
    expect(formatMonthly(serverlessCost(priceFor('Azure'), usage))).toBe('$9.00');
    expect(formatMonthly(serverlessCost(priceFor('GCP'), usage))).toBe('$27.25');
  });

  it('adds functions to the workload and reorders the providers', () => {
    const offers = compareWorkload(snapshot, extras, {
      vcpu: 2,
      memoryGb: 8,
      hoursPerMonth: 730,
      storageGb: 100,
      egressGb: 500,
      serverless: usage,
    });
    expect(offers.map((o) => formatMonthly(o.monthlyNanoUsd))).toEqual([
      '$120.68',
      '$126.92',
      '$141.93',
    ]);
    expect(formatMonthly(offers[1]!.vsCheapestNanoUsd)).toBe('$6.24');
  });
});
describe('managed Postgres', () => {
  const usage = { requests: 5_000_000, durationMs: 200, memoryMb: 512 };
  const priceFor = (provider: 'AWS' | 'Azure' | 'GCP') =>
    extras.postgres.find((p) => p.provider === provider)!;

  it('prices compute plus provisioned storage', () => {
    expect(formatMonthly(postgresCost(priceFor('AWS'), { hoursPerMonth: 730, storageGb: 100 }))).toBe(
      '$134.14',
    );
    expect(
      formatMonthly(postgresCost(priceFor('Azure'), { hoursPerMonth: 730, storageGb: 100 })),
    ).toBe('$141.44');
    expect(
      formatMonthly(postgresCost(priceFor('GCP'), { hoursPerMonth: 730, storageGb: 100 })),
    ).toBe('$118.18');
  });

  it('bills managed Postgres storage from the Postgres size, not the workload storage', () => {
    const postgres = { storageGb: 100 };
    const offerFor = (storageGb: number) =>
      compareWorkload(snapshot, extras, {
        vcpu: 2,
        memoryGb: 8,
        hoursPerMonth: 730,
        storageGb,
        egressGb: 0,
        postgres,
      }).find((o) => o.provider === 'AWS')!;

    const aws = offerFor(200);
    expect(aws.postgresNanoUsd).toBe(
      postgresCost(priceFor('AWS'), { hoursPerMonth: 730, storageGb: 100 }),
    );
    expect(offerFor(50).postgresNanoUsd).toBe(aws.postgresNanoUsd);
  });

  it('adds the database to the workload and reorders AWS and Azure', () => {
    const offers = compareWorkload(snapshot, extras, {
      vcpu: 2,
      memoryGb: 8,
      hoursPerMonth: 730,
      storageGb: 100,
      egressGb: 500,
      serverless: usage,
      postgres: { storageGb: 100 },
    });
    expect(offers.map((o) => o.provider)).toEqual(['GCP', 'AWS', 'Azure']);
    expect(offers.map((o) => formatMonthly(o.monthlyNanoUsd))).toEqual([
      '$260.11',
      '$261.06',
      '$262.12',
    ]);
  });
});