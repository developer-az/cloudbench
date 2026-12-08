import { describe, expect, it } from 'vitest';
import opticalRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import {
  BENCH_CITIES,
  BENCH_MAX_KM,
  BENCH_MIN_KM,
  BENCH_ORIGIN_ID,
  benchDistanceKm,
  benchRoutes,
  distanceKm,
} from './bench';

const vendors = opticalRaw as OpticalVendor[];
const city = (id: string) => BENCH_CITIES.find((c) => c.id === id)!;
const origin = city(BENCH_ORIGIN_ID);

describe('Bench cities', () => {
  it('has 8 unique ids, one of them the origin', () => {
    expect(BENCH_CITIES).toHaveLength(8);
    expect(new Set(BENCH_CITIES.map((c) => c.id)).size).toBe(8);
    expect(BENCH_CITIES.filter((c) => c.id === BENCH_ORIGIN_ID)).toHaveLength(1);
  });

  it('keeps every coordinate inside the continental US', () => {
    for (const { id, lat, lon } of BENCH_CITIES) {
      expect(lat, id).toBeGreaterThanOrEqual(24);
      expect(lat, id).toBeLessThanOrEqual(50);
      expect(lon, id).toBeGreaterThanOrEqual(-125);
      expect(lon, id).toBeLessThanOrEqual(-66);
    }
  });
});

describe('distanceKm', () => {
  it('lands in the expected range from Ashburn', () => {
    const ranges: [string, number, number][] = [
      ['new-york', 300, 400],
      ['atlanta', 800, 950],
      ['chicago', 900, 1050],
      ['dallas', 1800, 2000],
      ['denver', 2300, 2500],
      ['seattle', 3600, 3850],
      ['los-angeles', 3600, 3850],
    ];
    for (const [id, min, max] of ranges) {
      const km = distanceKm(origin, city(id));
      expect(km, id).toBeGreaterThanOrEqual(min);
      expect(km, id).toBeLessThanOrEqual(max);
    }
  });

  it('is symmetric and zero for the same city', () => {
    for (const a of BENCH_CITIES) {
      expect(distanceKm(a, a), a.id).toBe(0);
      for (const b of BENCH_CITIES) expect(distanceKm(a, b), `${a.id}-${b.id}`).toBeCloseTo(distanceKm(b, a), 9);
    }
  });
});

describe('benchDistanceKm', () => {
  it('rounds once, from the raw distance, to the step', () => {
    expect(benchDistanceKm(124.6, 50)).toBe(100);
    expect(benchDistanceKm(125, 50)).toBe(150);
    expect(benchDistanceKm(3288, 50)).toBe(3300);
    expect(benchDistanceKm(350, 50)).toBe(350);
  });

  it('stays inside the budget bounds', () => {
    expect(benchDistanceKm(25, 50)).toBe(100);
    expect(benchDistanceKm(7000, 50)).toBe(6000);
  });

  it('keeps whole kilometres at the default step', () => {
    expect(benchDistanceKm(124.6)).toBe(125);
  });
});

describe('benchRoutes', () => {
  it('prices one route to every other city, in order', () => {
    const routes = benchRoutes(vendors, 3200);
    expect(routes).toHaveLength(7);
    expect(routes.map((r) => r.city.id)).toEqual(
      BENCH_CITIES.filter((c) => c.id !== BENCH_ORIGIN_ID).map((c) => c.id),
    );
    const known = new Set(vendors.map((v) => v.id));
    for (const route of routes) {
      const { id } = route.city;
      expect(route.monthlyCents, id).toBeGreaterThan(0);
      expect(route.wavelengths, id).toBeGreaterThanOrEqual(1);
      expect(route.regenerators, id).toBeGreaterThanOrEqual(0);
      expect(route.distanceKm, id).toBe(Math.round(distanceKm(origin, route.city)));
      expect(known.has(route.vendorId), id).toBe(true);
    }
  });

  it('picks the cheapest platform even when it is not first in the input', () => {
    const vendor = (id: string, gbps: number): OpticalVendor => ({
      id,
      name: id,
      platform: id,
      role: 'test',
      rates: [{ gbps, reachKm: 10_000 }],
      source: 'test',
      note: 'test',
    });
    const slow = vendor('zz-slow', 400);
    const fast = vendor('zz-fast', 800);
    const slowOnly = benchRoutes([slow], 800);
    const routes = benchRoutes([slow, fast], 800);

    expect(routes).toHaveLength(7);
    routes.forEach((route, i) => {
      const { id } = route.city;
      expect(route.vendorId, id).toBe('zz-fast');
      expect(route.monthlyCents, id).toBeLessThan(slowOnly[i]!.monthlyCents);
      expect(route.wavelengths, id).toBe(Math.ceil(800 / 800));
    });
  });

  it('prices stepped distances inside the budget bounds', () => {
    for (const route of benchRoutes(vendors, 3200, 50)) {
      const { id } = route.city;
      expect(route.distanceKm % 50, id).toBe(0);
      expect(route.distanceKm, id).toBeGreaterThanOrEqual(BENCH_MIN_KM);
      expect(route.distanceKm, id).toBeLessThanOrEqual(BENCH_MAX_KM);
      expect(route.monthlyCents, id).toBeGreaterThan(0);
    }
  });

  it('is deterministic', () => {
    expect(benchRoutes(vendors, 3200)).toEqual(benchRoutes(vendors, 3200));
  });
});
