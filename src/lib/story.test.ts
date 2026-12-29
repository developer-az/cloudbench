import { describe, expect, it } from 'vitest';
import { REFERENCE_STOPS, resolveExhibitTarget, sectionLabel, sectionWhy, STORY_STOPS } from '../exhibit/router';
import { OPTICAL_DEFAULT, opticalOutcome, runOptical, shorterRouteNote } from './optical-restoration';
import { nextPlace, validPlace } from './resume';
import { BACKUP_KM, SERVICE_KM, storyPrice } from './story-price';

describe('the price of the story’s own link', () => {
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

const stops = [...STORY_STOPS, ...REFERENCE_STOPS];

describe('continuing where you left off', () => {
  it('follows the section being read and keeps it on the opening', () => {
    expect(nextPlace(null, 'exhibit-top', 'exhibit-top')).toBeNull();
    let place = nextPlace(null, 'arena', 'exhibit-top');
    place = nextPlace(place, 'exhibit-top', 'exhibit-top');
    expect(place).toBe('arena');
    expect(nextPlace(place, 'exhibit-bench', 'exhibit-top')).toBe('exhibit-bench');
  });

  it('ignores a stored place the page no longer has', () => {
    const ids = stops.map((stop) => stop.id);
    expect(validPlace('exhibit-cost', ids)).toBe('exhibit-cost');
    expect(validPlace('removed-section', ids)).toBeNull();
    expect(validPlace(null, ids)).toBeNull();
  });
});

describe('section names', () => {
  it('gives every stop one unique name, a reason and a working link', () => {
    expect(new Set(stops.map((stop) => stop.label)).size).toBe(13);
    for (const stop of stops) {
      expect(sectionLabel(stop.id)).toBe(stop.label);
      expect(sectionWhy(stop.id)).toMatch(/\.$/);
      const target = resolveExhibitTarget(stop.hash);
      expect([target.act, target.scrollId]).toContain(stop.id);
    }
  });

  it('opens the new price and nearest-cloud links', () => {
    expect(resolveExhibitTarget('#link-price')).toMatchObject({ act: 'exhibit-cost', scrollId: 'link-price' });
    expect(resolveExhibitTarget('#nearest-cloud')).toMatchObject({ act: 'exhibit-bench', scrollId: 'nearest-cloud' });
  });
});
