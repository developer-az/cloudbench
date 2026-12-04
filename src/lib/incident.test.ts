import { describe, expect, it } from 'vitest';
import data from '../data/learn-incident.json';
import type { LearnIncidentModule } from '../types';
import {
  blastRadius,
  gridCell,
  outcomeFor,
  rankRisks,
  riskBand,
  riskScore,
  timeline,
  type Level,
  type Risk,
} from './incident';

const module = data as LearnIncidentModule;
const { risks, systems, accounts, runbook } = module;
const byId = (id: string) => risks.find((risk) => risk.id === id)!;

describe('risk scores and bands', () => {
  it('scores and bands all five risks', () => {
    const got = risks.map((r) => [r.id, riskScore(r), riskBand(riskScore(r))]);
    expect(got).toEqual([
      ['reuse', 9, 'high'],
      ['shared', 6, 'high'],
      ['laptop', 4, 'medium'],
      ['backup', 3, 'medium'],
      ['printer', 3, 'medium'],
    ]);
  });

  it('puts the band edges at 2, 3, 4 and 6', () => {
    expect([1, 2].map(riskBand)).toEqual(['low', 'low']);
    expect([3, 4].map(riskBand)).toEqual(['medium', 'medium']);
    expect([6, 9].map(riskBand)).toEqual(['high', 'high']);
  });

  it('only produces scores that map to a band', () => {
    for (const l of [1, 2, 3] as const) for (const i of [1, 2, 3] as const) expect(riskBand(l * i)).toBeTruthy();
  });
});

describe('ranking', () => {
  it('orders by score, then impact, then name', () => {
    expect(rankRisks(risks).map((r) => r.id)).toEqual(['reuse', 'shared', 'laptop', 'backup', 'printer']);
  });

  it('breaks a score tie by higher impact: backup (impact 3) above printer (impact 1)', () => {
    expect(riskScore(byId('backup'))).toBe(riskScore(byId('printer')));
    const ranked = rankRisks(risks).map((r) => r.id);
    expect(ranked.indexOf('backup')).toBeLessThan(ranked.indexOf('printer'));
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
    expect(gridCell(risks, 3, 3).map((r) => r.id)).toEqual(['reuse']);
    expect(gridCell(risks, 1, 1)).toEqual([]);
  });

  it('places every risk in exactly one cell', () => {
    let seen = 0;
    for (const l of [1, 2, 3] as const) for (const i of [1, 2, 3] as const) seen += gridCell(risks, l, i).length;
    expect(seen).toBe(risks.length);
  });
});

describe('least privilege', () => {
  it('the narrow account exposes 1 system and 0 sensitive ones', () => {
    const r = blastRadius(accounts.narrow, systems);
    expect([r.exposed.length, r.sensitive.length]).toEqual([1, 0]);
  });

  it('the wide account exposes 4 systems and 3 sensitive ones', () => {
    const r = blastRadius(accounts.wide, systems);
    expect([r.exposed.length, r.sensitive.length]).toEqual([4, 3]);
  });
});

describe('runbook', () => {
  it('has the four steps in order', () => {
    expect(runbook.map((s) => s.id)).toEqual(['triage', 'contain', 'communicate', 'root-cause']);
  });

  it('gives every step exactly one best choice, one costly and one worse', () => {
    for (const step of runbook) {
      const q = step.choices.map((c) => c.quality).sort();
      expect(q, step.id).toEqual(['best', 'costly', 'worse']);
    }
  });

  it('finds a chosen outcome and throws on an unknown one', () => {
    expect(outcomeFor(runbook, 'contain', 'reset').quality).toBe('best');
    expect(() => outcomeFor(runbook, 'contain', 'nope')).toThrow();
  });

  it('reads the picks back in runbook order, skipping unpicked steps', () => {
    const lines = timeline(runbook, { 'root-cause': 'blame', triage: 'wait' });
    expect(lines.length).toBe(2);
    expect(lines[0]).toMatch(/^1\. triage: Wait and see$/);
    expect(lines[1]).toMatch(/^2\. root-cause: Blame Sam/);
  });
});
