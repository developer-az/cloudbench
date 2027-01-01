import { describe, expect, it } from 'vitest';
import page from '../../index.html?raw';
import { curvePath, nearestOn, pointOn, TALL, WIDE } from './light-route';

describe('opening scene', () => {
  it('draws the loading line on the same curve the opening uses', () => {
    expect(page).toContain(`d="${curvePath(WIDE.working)}"`);
    expect(page).toContain(`d="${curvePath(TALL.working)}"`);
  });

  it.each([['wide', WIDE], ['tall', TALL]] as const)('joins the %s detour to the same two cities', (_, scene) => {
    expect(scene.detour[0][0]).toEqual(scene.working[0]);
    expect(scene.detour[1][3]).toEqual(scene.working[3]);
    expect(scene.detour[0][3]).toEqual(scene.detour[1][0]);
  });

  it('finds the cut under the pointer', () => {
    const [x, y] = pointOn(WIDE.working, .4);
    const hit = nearestOn(WIDE.working, x * 1200, y * 800, 1200, 800);
    expect(hit.t).toBeCloseTo(.4, 2);
    expect(hit.distance).toBeLessThan(1);
  });
});
