import { describe, expect, it } from 'vitest';
import cienaRaw from '../data/ciena.json';
import glossaryRaw from '../data/glossary.json';
import scenariosRaw from '../data/scenarios.json';
import type { CienaSnapshot, Scenario } from '../types';

const glossary = glossaryRaw as Array<{ term: string; group: string; plain: string }>;
const optical = (cienaRaw as CienaSnapshot).glossary;
const scenarios = scenariosRaw as Scenario[];

describe('glossary data', () => {
  it('keeps every cloud and optical term unique and defined', () => {
    for (const list of [glossary, optical, [...glossary, ...optical]]) {
      const terms = list.map((item) => item.term.toLowerCase());
      expect(new Set(terms).size).toBe(terms.length);
    }
    for (const item of [...glossary, ...optical]) expect(item.plain.length, item.term).toBeGreaterThan(20);
    expect(new Set(glossary.map((item) => item.group))).toEqual(new Set(['cloud', 'optical', 'measurement']));
  });
});

describe('scenarios data', () => {
  it('describes runnable workloads and wires', () => {
    expect(scenarios.length).toBeGreaterThan(0);
    expect(new Set(scenarios.map((item) => item.id)).size).toBe(scenarios.length);
    for (const scenario of scenarios) {
      expect(scenario.workload.vcpu, scenario.id).toBeGreaterThan(0);
      expect(scenario.workload.hoursPerMonth, scenario.id).toBeLessThanOrEqual(744);
      expect(scenario.wire.distanceKm, scenario.id).toBeGreaterThan(0);
      expect([1, 3, 5]).toContain(scenario.wire.years);
    }
  });
});
