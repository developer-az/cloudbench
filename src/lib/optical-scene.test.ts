import { describe, expect, it } from 'vitest';
import { equipmentGeometry, FIBER_LAYERS, fiberScene, networkGeometry, project } from './optical-scene';
import { OPTICAL_DEFAULT, opticalBackup, runOptical } from './optical-restoration';

describe('optical models', () => {
  it('keeps the signal path and raised control geometry while changing the selected equipment', () => {
    const coherent = equipmentGeometry('coherent');
    const control = equipmentGeometry('control');
    const active = (scene: typeof coherent) => scene.labels.filter(({ tone }) => tone === 'active').map(({ text }) => text);
    expect(active(coherent)).toEqual(['2 Into light']);
    expect(active(control)).toEqual(['Software']);
    expect(control.faces.map(({ points }) => points)).toEqual(coherent.faces.map(({ points }) => points));
    expect(control.labels.find(({ text }) => text === 'Software')!.point[1])
      .toBeGreaterThan(control.labels.find(({ text }) => text === '2 Into light')!.point[1]);
    expect(equipmentGeometry('line', { stage: 'coherent', year: '2016' }).labels.map(({ text }) => text))
      .toEqual(['1 Data in', '2 Into light', '3 Onto fiber', 'Software', 'Changed in 2016']);
  });
  it('projects depth with perspective and changes the view when orbiting', () => {
    const camera = { yaw: 0, pitch: 0, zoom: 1 };
    expect(project([90, 20, 150], camera)[0]).toBeGreaterThan(project([90, 20, -150], camera)[0]);
    expect(project([90, 20, 0], { ...camera, yaw: Math.PI / 2 })[0]).toBeCloseTo(320);
  });
  it('steps three coaxial fiber layers back and draws them from far to near on either side', () => {
    const { coating, cladding, core } = FIBER_LAYERS;
    expect([coating.r > cladding.r, cladding.r > core.r]).toEqual([true, true]);
    expect([cladding.from === coating.to, core.to > cladding.to]).toEqual([true, true]);
    const order = (yaw: number) => [...new Set(fiberScene({ yaw, pitch: .2, zoom: 1 }).map(({ layer }) => layer))];
    expect(order(-.5)).toEqual(['coating', 'cladding', 'core']);
    expect(order(.5)).toEqual(['core', 'cladding', 'coating']);
    // The coating is opaque and the glass is not, so the core stays visible inside it.
    const faces = fiberScene({ yaw: -.5, pitch: .2, zoom: 1 });
    expect(faces.filter(({ layer }) => layer === 'coating').every(({ opacity }) => opacity === 1)).toBe(true);
    expect(faces.filter(({ layer }) => layer === 'cladding').every(({ opacity }) => opacity < 1)).toBe(true);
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
