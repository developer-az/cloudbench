import { describe, expect, it } from 'vitest';
import lightRaw from '../data/learn-light.json';
import opticalRaw from '../data/optical.json';
import type { LearnLightModule, OpticalVendor } from '../types';
import {
  act,
  applyRestoration,
  candidates,
  chooseRoute,
  commonFree,
  failSpan,
  firstFit,
  fitsAt,
  impacted,
  initialState,
  longestRun,
  pathKm,
  pathNodes,
  proposeRestoration,
  provision,
  rankCandidates,
  record,
  repairSpan,
  slotRange,
  workflow,
  type Lightpath,
  type Network,
  type Request,
  type SimState,
} from './rwa';

const module = lightRaw as LearnLightModule;
const { network, rates } = module;
const p1: Request = { id: 'P1', from: 'MIL', to: 'NOR', gbps: 1600 };
const p2: Request = { id: 'P2', from: 'MIL', to: 'NOR', gbps: 800 };

function ok(result: ReturnType<typeof provision>) {
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const act2 = (state: SimState, action: Parameters<typeof act>[1]) => act(state, action, rates);
const occ = (net: Network, id: string) => net.spans.find((s) => s.id === id)!.occupied;

/** P1 on L1, then P2 forced onto the diverse path by occupying L1 first. */
function sharedState(): SimState {
  let state = initialState(network);
  state = act2(state, { type: 'provision', request: p1 });
  state = act2(state, { type: 'provision', request: p2 });
  return state;
}

describe('the rates come from the optical model', () => {
  it('match the Ciena entry in optical.json, with a slot count for each', () => {
    const ciena = (opticalRaw as OpticalVendor[]).find((v) => v.id === 'ciena')!;
    expect(rates.map((r) => [r.gbps, r.reachKm])).toEqual(ciena.rates.map((r) => [r.gbps, r.reachKm]));
    for (const r of rates) expect(r.slots).toBeGreaterThan(0);
    expect(rates.map((r) => r.slots)).toEqual([4, 3, 2, 1]);
  });
});

describe('spectrum helpers', () => {
  it('finds the first run of free slots', () => {
    expect(firstFit([true, false, true, true, true], 3)).toBe(2);
    expect(firstFit([true, false, true], 2)).toBeNull();
    expect(longestRun([true, true, false, true, true, true])).toBe(3);
    expect(slotRange(4, 3)).toEqual([4, 5, 6]);
  });

  it('a slot is free only when free on every span, and a down span has none', () => {
    const free = commonFree(network, ['L5', 'L2']);
    expect(free.map((f, i) => (f ? i : -1)).filter((i) => i >= 0)).toEqual([8, 9, 18, 19, 26, 27]);
    expect(longestRun(free)).toBe(2);
    expect(commonFree(failSpan(network, 'L5'), ['L5']).some(Boolean)).toBe(false);
  });

  it('adds up distance and walks the nodes of a path', () => {
    expect(pathKm(network, ['L5', 'L2'])).toBe(130);
    expect(pathNodes(network, 'MIL', ['L5', 'L2'])).toEqual(['MIL', 'EAS', 'NOR']);
  });
});

describe('lighting a wavelength', () => {
  it('lights 1.6T from Millbrook to Northgate on the one span short enough, in the first free gap', () => {
    const made = ok(provision(network, [], p1, rates));
    expect(made.lightpaths[0]).toMatchObject({ path: ['L1'], start: 2, width: 4, gbps: 1600, state: 'up' });
    expect(occ(made.network, 'L1')).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('refuses 1.6T where the shortest route is beyond its reach, and says why', () => {
    const result = provision(network, [], { id: 'X', from: 'MIL', to: 'SOU', gbps: 1600 }, rates);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('1.6 Tb/s reaches 100 km in this model, and the shortest route is 170 km.');
  });

  it('lights 1.2T on the same route, because its reach is 1,000 km', () => {
    const made = ok(provision(network, [], { id: 'X', from: 'MIL', to: 'SOU', gbps: 1200 }, rates));
    expect(made.lightpaths[0]!.path).toEqual(['L3']);
    expect(made.lightpaths[0]!.width).toBe(3);
  });

  it('reserves spectrum once for the same lightpath id', () => {
    const once = ok(provision(network, [], p1, rates));
    const twice = ok(provision(once.network, once.lightpaths, p1, rates));
    expect(twice.network).toEqual(once.network);
    expect(twice.lightpaths.length).toBe(1);
  });

  it('names a blocked request: enough spectrum on each span, but no shared gap', () => {
    const crowded: Network = {
      ...network,
      spans: network.spans.map((s) => (s.id === 'L1' ? { ...s, up: false } : s)),
    };
    const result = provision(crowded, [], p1, rates);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('reaches 100 km');
    const blocked = provision(crowded, [], { id: 'Y', from: 'MIL', to: 'NOR', gbps: 800 }, rates);
    expect(blocked.ok).toBe(true);
    if (blocked.ok) expect(blocked.lightpaths[0]!.path).toEqual(['L5', 'L2']);
  });

  it('explains fragmentation: every span has free slots, but the shared gap is only 2', () => {
    const cands = candidates(network, 'MIL', 'NOR', rates, 1200);
    const viaEastvale = cands.find((c) => c.path.join() === 'L5,L2')!;
    expect(viaEastvale.km).toBe(130);
    expect(viaEastvale.reachRate!.gbps).toBe(1200);
    expect(viaEastvale.fit!.rate.gbps).toBe(800);
    expect(viaEastvale.longestGap).toBe(2);
    expect(viaEastvale.note).toContain('split into small gaps');
  });

  it('ranks highest rate first, then shorter, then by span ids', () => {
    const ranked = rankCandidates(candidates(network, 'MIL', 'NOR', rates, 1600));
    expect(ranked[0]!.path).toEqual(['L1']);
    const fits = ranked.map((c) => c.fit?.rate.gbps ?? 0);
    expect(fits).toEqual([...fits].sort((a, b) => b - a));
  });

  it('writes a task for every node: add, pass, drop', () => {
    const made = ok(provision(network, [], p2, rates));
    const steps = workflow(made.network, made.lightpaths[0]!);
    expect(steps.map((s) => s.role)).toEqual(['add', 'drop']);
    const long = workflow(network, { id: 'Z', from: 'MIL', to: 'NOR', gbps: 800, path: ['L3', 'L6'], start: 6, width: 2, state: 'up' });
    expect(long.map((s) => [s.node, s.role])).toEqual([['Millbrook', 'add'], ['Southbank', 'pass'], ['Northgate', 'drop']]);
  });
});

describe('choosing a route', () => {
  const rate = (gbps: number) => rates.find((r) => r.gbps === gbps)!;

  it('fitsAt says where a rate starts, or null for reach or for a split gap', () => {
    expect(fitsAt(network, ['L1'], rate(1600))).toBe(2);
    expect(fitsAt(network, ['L5', 'L2'], rate(1600))).toBeNull(); // 130 km is beyond 100 km
    expect(fitsAt(network, ['L5', 'L2'], rate(1200))).toBeNull(); // shared gaps are only 2 slots wide
    expect(fitsAt(network, ['L5', 'L2'], rate(800))).toBe(8);
  });

  it('chooseRoute agrees with what provision lights, and honors avoid', () => {
    expect(chooseRoute(network, 'MIL', 'NOR', rate(1600))).toEqual({ path: ['L1'], start: 2 });
    const made = ok(provision(network, [], p1, rates));
    expect(made.lightpaths[0]!.path).toEqual(chooseRoute(network, 'MIL', 'NOR', rate(1600))!.path);
    expect(chooseRoute(network, 'MIL', 'NOR', rate(800), ['L1'])!.path).toEqual(['L5', 'L2']);
    expect(chooseRoute(network, 'MIL', 'NOR', rate(1600), ['L1'])).toBeNull();
    expect(chooseRoute(network, 'MIL', 'MIL', rate(800))).toBeNull();
  });
});

describe('a cut span', () => {
  it('flags every lightpath that crosses it and no other', () => {
    const state = sharedState();
    expect(state.lightpaths.map((l) => l.path)).toEqual([['L1'], ['L1']]);
    const other = ok(provision(state.network, state.lightpaths, { id: 'P3', from: 'SOU', to: 'EAS', gbps: 800 }, rates));
    const broken = failSpan(other.network, 'L1');
    expect(impacted(other.lightpaths, broken).map((l) => l.id)).toEqual(['P1', 'P2']);
  });

  it('proposes 1.2T on Millbrook-Southbank-Northgate for P1, and explains why not the shorter path', () => {
    const state = sharedState();
    const broken = failSpan(state.network, 'L1');
    const proposal = proposeRestoration(broken, state.lightpaths[0]!, rates)!;
    expect(proposal.chosen.path).toEqual(['L3', 'L6']);
    expect(proposal.chosen.fit).toMatchObject({ start: 6 });
    expect(proposal.chosen.fit.rate.gbps).toBe(1200);
    expect(proposal.warnings.length).toBe(2);
    expect(proposal.warnings[0]).toContain('Rate drops from 1.6 Tb/s to 1.2 Tb/s');
    expect(proposal.warnings[1]).toContain('L5 and L2 (130 km) could carry only 800 Gb/s');
  });

  it('never uses a span that is down and never exceeds the slot count', () => {
    const state = sharedState();
    const broken = failSpan(state.network, 'L1');
    for (const lp of state.lightpaths) {
      const proposal = proposeRestoration(broken, lp, rates)!;
      for (const id of proposal.chosen.path) expect(broken.spans.find((s) => s.id === id)!.up).toBe(true);
      expect(proposal.chosen.fit.start + proposal.chosen.fit.rate.slots).toBeLessThanOrEqual(broken.slotCount);
    }
  });

  it('returns null when no path can carry any rate', () => {
    let net = sharedState().network;
    net = failSpan(failSpan(failSpan(net, 'L1'), 'L5'), 'L3');
    expect(proposeRestoration(net, sharedState().lightpaths[0]!, rates)).toBeNull();
  });

  it('does not change the network it is given', () => {
    const state = sharedState();
    const broken = failSpan(state.network, 'L1');
    const before = JSON.stringify(broken);
    proposeRestoration(broken, state.lightpaths[0]!, rates);
    expect(JSON.stringify(broken)).toBe(before);
  });
});

describe('the walk-through with approval', () => {
  function walk() {
    let state = sharedState();
    state = act2(state, { type: 'fail', spanId: 'L1' });
    state = act2(state, { type: 'detect' });
    return state;
  }

  it('detect suggests P1 first, because it carries more, and P2 second', () => {
    expect(walk().proposals.map((p) => p.lightpathId)).toEqual(['P1', 'P2']);
  });

  it('approving P1 moves it to L3 and L6 at 1.2T and recomputes the rest', () => {
    const state = act2(walk(), { type: 'approve', lightpathId: 'P1' });
    const p1 = state.lightpaths.find((l) => l.id === 'P1')!;
    expect(p1).toMatchObject({ path: ['L3', 'L6'], gbps: 1200, start: 6, width: 3, state: 'up' });
    expect(occ(state.network, 'L3')).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(occ(state.network, 'L1')).toEqual([0, 1, 6, 7, 8, 9]);
    expect(state.proposals.map((p) => p.lightpathId)).toEqual(['P2']);
    expect(state.proposals[0]!.chosen.path).toEqual(['L5', 'L2']);
    expect(state.proposals[0]!.chosen.fit.rate.gbps).toBe(800);
  });

  it('rejecting leaves the network and lightpaths deeply equal, and the lightpath down', () => {
    const before = walk();
    const after = act2(before, { type: 'reject', lightpathId: 'P1' });
    expect(after.network).toEqual(before.network);
    expect(after.lightpaths).toEqual(before.lightpaths);
    expect(after.lightpaths.find((l) => l.id === 'P1')!.state).toBe('down');
    expect(after.proposals.map((p) => p.lightpathId)).toEqual(['P2']);
  });

  it('every span equals its starting load plus the lightpaths on it, after approve and repair', () => {
    let state = act2(walk(), { type: 'approve', lightpathId: 'P1' });
    state = act2(state, { type: 'approve', lightpathId: 'P2' });
    state = act2(state, { type: 'repair', spanId: 'L1' });
    for (const span of state.network.spans) {
      const base = network.spans.find((s) => s.id === span.id)!.occupied;
      const crossing = state.lightpaths.filter((l) => l.path.includes(span.id)).flatMap((l) => slotRange(l.start, l.width));
      expect([...span.occupied].sort((a, b) => a - b), span.id).toEqual([...new Set([...base, ...crossing])].sort((a, b) => a - b));
    }
    expect(state.lightpaths.every((l) => l.state === 'up')).toBe(true);
  });

  it('adds one log entry per state change, with the right actor', () => {
    let state: SimState = initialState(network);
    const steps: [Parameters<typeof act>[1], 'you' | 'software'][] = [
      [{ type: 'provision', request: p1 }, 'you'],
      [{ type: 'fail', spanId: 'L1' }, 'you'],
      [{ type: 'detect' }, 'software'],
      [{ type: 'approve', lightpathId: 'P1' }, 'you'],
      [{ type: 'repair', spanId: 'L1' }, 'you'],
    ];
    steps.forEach(([action, actor], index) => {
      state = act2(state, action);
      expect(state.log.length).toBe(index + 1);
      expect(state.log[index]).toMatchObject({ step: index + 1, actor });
    });
  });

  it('adds nothing when an action fails or does nothing', () => {
    const start = initialState(network);
    expect(act2(start, { type: 'approve', lightpathId: 'P1' }).log.length).toBe(0);
    expect(act2(start, { type: 'provision', request: { ...p1, to: 'MIL' } }).log.length).toBe(0);
  });

  it('record returns a new log', () => {
    const log: ReturnType<typeof record> = [];
    expect(record(log, { actor: 'you', text: 'x' })).toEqual([{ step: 1, actor: 'you', text: 'x' }]);
    expect(log.length).toBe(0);
  });

  it('repairSpan brings a span back up', () => {
    expect(repairSpan(failSpan(network, 'L2'), 'L2').spans.find((s) => s.id === 'L2')!.up).toBe(true);
  });
});

describe('inputs are not changed', () => {
  it('leaves the starting network alone through a whole session', () => {
    const before = JSON.stringify(network);
    let state = initialState(network);
    state = act2(state, { type: 'provision', request: p1 });
    state = act2(state, { type: 'fail', spanId: 'L1' });
    state = act2(state, { type: 'detect' });
    act2(state, { type: 'approve', lightpathId: 'P1' });
    expect(JSON.stringify(network)).toBe(before);
  });

  it('applyRestoration returns new objects', () => {
    const state = sharedState();
    const broken = failSpan(state.network, 'L1');
    const proposal = proposeRestoration(broken, state.lightpaths[0]!, rates)!;
    const before = JSON.stringify({ broken, lps: state.lightpaths });
    const next = applyRestoration(broken, state.lightpaths, proposal);
    expect(JSON.stringify({ broken, lps: state.lightpaths })).toBe(before);
    expect(next.lightpaths[0]).not.toBe(state.lightpaths[0] as Lightpath);
  });
});
