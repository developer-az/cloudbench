import { describe, expect, it } from 'vitest';
import { storyPlace, STORY } from '../exhibit/site';
import { OPTICAL_DEFAULT, opticalOutcome, runOptical, shorterRouteNote } from './optical-restoration';
import { BACKUP_KM, SERVICE_KM, storyPrice } from './story-price';

describe('the price in the last step', () => {
  it('prices the drill’s own link and its own backup path', () => {
    const { working, backup } = opticalOutcome(runOptical({ ...OPTICAL_DEFAULT, strategy: 'reserve' }, 'cut'));
    expect([working.from, working.to, working.gbps]).toEqual(['ASH', 'COL', 800]);
    expect(backup!.path).toEqual(['L3', 'L6']);
    expect([SERVICE_KM, BACKUP_KM]).toEqual([80, 390]);
  });

  it('charges one 800 Gb/s unit and the fiber of each path', () => {
    const { link, spare, withBackupCents } = storyPrice();
    for (const offer of [link, spare]) {
      expect(offer).toMatchObject({ wavelengths: 1, regenerators: 0, transponders: 1, monthlyCapexCents: 50_000 });
      expect(offer.rate.gbps).toBe(800);
    }
    expect([link.monthlyFiberCents, spare.monthlyFiberCents]).toEqual([20_000, 97_500]);
    expect([link.monthlyCents, spare.monthlyCents, withBackupCents]).toEqual([70_000, 147_500, 217_500]);
    // The sentence under the table says "more than twice" and "almost five times".
    expect(spare.monthlyCents / link.monthlyCents).toBeGreaterThan(2);
    expect(Math.round(BACKUP_KM / SERVICE_KM)).toBe(5);
  });
});

describe('why the shorter detour is not used', () => {
  it('names the missing shared slot, before and after recovery and with a reserved backup', () => {
    const note = 'Why not go through Baltimore? That route is shorter, at 130 km, but no slot, or lane of color, is free on both of its fibers.';
    expect(shorterRouteNote(runOptical(OPTICAL_DEFAULT, 'cut'))).toBe(note);
    expect(shorterRouteNote(runOptical(OPTICAL_DEFAULT, 'restore'))).toBe(note);
    expect(shorterRouteNote(runOptical({ ...OPTICAL_DEFAULT, strategy: 'reserve' }, 'cut'))).toBe(note);
  });

  it('says nothing before the cut', () => {
    expect(shorterRouteNote(runOptical(OPTICAL_DEFAULT, 'provision'))).toBeNull();
  });
});

describe('continuing the story', () => {
  it('keeps the last step while the reader is on the opening or in Explore', () => {
    expect(storyPlace(null, 'top')).toBeNull();
    expect(storyPlace(null, 'glossary')).toBeNull();
    let place = storyPlace(null, 'drill');
    for (const page of ['top', 'explore', 'learn-light', 'top'] as const) place = storyPlace(place, page);
    expect(place).toBe('drill');
    expect(storyPlace(place, 'backup')).toBe('backup');
    for (const step of STORY) expect(storyPlace('drill', step.page)).toBe(step.page);
  });
});
