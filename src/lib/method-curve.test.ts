import { describe, expect, it } from 'vitest';
import vendorsRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import { buildCurveSamples, buildCurveSteps, sandboxRoute, thinCurveSamples } from './method-curve';
import { compareWire } from './wire';

const vendors = vendorsRaw as OpticalVendor[];
const samples = buildCurveSamples(vendors, 3, 1_800_000, 250);

describe('buildCurveSamples', () => {
  it('samples every integer kilometre from 100 to 6000', () => {
    expect(samples.length).toBe(5901);
  });

  it('shows the equipment jump between 3000 and 3001 km', () => {
    expect(samples.find((s) => s.km === 3000)?.cents).toBe(950000);
    expect(samples.find((s) => s.km === 3001)?.cents).toBe(1150250);
  });

  it('prices each sample as the cheapest offer on the sandbox route', () => {
    const offer = compareWire(vendors, sandboxRoute(3000, 3, 1_800_000, 250))[0];
    expect(offer?.monthlyCents).toBe(950000);
  });
});

describe('buildCurveSteps', () => {
  it('lists at most six steps, the 3001 km jump first', () => {
    const steps = buildCurveSteps(samples);
    expect(steps[0]).toMatchObject({ km: 3001, delta: 200250 });
    expect(steps.length).toBeLessThanOrEqual(6);
    expect(steps.map((s) => s.km)).toContain(3001);
  });

  it('has no fibre-only steps when transponders are free', () => {
    expect(buildCurveSteps(buildCurveSamples(vendors, 3, 0, 250))).toEqual([]);
  });
});

describe('thinCurveSamples', () => {
  it('keeps both sides of the equipment jump while thinning', () => {
    const thinned = thinCurveSamples(samples);
    const kms = thinned.map((s) => s.km);
    expect(kms).toContain(3000);
    expect(kms).toContain(3001);
    expect(thinned.length).toBeGreaterThanOrEqual(100);
    expect(thinned.length).toBeLessThanOrEqual(1200);
  });
});
