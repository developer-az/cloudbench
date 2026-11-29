import { describe, expect, it } from 'vitest';
import vendorsRaw from '../data/optical.json';
import type { OpticalVendor, WireRoute } from '../types';
import { formatCents } from './money';
import { compareWire, wireCurve } from './wire';

const vendors = vendorsRaw as OpticalVendor[];
const base: WireRoute = {
  distanceKm: 500,
  capacityGbps: 3200,
  protected: false,
  years: 3,
  transponderCostCents: 1_800_000,
  fiberPerKmMonthCents: 250,
};

describe('compareWire', () => {
  it('prices the route on every vendor, cheapest first', () => {
    const offers = compareWire(vendors, base);
    expect(offers.map((o) => o.vendor.name)).toEqual(['Ciena', 'Nokia', 'Infinera']);
    expect(offers.map((o) => o.rate.gbps)).toEqual([1200, 800, 800]);
    expect(offers.map((o) => o.wavelengths)).toEqual([3, 4, 4]);
    expect(offers.map((o) => formatCents(o.monthlyCents))).toEqual([
      '$2,750.00',
      '$3,250.00',
      '$3,250.00',
    ]);
  });

  it('explains the price: transponders plus fibre', () => {
    const [ciena] = compareWire(vendors, base);
    expect(ciena!.transponders).toBe(3);
    expect(formatCents(ciena!.monthlyCapexCents)).toBe('$1,500.00');
    expect(formatCents(ciena!.monthlyFiberCents)).toBe('$1,250.00');
    expect(ciena!.latencyMs).toBeCloseTo(2.5, 6);
  });

  it('doubles the line side when protected', () => {
    const unprotected = compareWire(vendors, base)[0]!;
    const protectedRoute = compareWire(vendors, { ...base, protected: true })[0]!;
    expect(protectedRoute.transponders).toBe(unprotected.transponders * 2);
    expect(formatCents(protectedRoute.monthlyCents)).toBe('$4,250.00');
  });

  it('changes the winner when reach forces regeneration', () => {
    const offers = compareWire(vendors, { ...base, distanceKm: 2500 });
    expect(offers[0]!.vendor.name).toBe('Infinera');
    expect(offers[0]!.regenerators).toBe(0);
    expect(offers[0]!.transponders).toBe(4);
    expect(offers.find((o) => o.vendor.name === 'Ciena')!.regenerators).toBe(1);
    expect(offers.find((o) => o.vendor.name === 'Ciena')!.transponders).toBe(8);
  });

  it('keeps 800G with regeneration while it beats slowing down to 400G', () => {
    const offers = compareWire(vendors, { ...base, distanceKm: 6000 });
    expect(offers.every((o) => o.rate.gbps === 800)).toBe(true);
    expect(offers.every((o) => o.wavelengths === 4)).toBe(true);
    expect(offers[0]!.vendor.name).toBe('Infinera');
    expect(offers[0]!.regenerators).toBe(1);
    expect(offers[0]!.transponders).toBe(8);
    expect(offers.find((o) => o.vendor.name === 'Ciena')!.regenerators).toBe(2);
    expect(offers.find((o) => o.vendor.name === 'Ciena')!.transponders).toBe(12);
  });

  it('returns nothing when there are no platforms to compare', () => {
    expect(compareWire([], base)).toEqual([]);
  });

  it('rounds the transponders up, never down', () => {
    const offers = compareWire(vendors, { ...base, capacityGbps: 3201 });
    expect(offers[0]!.wavelengths).toBe(3); // 3 x 1.2T = 3.6T
    expect(offers[1]!.wavelengths).toBe(5); // 5 x 800G = 4T
  });
});

describe('wireCurve', () => {
  it('samples every step and matches the exact price at a step', () => {
    const curve = wireCurve(vendors, base, 1000, 100);
    expect(curve.map((p) => p.km)).toEqual([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
    const exact = compareWire(vendors, { ...base, distanceKm: 500 })[0]!.monthlyCents;
    expect(curve.find((p) => p.km === 500)!.cents).toBe(exact);
  });

  it('is not flat: distance changes the price', () => {
    const curve = wireCurve(vendors, base, 6000, 100);
    expect(new Set(curve.map((p) => p.cents)).size).toBeGreaterThan(3);
    expect(curve[curve.length - 1]!.cents).toBeGreaterThan(curve[0]!.cents);
  });
});