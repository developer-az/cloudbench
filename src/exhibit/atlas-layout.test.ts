import { describe, expect, it } from 'vitest';
import { atlasCamera, atlasLabel, atlasPinGroups } from './atlas-layout';

describe('Atlas screen layout', () => {
  it('groups overlapping tap areas transitively without moving the underlying coordinates', () => {
    const pins = [15, 47, 83, 140].map((x) => ({ point: { x, y: 30 } }));
    expect(atlasPinGroups(pins)).toEqual([pins.slice(0, 3), pins.slice(3)]);
    expect(atlasPinGroups(pins, 20)).toEqual(pins.map((pin) => [pin]));
  });
  it('fits both endpoints inside a phone frame and zooms a local route', () => {
    const geometry = [0, 0, 1000, 500] as const;
    const route = [{ x: 810, y: 50 }, { x: 850, y: 115 }];
    const camera = atlasCamera(geometry, 328, 300, route);
    expect(camera.scale).toBeGreaterThan(atlasCamera(geometry, 328, 300, []).scale);
    for (const pt of route) {
      expect(pt.x * camera.scale + camera.x).toBeGreaterThan(20);
      expect(pt.x * camera.scale + camera.x).toBeLessThan(308);
      expect(pt.y * camera.scale + camera.y).toBeGreaterThan(20);
      expect(pt.y * camera.scale + camera.y).toBeLessThan(280);
    }
  });

  it('wraps labels and refuses to cover a marker or another label', () => {
    const nearEdge = { x: 310, y: 90 };
    const marker = { x: 301, y: 81, w: 18, h: 18 };
    const first = atlasLabel(nearEdge, 'MBC Eastern Shore node · Salisbury', 328, 300, [marker])!;
    expect(first.lines.length).toBe(2);
    expect(first.x + first.w).toBeLessThan(328);
    const second = atlasLabel(nearEdge, 'MBC Annapolis node', 328, 300, [marker, first])!;
    expect(second.y >= first.y + first.h || second.y + second.h <= first.y).toBe(true);
    expect(atlasLabel(nearEdge, 'Ciena headquarters', 328, 300, [{ x: 0, y: 0, w: 328, h: 300 }])).toBeNull();
  });
});
