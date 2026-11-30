import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import opticalRaw from '../data/optical.json';
import vendorsRaw from '../data/vendors.json';
import type { OpticalVendor, VendorSnapshot } from '../types';

const snapshot = vendorsRaw as VendorSnapshot;
const optical = opticalRaw as OpticalVendor[];

describe('optical vendor board', () => {
  it('compares six vendors with unique ids', () => {
    expect(snapshot.vendors).toHaveLength(6);
    expect(new Set(snapshot.vendors.map((vendor) => vendor.id)).size).toBe(6);
  });

  it('links every vendor and states what it sells', () => {
    for (const vendor of snapshot.vendors) {
      expect(vendor.source).toMatch(/^https:\/\//);
      expect(vendor.platform.length).toBeGreaterThan(3);
      expect(vendor.portfolio.length).toBeGreaterThan(30);
      expect(vendor.record.length).toBeGreaterThan(10);
      expect(vendor.maxGbps).toBeGreaterThan(0);
      if (vendor.maxReachKm != null) expect(vendor.maxReachKm).toBeGreaterThan(0);
      else expect(vendor.maxNote.toLowerCase()).toContain('not published');
    }
  });

  it('ships a logo for every vendor', () => {
    for (const vendor of snapshot.vendors) {
      const logo = resolve(process.cwd(), 'public/logos', `${vendor.id}.svg`);
      expect(existsSync(logo), `missing ${logo}`).toBe(true);
    }
  });

  it('prices only the vendors with a full rate ladder', () => {
    const priced = new Set(optical.map((vendor) => vendor.id));
    for (const id of ['ciena', 'nokia', 'infinera']) expect(priced.has(id)).toBe(true);
    for (const id of ['huawei', 'zte', 'cisco']) expect(priced.has(id)).toBe(false);
  });
});
