import { describe, expect, it } from 'vitest';
import data from '../data/learn-incident.json';
import lightRaw from '../data/learn-light.json';
import type { LearnIncidentModule, LearnLightModule } from '../types';
import { alarmsFor, correlate, sharedRisk } from './alarms';
import {
  gridCell,
  outcomeFor,
  rankRisks,
  riskBand,
  riskScore,
  timeline,
  type Level,
  type Risk,
} from './incident';
import { act, failSpan, initialState, type Lightpath, type SimState } from './rwa';

const module = data as LearnIncidentModule;
const light = lightRaw as LearnLightModule;
const { risks, runbook, background } = module;
const { network, rates } = light;
const byId = (id: string) => risks.find((risk) => risk.id === id)!;

function lit(diverse: boolean): SimState {
  let state = initialState(network);
  state = act(state, { type: 'provision', request: { id: 'P1', from: 'MIL', to: 'NOR', gbps: 1600 } }, rates);
  const request = { id: 'P2', from: 'MIL', to: 'NOR', gbps: 800 };
  return act(state, { type: 'provision', request: diverse ? { ...request, avoid: ['L1'] } : request }, rates);
}

describe('risk scores and bands', () => {
  it('scores and bands all five risks', () => {
    const got = risks.map((r) => [r.id, riskScore(r), riskBand(riskScore(r))]);
    expect(got).toEqual([
      ['shared', 9, 'high'],
      ['aerial', 6, 'high'],
      ['feed', 4, 'medium'],
      ['spare', 3, 'medium'],
      ['labels', 3, 'medium'],
    ]);
  });

  it('puts the band edges at 2, 3, 4 and 6', () => {
    expect([1, 2].map(riskBand)).toEqual(['low', 'low']);
    expect([3, 4].map(riskBand)).toEqual(['medium', 'medium']);
    expect([6, 9].map(riskBand)).toEqual(['high', 'high']);
  });
});

describe('ranking', () => {
  it('orders by score, then impact, then name', () => {
    expect(rankRisks(risks).map((r) => r.id)).toEqual(['shared', 'aerial', 'feed', 'spare', 'labels']);
  });

  it('breaks a score tie by higher impact: the spare card (impact 3) above the labels (impact 1)', () => {
    expect(riskScore(byId('spare'))).toBe(riskScore(byId('labels')));
    const ranked = rankRisks(risks).map((r) => r.id);
    expect(ranked.indexOf('spare')).toBeLessThan(ranked.indexOf('labels'));
  });

  it('breaks a full tie by name', () => {
    const a: Risk = { id: 'a', name: 'Alpha', likelihood: 2, impact: 2 };
    const b: Risk = { id: 'b', name: 'Beta', likelihood: 2, impact: 2 };
    expect(rankRisks([b, a]).map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('never moves a risk down when its likelihood or impact is raised', () => {
    for (const risk of risks) {
      const before = rankRisks(risks).findIndex((r) => r.id === risk.id);
      for (const field of ['likelihood', 'impact'] as const) {
        if (risk[field] === 3) continue;
        const raised = risks.map((r) => (r.id === risk.id ? { ...r, [field]: (r[field] + 1) as Level } : r));
        expect(rankRisks(raised).findIndex((r) => r.id === risk.id)).toBeLessThanOrEqual(before);
      }
    }
  });

  it('does not change its input', () => {
    const before = JSON.stringify(risks);
    rankRisks(risks);
    expect(JSON.stringify(risks)).toBe(before);
  });
});

describe('grid', () => {
  it('finds the risks in a cell', () => {
    expect(gridCell(risks, 3, 3).map((r) => r.id)).toEqual(['shared']);
    expect(gridCell(risks, 1, 1)).toEqual([]);
  });

  it('places every risk in exactly one cell', () => {
    let seen = 0;
    for (const l of [1, 2, 3] as const) for (const i of [1, 2, 3] as const) seen += gridCell(risks, l, i).length;
    expect(seen).toBe(risks.length);
  });
});

describe('runbook', () => {
  it('has the four steps in order', () => {
    expect(runbook.map((s) => s.id)).toEqual(['triage', 'contain', 'communicate', 'root-cause']);
  });

  it('gives every step exactly one best choice, one costly and one worse', () => {
    for (const step of runbook) expect(step.choices.map((c) => c.quality).sort(), step.id).toEqual(['best', 'costly', 'worse']);
  });

  it('finds a chosen outcome and throws on an unknown one', () => {
    expect(outcomeFor(runbook, 'contain', 'restore').quality).toBe('best');
    expect(() => outcomeFor(runbook, 'contain', 'nope')).toThrow();
  });

  it('reads the picks back in runbook order, skipping unpicked steps', () => {
    const lines = timeline(runbook, { 'root-cause': 'blame', triage: 'wait' });
    expect(lines.length).toBe(2);
    expect(lines[0]).toMatch(/^1\. triage: Wait for the customer/);
    expect(lines[1]).toMatch(/^2\. root-cause: Blame the on-call/);
  });
});

describe('alarms from a cut', () => {
  it('both lightpaths on L1: 2 + (2 endpoints × 2 alarms) × 2 lightpaths + 1 unrelated = 11 alarms', () => {
    const state = lit(false);
    const alarms = alarmsFor(state.network, state.lightpaths, 'L1', background);
    expect(alarms.length).toBe(2 + 4 * 2 + 1);
    expect(alarms[0]!.severity).toBe('critical');
    expect(new Set(alarms.map((a) => a.id)).size).toBe(alarms.length);
  });

  it('with diverse routes only P1 is lost: 2 + 4 + 1 = 7 alarms', () => {
    const state = lit(true);
    expect(state.lightpaths.find((l) => l.id === 'P2')!.path).toEqual(['L5', 'L2']);
    expect(alarmsFor(state.network, state.lightpaths, 'L1', background).length).toBe(2 + 4 + 1);
  });

  it('correlates every cut-related alarm to one root cause and leaves the unrelated one alone', () => {
    const state = lit(false);
    const alarms = alarmsFor(state.network, state.lightpaths, 'L1', background);
    const result = correlate(alarms, state.network, state.lightpaths, 'L1');
    expect(result.root.text).toBe('Fiber cut on span L1, between Millbrook and Northgate');
    expect(result.explained.length).toBe(10);
    expect(result.unexplained.map((a) => a.kind)).toEqual(['amp-low']);
    expect(result.explained.length + result.unexplained.length).toBe(alarms.length);
  });

  it('raises intermediate-node alarms when the cut span is in the middle of a route', () => {
    const lp: Lightpath = { id: 'PX', from: 'SOU', to: 'NOR', gbps: 800, path: ['L4', 'L2'], start: 16, width: 2, state: 'up' };
    const alarms = alarmsFor(network, [lp], 'L2');
    expect(alarms.filter((a) => a.kind === 'channel').map((a) => a.node)).toEqual(['EAS']);
  });

  it('does not change what it is given', () => {
    const state = lit(false);
    const before = JSON.stringify({ n: state.network, l: state.lightpaths });
    alarmsFor(state.network, state.lightpaths, 'L1', background);
    expect(JSON.stringify({ n: state.network, l: state.lightpaths })).toBe(before);
    expect(failSpan(state.network, 'L1')).not.toBe(state.network);
  });
});

describe('shared risk', () => {
  it('finds L1 carrying both lightpaths when they share a span', () => {
    expect(sharedRisk(lit(false).lightpaths)).toEqual([{ spanId: 'L1', ids: ['P1', 'P2'] }]);
  });

  it('finds none when the routes are diverse', () => {
    expect(sharedRisk(lit(true).lightpaths)).toEqual([]);
  });
});
