import { describe, expect, it } from 'vitest';
import { atlasCamera, atlasLabel, atlasPinGroups, manualCamera, MAX_ZOOM, moveCamera } from './atlas-layout';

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

  it('zooms around the anchor, drags by pixels and never leaves the map', () => {
    const box = [0, 0, 1000, 500] as const;
    const whole = atlasCamera(box, 400, 300, []);
    const anchor = { x: 260, y: 140 };
    const under = { x: (anchor.x - whole.x) / whole.scale, y: (anchor.y - whole.y) / whole.scale };
    const near = manualCamera(box, 400, 300, moveCamera(box, 400, 300, whole, { factor: 4, anchor }));
    expect(under.x * near.scale + near.x).toBeCloseTo(anchor.x);
    expect(under.y * near.scale + near.y).toBeCloseTo(anchor.y);
    const dragged = manualCamera(box, 400, 300, moveCamera(box, 400, 300, near, { by: { x: 20, y: -10 } }));
    expect(dragged.x - near.x).toBeCloseTo(20);
    expect(dragged.y - near.y).toBeCloseTo(-10);
    const edge = manualCamera(box, 400, 300, moveCamera(box, 400, 300, near, { by: { x: 9000, y: 9000 } }));
    expect(edge.x).toBeCloseTo(0);
    expect(edge.y).toBeCloseTo(0);
    expect(manualCamera(box, 400, 300, moveCamera(box, 400, 300, near, { factor: .01 }))).toEqual(whole);
    expect(moveCamera(box, 400, 300, near, { factor: 99 }).zoom).toBe(MAX_ZOOM);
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
