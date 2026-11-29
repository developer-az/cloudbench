import { describe, expect, it } from 'vitest';
import billRaw from '../data/bill.json';
import interconnectRaw from '../data/interconnect.json';
import type { BillExtras, InterconnectSnapshot, Provider } from '../types';
import { egressCost } from './estimate';
import {
  breakEvenTb,
  compareOnramps,
  circuitCount,
  formatTb,
  interconnectCost,
  lineTbPerCircuit,
  sliderFromTb,
  tbFromSlider,
  tbPerCircuit,
} from './interconnect';
import { formatMonthly } from './money';

const bill = billRaw as BillExtras;
const snapshot = interconnectRaw as InterconnectSnapshot;

const egressFor = (provider: Provider) => bill.egress.find((e) => e.provider === provider)!;
const priceFor = (provider: Provider) => snapshot.prices.find((p) => p.provider === provider)!;
const planFor = (provider: Provider, gbps: number) =>
  priceFor(provider).plans.find((p) => p.gbps === gbps)!;

describe('internet egress tiers', () => {
  it('changes the rate only for volume past each boundary', () => {
    // 20 TB: the band to 10,240 GB at $0.09, the rest at $0.085, after the 100 GB allowance.
    expect(formatMonthly(egressCost(egressFor('AWS'), 20_000))).toBe('$1,742.20');
    // 20 TB: 10 TB at $0.08, the rest at $0.07, after 100 GB free.
    expect(formatMonthly(egressCost(egressFor('Azure'), 20_000))).toBe('$1,493.00');
  });

  it('is cheaper than a flat first-tier rate at volume', () => {
    const flat = 20_000 * 90_000_000;
    expect(egressCost(egressFor('AWS'), 20_000)).toBeLessThan(flat);
  });

  it('converts GCP gibibytes rather than calling them gigabytes', () => {
    // 1,000 GB is 931.32 GiB, not 1,000.
    expect(formatMonthly(egressCost(egressFor('GCP'), 1_000))).toBe('$111.64');
  });
});

describe('circuit capacity', () => {
  it('carries 2,628 TB a month on a 10 Gbps line at 80%', () => {
    expect(lineTbPerCircuit(10)).toBeCloseTo(3285, 6);
    expect(tbPerCircuit(10, 0.8)).toBeCloseTo(2628, 6);
    expect(circuitCount(2_000, 2628)).toBe(1);
    expect(circuitCount(3_000, 2628)).toBe(2);
    expect(circuitCount(0, 2628)).toBe(1);
  });

  it('multiplies the fixed fee by the number of circuits', () => {
    const aws = priceFor('AWS');
    const one = interconnectCost(aws, planFor('AWS', 10), 1_000 * 1000, 1);
    const two = interconnectCost(aws, planFor('AWS', 10), 1_000 * 1000, 2);
    expect(two.fixedNanoUsd).toBe(one.fixedNanoUsd * 2);
    expect(formatMonthly(one.fixedNanoUsd)).toBe('$1,642.50');
  });
});

describe('on-ramp comparison', () => {
  it('prices the same 10 Gbps circuit on all three clouds', () => {
    const offers = compareOnramps(bill.egress, snapshot, 100, 10);
    const fixed = Object.fromEntries(
      offers.map((o) => [o.price.provider, formatMonthly(o.fixedNanoUsd)]),
    );
    expect(fixed).toEqual({
      AWS: '$1,642.50',
      Azure: '$4,765.10',
      GCP: '$1,772.44',
    });
  });

  it('drops GCP at 1 Gbps, because it does not sell one', () => {
    const offers = compareOnramps(bill.egress, snapshot, 100, 1);
    const gcp = offers.find((o) => o.price.provider === 'GCP')!;
    expect(gcp.plan).toBeNull();
    expect(gcp.totalNanoUsd).toBe(0);
    expect(offers[offers.length - 1]!.price.provider).toBe('GCP');
    expect(formatMonthly(offers[0]!.fixedNanoUsd)).toBe('$219.00');
  });

  it('drops Azure at 100 Gbps, because that is a different product', () => {
    const offers = compareOnramps(bill.egress, snapshot, 100, 100);
    expect(offers.find((o) => o.price.provider === 'Azure')!.plan).toBeNull();
    expect(offers.find((o) => o.price.provider === 'GCP')!.plan).not.toBeNull();
  });

  it('says the internet is cheaper at low volume', () => {
    for (const offer of compareOnramps(bill.egress, snapshot, 1, 10)) {
      expect(offer.internetNanoUsd).toBeLessThan(offer.totalNanoUsd);
      expect(offer.savedNanoUsd).toBeLessThan(0);
    }
  });

  it('says the circuit is cheaper at high volume', () => {
    for (const offer of compareOnramps(bill.egress, snapshot, 1_000, 10)) {
      expect(offer.totalNanoUsd).toBeLessThan(offer.internetNanoUsd);
      expect(offer.savedNanoUsd).toBeGreaterThan(0);
    }
  });

  it('finds a different break-even on each cloud and circuit size', () => {
    const perCircuit = tbPerCircuit(10, 0.8);
    const breakEven = (provider: Provider, gbps: number) =>
      breakEvenTb(egressFor(provider), priceFor(provider), planFor(provider, gbps), perCircuit)!;

    expect(breakEven('AWS', 10)).toBeGreaterThan(20);
    expect(breakEven('AWS', 10)).toBeLessThan(30);
    expect(breakEven('GCP', 10)).toBeGreaterThan(22);
    expect(breakEven('GCP', 10)).toBeLessThan(32);
    expect(breakEven('Azure', 10)).toBeGreaterThan(130);
    expect(breakEven('Azure', 10)).toBeLessThan(150);

    // The 1 Gbps port pays for itself far sooner than the 10 Gbps one.
    expect(breakEven('AWS', 1)).toBeLessThan(5);
    expect(breakEven('Azure', 1)).toBeLessThan(breakEven('Azure', 10));
  });

  it('adds circuits as volume passes the ceiling', () => {
    const atTen = compareOnramps(bill.egress, snapshot, 3_000, 10);
    for (const offer of atTen) expect(offer.circuits).toBe(2);

    const atOne = compareOnramps(bill.egress, snapshot, 1_000, 1);
    const aws = atOne.find((o) => o.price.provider === 'AWS')!;
    expect(aws.circuits).toBe(4);
    expect(aws.utilization).toBeCloseTo(0.761, 2);
  });

  it('round-trips the logarithmic volume slider', () => {
    for (const tb of [10, 50, 100, 500, 4_000]) {
      expect(tbFromSlider(sliderFromTb(tb))).toBeCloseTo(tb, 0);
    }
    expect(formatTb(2_628)).toBe('2,628 TB');
  });
});
