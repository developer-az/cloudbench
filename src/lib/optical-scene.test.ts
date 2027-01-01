import { describe, expect, it } from 'vitest';
import { equipmentGeometry, fiberFaces, networkGeometry, project } from './optical-scene';
import { OPTICAL_DEFAULT, opticalBackup, runOptical } from './optical-restoration';

describe('optical models', () => {
  it('keeps the signal path and raised control geometry while changing the selected equipment', () => {
    const coherent = equipmentGeometry('coherent');
    const control = equipmentGeometry('control');
    expect(coherent.labels.find(({ text }) => text.startsWith('◆'))?.text).toBe('◆ 2 · Coherent');
    expect(control.labels.find(({ text }) => text.startsWith('◆'))?.text).toBe('◆ Control');
    expect(control.faces.map(({ points }) => points)).toEqual(coherent.faces.map(({ points }) => points));
    expect(control.labels.find(({ text }) => text === '◆ Control')!.point[1])
      .toBeGreaterThan(control.labels.find(({ text }) => text === '2 · Coherent')!.point[1]);
    expect(equipmentGeometry('line', 'coherent').labels.map(({ text }) => text))
      .toEqual(['1 · Client', '★ 2 · Coherent', '◆ 3 · Line', 'Control']);
  });
  it('projects depth with perspective and changes the view when orbiting', () => {
    const camera = { yaw: 0, pitch: 0, zoom: 1 };
    expect(project([90, 20, 150], camera)[0]).toBeGreaterThan(project([90, 20, -150], camera)[0]);
    expect(project([90, 20, 0], { ...camera, yaw: Math.PI / 2 })[0]).toBeCloseTo(320);
    const fiber = fiberFaces(false).flatMap(({ points }) => points);
    expect(new Set(fiber.map(([x]) => x)).size).toBe(4);
    expect(new Set(fiber.map(([, y, z]) => Math.round(Math.hypot(y, z))))).toEqual(new Set([23, 46, 65]));
    expect(fiberFaces(true).length).toBeGreaterThan(fiberFaces(false).length);
  });

  it('takes working, failed and restored spans from the drill frames', () => {
    const frames = runOptical(OPTICAL_DEFAULT, 'restore');
    const view = (stage: 'provision' | 'cut' | 'restore') => {
      const frame = frames[stage]!;
      return networkGeometry(frame.network, frame.lightpaths[0]);
    };
    expect(view('provision')).toMatchObject({ carrying: ['L1'], cut: [] });
    expect(view('cut')).toMatchObject({ carrying: [], cut: ['L1'] });
    expect(view('restore')).toMatchObject({ carrying: ['L3', 'L6'], cut: ['L1'] });
    const reserved = runOptical({ ...OPTICAL_DEFAULT, strategy: 'reserve' }, 'cut').cut!;
    expect(networkGeometry(reserved.network, opticalBackup(reserved))).toMatchObject({ carrying: ['L3', 'L6'], cut: ['L1'] });
  });
});
