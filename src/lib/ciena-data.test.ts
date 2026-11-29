import { describe, expect, it } from 'vitest';
import cienaRaw from '../data/ciena.json';
import type { CienaSnapshot } from '../types';

const ciena = cienaRaw as CienaSnapshot;

describe('Ciena chapter data', () => {
  it('follows the signal from a client port to a client port', () => {
    expect(ciena.stages.length).toBe(8);
    expect(ciena.stages[0]!.name).toBe('Client port');
    expect(ciena.stages[ciena.stages.length - 1]!.name).toBe('Client out');
    for (const stage of ciena.stages) {
      expect(stage.plain.length).toBeGreaterThan(80);
      expect(stage.hardware.length).toBeGreaterThan(5);
    }
  });

  it('links every product, deployment and software card', () => {
    for (const product of ciena.products) expect(product.link).toMatch(/^https:\/\//);
    for (const deployment of ciena.deployments) expect(deployment.link).toMatch(/^https:\/\//);
    for (const software of ciena.software) expect(software.link).toMatch(/^https:\/\//);
  });

  it('cites a source for every company fact', () => {
    expect(ciena.facts.length).toBeGreaterThanOrEqual(5);
    for (const fact of ciena.facts) {
      expect(fact.source).toMatch(/^https:\/\//);
      expect(fact.note.length).toBeGreaterThan(20);
    }
  });

  it('keeps the glossary and source table long enough to be useful', () => {
    expect(ciena.glossary.length).toBeGreaterThanOrEqual(10);
    expect(ciena.sources.length).toBeGreaterThanOrEqual(10);
    for (const source of ciena.sources) expect(source.url).toMatch(/^https:\/\//);
    for (const item of ciena.glossary) expect(item.plain.length).toBeGreaterThan(30);
  });
});
