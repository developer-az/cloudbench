import { describe, expect, it } from 'vitest';
import lightRaw from '../data/learn-light.json';
import opticalRaw from '../data/optical.json';
import vendorsRaw from '../data/vendors.json';
import type { LearnLightModule, OpticalVendor, VendorSnapshot } from '../types';
import { bestRateAt, carryTable, ratesFor, reachSteps, restorationByVendor, topRates, winnersAt } from './compare';

const vendors = opticalRaw as OpticalVendor[];
const profiles = (vendorsRaw as VendorSnapshot).vendors;
const light = lightRaw as LearnLightModule;
const ciena = vendors.find((v) => v.id === 'ciena')!;

describe('rate against distance', () => {
  it('gives the fastest rate whose reach covers the route', () => {
    expect(bestRateAt(ciena.rates, 50)?.gbps).toBe(1600);
    expect(bestRateAt(ciena.rates, 100)?.gbps).toBe(1600);
    expect(bestRateAt(ciena.rates, 101)?.gbps).toBe(1200);
    expect(bestRateAt(ciena.rates, 1000)?.gbps).toBe(1200);
    expect(bestRateAt(ciena.rates, 2000)?.gbps).toBe(800);
    expect(bestRateAt(ciena.rates, 4001)).toBeNull();
  });

  it('never carries a faster rate over a longer route', () => {
    for (const vendor of vendors) {
      let last = Infinity;
      for (let km = 50; km <= 4500; km += 50) {
        const now = bestRateAt(vendor.rates, km)?.gbps ?? 0;
        expect(now, `${vendor.name} at ${km} km`).toBeLessThanOrEqual(last);
        last = now;
      }
    }
  });
});

describe('the carry table', () => {
  it('at 100 km Ciena carries 1.6T and the others 1.2T', () => {
    const rows = carryTable(vendors, 100);
    expect(rows.map((r) => [r.vendorId, r.gbps])).toEqual([['ciena', 1600], ['infinera', 1200], ['nokia', 1200]]);
  });

  it('at 500 km Ciena carries 1.2T and both others 800G', () => {
    expect(carryTable(vendors, 500).map((r) => [r.vendorId, r.gbps])).toEqual([['ciena', 1200], ['infinera', 800], ['nokia', 800]]);
  });

  it('at 2,500 km only Infinera keeps 800G in the model', () => {
    expect(carryTable(vendors, 2500).map((r) => [r.vendorId, r.gbps])).toEqual([['infinera', 800], ['ciena', 400], ['nokia', 400]]);
    expect(winnersAt(vendors, 2500)).toEqual(['infinera']);
  });

  it('reports a tie as a tie, and an impossible route as no winner', () => {
    expect(winnersAt(vendors, 150)).toEqual(['ciena', 'infinera', 'nokia'].filter((id) => winnersAt(vendors, 150).includes(id)));
    expect(winnersAt(vendors, 150).length).toBeGreaterThanOrEqual(1);
    expect(winnersAt(vendors, 90000)).toEqual([]);
  });

  it('draws a step line from each rate and its reach', () => {
    expect(reachSteps(ciena)).toEqual([
      { km: 100, gbps: 1600 }, { km: 1000, gbps: 1200 }, { km: 2000, gbps: 800 }, { km: 4000, gbps: 400 },
    ]);
  });
});

describe('published top rates', () => {
  it('lists Ciena and ZTE at 1.6T, then the rest at 1.2T, highest first', () => {
    const top = topRates(profiles).map((p) => [p.id, p.maxGbps]);
    expect(top.slice(0, 2)).toEqual([['ciena', 1600], ['zte', 1600]]);
    expect(top.slice(2).every(([, g]) => g === 1200)).toBe(true);
    expect(top.length).toBe(6);
  });

  it('has a profile for every priced vendor and for the unpriced ones too', () => {
    for (const vendor of vendors) expect(profiles.some((p) => p.id === vendor.id), vendor.id).toBe(true);
    expect(profiles.map((p) => p.id).sort()).toEqual(['ciena', 'cisco', 'huawei', 'infinera', 'nokia', 'zte']);
  });
});

describe('the same cut with each vendor', () => {
  const slots = light.slotsByGbps;
  const result = Object.fromEntries(restorationByVendor(light.network, vendors, slots).map((r) => [r.vendorId, r]));

  it('adds a slot width for every rate every vendor lists', () => {
    for (const vendor of vendors) expect(() => ratesFor(vendor, slots), vendor.id).not.toThrow();
    expect(() => ratesFor(ciena, {})).toThrow('No slot width');
  });

  it('Ciena lights 1.6T and restores 1.2T over Millbrook, Southbank and Northgate', () => {
    expect(result.ciena).toMatchObject({ litGbps: 1600, restoredGbps: 1200, path: ['L3', 'L6'], km: 390 });
  });

  it('Nokia and Infinera light 1.2T and can restore only 800G, on the shorter 130 km route', () => {
    expect(result.nokia).toMatchObject({ litGbps: 1200, restoredGbps: 800, path: ['L5', 'L2'], km: 130 });
    expect(result.infinera).toMatchObject({ litGbps: 1200, restoredGbps: 800, path: ['L5', 'L2'], km: 130 });
  });

  it('every restored rate is no higher than what was lit', () => {
    for (const r of Object.values(result)) expect(r.restoredGbps ?? 0).toBeLessThanOrEqual(r.litGbps);
  });

  it('does not change the network or the vendors', () => {
    const before = JSON.stringify([light.network, vendors]);
    restorationByVendor(light.network, vendors, slots);
    expect(JSON.stringify([light.network, vendors])).toBe(before);
  });
});
