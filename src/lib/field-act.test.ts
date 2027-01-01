import { describe, expect, it } from 'vitest';
import {
  FIELD_ORDER,
  FIELD_POINTS,
  FIELD_STATUS,
  headToHeadReach,
  logScale,
  profileFor,
  rateLabel,
  rateShort,
  sourceFor,
  stepPath,
  topRateVerdict,
  vendorSourceIds,
} from './field-act';

describe('field act evidence', () => {
  it('resolves every source behind every mark and status', () => {
    for (const point of FIELD_POINTS) {
      expect(point.sourceIds.length).toBeGreaterThan(0);
      for (const id of point.sourceIds) expect(sourceFor(id).url).toMatch(/^https:\/\//);
    }
    for (const id of FIELD_ORDER) {
      for (const sourceId of vendorSourceIds(id)) expect(sourceFor(sourceId).readOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(FIELD_STATUS[id].text.length).toBeGreaterThan(10);
      expect(profileFor(id).name.length).toBeGreaterThan(1);
    }
  });

  it('never gives Huawei or ZTE a reach, and keeps rate-only marks without km', () => {
    for (const point of FIELD_POINTS) {
      if (point.vendorId === 'huawei' || point.vendorId === 'zte') expect(point.km).toBeNull();
      if (point.basis === 'listed') expect(point.km).toBeNull();
      else expect(point.km).toBeGreaterThan(0);
    }
  });

  it('only draws model tables for Ciena, Nokia and Infinera', () => {
    const modeled = new Set(FIELD_POINTS.filter((p) => p.basis === 'model').map((p) => p.vendorId));
    expect([...modeled].sort()).toEqual(['ciena', 'infinera', 'nokia']);
  });
});

describe('field act helpers', () => {
  it('formats rates', () => {
    expect(rateLabel(1600)).toBe('1.6 Tb/s');
    expect(rateLabel(1000)).toBe('1 Tb/s');
    expect(rateLabel(800)).toBe('800 Gb/s');
    expect(rateShort(1200)).toBe('1.2T');
    expect(rateShort(400)).toBe('400G');
  });

  it('maps a log scale end to end', () => {
    const x = logScale(10, 10_000, 0, 300);
    expect(x(10)).toBeCloseTo(0);
    expect(x(100)).toBeCloseTo(100);
    expect(x(10_000)).toBeCloseTo(300);
    expect(x(1)).toBeCloseTo(0);
    expect(() => logScale(0, 10, 0, 1)).toThrow();
  });

  it('draws a reach table as steps, shortest reach first', () => {
    const d = stepPath(
      [
        { gbps: 800, reachKm: 2000 },
        { gbps: 1600, reachKm: 100 },
      ],
      (km) => km,
      (gbps) => gbps,
      50,
    );
    expect(d).toBe('M50.0 1600.0 H100.0 V800.0 H2000.0');
    expect(stepPath([], (km) => km, (g) => g, 50)).toBe('');
  });

  it('compares reach at the highest rate both publish', () => {
    const nokia = headToHeadReach(FIELD_POINTS, 'nokia')!;
    expect(nokia.gbps).toBe(1200);
    expect(nokia.base.km).toBe(1000);
    expect(nokia.rival.km).toBe(118);
    expect(nokia.base.basis).toBe('model');
    expect(nokia.rival.basis).toBe('model');

    const cisco = headToHeadReach(FIELD_POINTS, 'cisco')!;
    expect(cisco.gbps).toBe(800);
    expect(cisco.rival).toMatchObject({ basis: 'trial', km: 1387 });
    expect(cisco.base).toMatchObject({ basis: 'trial', km: 2104 });

    expect(headToHeadReach(FIELD_POINTS, 'huawei')).toBeNull();
    expect(headToHeadReach(FIELD_POINTS, 'zte')).toBeNull();
  });

  it('words the top-rate comparison both ways', () => {
    expect(topRateVerdict('Nokia', 1200, 'Ciena', 1600)).toBe('Ciena publishes 400 Gb/s more per wavelength.');
    expect(topRateVerdict('ZTE', 1600, 'Ciena', 1600)).toBe('Same top published rate as Ciena.');
    expect(topRateVerdict('X', 2000, 'Ciena', 1600)).toBe('X publishes 400 Gb/s more per wavelength than Ciena.');
  });
});
