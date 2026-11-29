import { describe, expect, it } from 'vitest';
import raw from '../data/compute.json';
import type { ComputeSnapshot } from '../types';
import { compareCompute } from './estimate';
import { centsToNano, formatHourly, formatMonthly, formatPercent } from './money';

const snapshot = raw as ComputeSnapshot;
const at = (vcpu: number, memoryGb: number, hoursPerMonth = 730) =>
  compareCompute(snapshot, { vcpu, memoryGb, hoursPerMonth });

describe('compareCompute', () => {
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
    const offers = compareCompute(snapshot, { vcpu: 2, memoryGb: 8, hoursPerMonth: 1 });
    expect(offers[0]!.monthlyNanoUsd).toBe(67011420);
    expect(offers[0]!.hourlyNanoUsd).toBe(67011420);
  });

  it('returns nothing when no instance is big enough', () => {
    expect(at(16, 64)).toEqual([]);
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
