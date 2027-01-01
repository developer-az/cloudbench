import { describe, expect, it } from 'vitest';
import {
  OPTICAL_DEFAULT, OPTICAL_RATES, opticalBackup, opticalOutcome, opticalReplayHash, parseOpticalReplay, routeBoard, runOptical,
  type OpticalInputs, type OpticalStage,
} from './optical-restoration';
import { assessRestoration, commonFree, fitsAt, longestRun, spanById } from './rwa';

describe('Chesapeake optical restoration drill', () => {
  it('provisions 800G, flags the line cut, and moves the reservation to slots 10–12 on both restoration spans', () => {
    const { start, provision, cut, restore } = runOptical(OPTICAL_DEFAULT, 'restore');
    expect(provision?.lightpaths[0]).toMatchObject({ path: ['L1'], start: 4, width: 3, gbps: 800, state: 'up' });
    expect(cut?.lightpaths[0]?.state).toBe('down');
    expect(spanById(cut!.network, 'L1').up).toBe(false);
    expect(restore?.lightpaths[0]).toMatchObject({ path: ['L3', 'L6'], start: 10, width: 3, gbps: 800, state: 'up' });
    expect(spanById(restore!.network, 'L1').occupied).toEqual(spanById(start!.network, 'L1').occupied);
    for (const id of ['L3', 'L6']) {
      const before = spanById(start!.network, id).occupied;
      expect(spanById(restore!.network, id).occupied).toEqual([...before, 10, 11, 12].sort((a, b) => a - b));
    }
    expect(restore?.log.map(({ step, actor }) => [step, actor])).toEqual([
      [1, 'you'], [2, 'you'], [3, 'software'], [4, 'you'],
    ]);
  });

  it('rejects the Baltimore shortcut even though each span has room for 800G on its own', () => {
    const { cut } = runOptical(OPTICAL_DEFAULT, 'cut');
    const { options, network } = assessRestoration(cut!.network, cut!.lightpaths[0]!, OPTICAL_RATES);
    const shortcut = options.find((option) => option.path.join(',') === 'L5,L2')!;
    expect(shortcut).toMatchObject({ km: 130, longestGap: 0, fit: null });
    expect(shortcut.reachRate?.gbps).toBe(800);
    for (const span of shortcut.path) expect(longestRun(commonFree(network, [span]))).toBe(4);
    expect(options.find((option) => option.km === 560)?.reachRate).toBeNull();
  });

  it('keeps a fragmented mesh down until approval and then restores it at 400G', () => {
    const { cut, restore } = runOptical({ rate: 800, load: 'fragmented' }, 'restore');
    expect(cut?.lightpaths[0]?.state).toBe('down');
    expect(cut?.proposals[0]?.chosen).toMatchObject({ longestGap: 2, reachRate: { gbps: 800 } });
    expect(restore?.lightpaths[0]).toMatchObject({ path: ['L3', 'L6'], start: 6, width: 2, gbps: 400, state: 'up' });
  });

  it('keeps the service down when no detour fits and still exposes every surviving route', () => {
    const { cut, restore } = runOptical({ rate: 800, load: 'saturated' }, 'restore');
    expect(cut?.lightpaths[0]?.state).toBe('down');
    expect(cut?.proposals).toEqual([]);
    expect(restore).toBeUndefined();
    const { options } = assessRestoration(cut!.network, cut!.lightpaths[0]!, OPTICAL_RATES);
    expect(options.map((option) => [option.km, option.fit])).toEqual([[130, null], [390, null], [440, null], [560, null]]);
  });

  it('holds full-rate slots on disjoint spans and switches after the cut without adding capacity', () => {
    const inputs = { ...OPTICAL_DEFAULT, strategy: 'reserve' } as const;
    const frames = runOptical(inputs, 'restore');
    const held = opticalBackup(frames.provision)!;
    expect(held).toMatchObject({ path: ['L3', 'L6'], start: 10, width: 3, gbps: 800 });
    expect(held.path.some((id) => frames.provision!.lightpaths[0]!.path.includes(id))).toBe(false);
    expect(fitsAt(frames.start!.network, held.path, OPTICAL_RATES[0]!)).toBe(10);
    expect(fitsAt(frames.provision!.network, held.path, OPTICAL_RATES[0]!)).toBeNull();
    for (const id of held.path) {
      expect(spanById(frames.provision!.network, id).occupied)
        .toEqual([...spanById(frames.start!.network, id).occupied, 10, 11, 12].sort((a, b) => a - b));
      expect(spanById(frames.cut!.network, id)).toEqual(spanById(frames.provision!.network, id));
    }
    expect(frames.cut?.lightpaths[0]?.state).toBe('down');
    expect(opticalBackup(frames.cut)?.state).toBe('up');
    expect(frames.cut?.proposals).toEqual([]);
    expect(frames.restore).toBeUndefined();
    expect(opticalOutcome(frames)).toMatchObject({ atCut: 800, after: 800, outcome: 'Switched to reserved path' });
    expect(opticalOutcome(runOptical(OPTICAL_DEFAULT, 'restore'))).toMatchObject({ atCut: 0, after: 800 });
  });

  it.each([
    ['fragmented', 2, 400],
    ['saturated', 1, 0],
  ] as const)('holds nothing under %s load and uses the same best-effort outcome', (load, gap, after) => {
    const frames = runOptical({ rate: 800, load, strategy: 'reserve' }, 'restore');
    const unprotected = runOptical({ rate: 800, load }, 'restore');
    expect(opticalBackup(frames.provision)).toBeUndefined();
    expect(frames.provision?.message).toContain(`${gap} of the 3 required slots`);
    expect(frames.provision?.network).toEqual(unprotected.provision?.network);
    expect(frames.cut?.proposals).toEqual(unprotected.cut?.proposals);
    expect(opticalOutcome(frames)).toMatchObject({ atCut: 0, after });
  });

  const samples: [OpticalInputs, OpticalStage][] = [
    [OPTICAL_DEFAULT, 'start'],
    [OPTICAL_DEFAULT, 'provision'],
    [OPTICAL_DEFAULT, 'restore'],
    [{ load: 'fragmented', rate: 400 }, 'restore'],
    [{ load: 'fragmented', rate: 800 }, 'restore'],
    [{ load: 'saturated', rate: 800 }, 'cut'],
    [{ load: 'clear', rate: 800, strategy: 'reserve' }, 'cut'],
    [{ load: 'fragmented', rate: 800, strategy: 'reserve' }, 'restore'],
    [{ load: 'fragmented', rate: 400, strategy: 'reserve' }, 'cut'],
  ];

  it.each(samples)('reconstructs the same topology, service, proposals and log for %j at %s', (inputs, stage) => {
    const hash = opticalReplayHash(inputs, stage);
    const replay = parseOpticalReplay(hash);
    expect(replay).toEqual({ inputs, stage });
    expect(opticalReplayHash(replay!.inputs, replay!.stage)).toBe(hash);
    expect(runOptical(replay!.inputs, replay!.stage)).toEqual(runOptical(inputs, stage));
  });

  it.each([
    '#optical-restoration?',
    '#optical-restoration?%',
    '#optical-restoration?v=2&rate=800&load=clear&steps=provision',
    '#optical-restoration?v=1&rate=900&load=clear&steps=provision',
    '#optical-restoration?v=1&rate=800&load=unknown&steps=provision',
    '#optical-restoration?v=1&rate=800&load=clear&steps=cut.restore',
    '#optical-restoration?v=1&rate=800&load=clear&steps=provision.provision',
    '#optical-restoration?v=1&rate=800&load=clear&steps=provision&cut=L4',
    '#optical-restoration?v=1&rate=800&load=saturated&steps=provision.cut.restore',
  ])('rejects a bad or impossible replay: %s', (hash) => {
    expect(parseOpticalReplay(hash)).toBeNull();
  });

  it('keeps the v1 address byte-for-byte and rejects v2 actions that did not occur', () => {
    expect(opticalReplayHash(OPTICAL_DEFAULT, 'restore'))
      .toBe('#optical-restoration?v=1&rate=800&load=clear&steps=provision.cut.restore');
    expect(parseOpticalReplay('#optical-restoration?v=2&strategy=reserve&rate=800&load=clear&steps=provision.cut.restore')).toBeNull();
    expect(parseOpticalReplay('#optical-restoration?v=2&rate=800&load=clear&steps=provision.cut')).toBeNull();
  });

  it('shows every route with one verdict that agrees with what the controller did', () => {
    const board = (inputs: OpticalInputs, stage: OpticalStage) => routeBoard(runOptical(inputs, stage)[stage]!, inputs.rate);
    const states = (rows: ReturnType<typeof board>) => Object.fromEntries(rows.map((row) => [row.path.join('+'), row.state]));
    expect(board(OPTICAL_DEFAULT, 'start').map((row) => row.km)).toEqual([80, 130, 390, 440, 560]);
    expect(states(board(OPTICAL_DEFAULT, 'provision')).L1).toBe('carrying');
    const cut = states(board(OPTICAL_DEFAULT, 'cut'));
    expect(cut).toMatchObject({ L1: 'cut', 'L3+L6': 'pick' });
    expect(states(board(OPTICAL_DEFAULT, 'restore'))).toMatchObject({ L1: 'cut', 'L3+L6': 'carrying' });
    const reserve: OpticalInputs = { ...OPTICAL_DEFAULT, strategy: 'reserve' };
    expect(states(board(reserve, 'provision'))).toMatchObject({ L1: 'carrying', 'L3+L6': 'held' });
    expect(states(board(reserve, 'cut'))).toMatchObject({ L1: 'cut', 'L3+L6': 'carrying' });
    for (const rate of [800, 400] as const) for (const load of ['clear', 'fragmented', 'saturated'] as const) {
      const frames = runOptical({ rate, load }, 'restore');
      const rows = routeBoard(frames.cut!, rate);
      expect(rows.filter((row) => row.state === 'pick').map((row) => row.path)).toEqual(frames.cut!.proposals.map((item) => item.chosen.path));
      for (const row of rows) if (row.place) expect(row.free.slice(row.place.start, row.place.start + row.place.width).every(Boolean)).toBe(true);
    }
  });
});
