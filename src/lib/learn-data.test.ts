import { describe, expect, it } from 'vitest';
import type { LearnModule } from '../types';
import { CHAPTERS } from './chapters';

const files = import.meta.glob<LearnModule>('../data/learn-*.json', { eager: true, import: 'default' });
const modules = Object.entries(files).map(([path, module]) => ({ path, module }));

const MAX_WORDS = 25;
const PRODUCT = /\b(PostgreSQL|Postgres|NIST|RFC ?\d+|ITU|Blue Planet|Ciena|AWS|Azure|Vitest|GitHub)\b/;
const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;
const HOST = /\b(?:[a-z0-9-]+\.)+(?:com|org|net|io|edu|gov|dev|app|co)\b/gi;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** Everything a reader sees, with the source table left out because real links belong there. */
function readerText(module: LearnModule): string {
  const { sources: _sources, ...rest } = module;
  return JSON.stringify(rest, (key, value) => (key === 'sourceIds' ? undefined : value));
}

describe('Learn module data', () => {
  it('finds at least one module and names each file after its slug', () => {
    expect(modules.length).toBeGreaterThan(0);
    for (const { path, module } of modules) expect(path).toMatch(new RegExp(`learn-${module.slug}\\.json$`));
  });

  it('has a data file for every chapter on the page, and for no other', () => {
    expect(modules.map(({ module }) => module.slug).sort()).toEqual(CHAPTERS.map((chapter) => chapter.slug).sort());
  });

  it('opens every chapter with a story of its own', () => {
    for (const { module } of modules) expect(module.story.length, module.slug).toBeGreaterThan(120);
  });

  it('gives every chapter an everyday comparison in two short sentences or fewer', () => {
    for (const { module } of modules) {
      const parts = sentences(module.plainWords);
      expect(parts.length, module.slug).toBeGreaterThanOrEqual(1);
      expect(parts.length, module.slug).toBeLessThanOrEqual(2);
      for (const sentence of parts) expect(words(sentence), `${module.slug}: ${sentence}`).toBeLessThanOrEqual(20);
    }
  });

  it('backs every "what Ciena says" card with a source that exists', () => {
    for (const { module } of modules) {
      expect(module.evidence.length, module.slug).toBeGreaterThanOrEqual(2);
      const known = new Set(module.sources.map((source) => source.id));
      for (const card of module.evidence) {
        expect(card.sourceIds.length, `${module.slug}: ${card.title}`).toBeGreaterThan(0);
        for (const id of card.sourceIds) expect(known.has(id), `${module.slug}: ${id}`).toBe(true);
      }
    }
  });

  it('keeps every first-layer sentence short', () => {
    for (const { module } of modules) {
      const first = [module.promise, module.story, module.plainWords, ...module.steps.map((step) => step.plain)];
      for (const sentence of first.flatMap(sentences)) {
        expect(words(sentence), `${module.slug}: "${sentence}"`).toBeLessThanOrEqual(MAX_WORDS);
      }
    }
  });

  it('gives every source an https link, a read date and the claim it backs', () => {
    for (const { module } of modules) {
      expect(module.sources.length).toBeGreaterThan(0);
      expect(new Set(module.sources.map((source) => source.id)).size).toBe(module.sources.length);
      for (const source of module.sources) {
        expect(source.url, source.id).toMatch(/^https:\/\//);
        expect(source.readOn, source.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(source.supports.length, source.id).toBeGreaterThan(10);
      }
    }
  });

  it('only cites sources that exist', () => {
    for (const { module } of modules) {
      const known = new Set(module.sources.map((source) => source.id));
      for (const step of module.steps) for (const id of step.sourceIds ?? []) expect(known.has(id), id).toBe(true);
      for (const item of module.deeper) for (const id of item.sourceIds) expect(known.has(id), id).toBe(true);
    }
  });

  it('cites a source wherever a step names a real product or standard', () => {
    for (const { module } of modules) {
      for (const step of module.steps) {
        if (PRODUCT.test(`${step.title} ${step.plain}`)) {
          expect(step.sourceIds?.length ?? 0, `${module.slug}: ${step.label}`).toBeGreaterThan(0);
        }
      }
      for (const item of module.deeper) {
        if (PRODUCT.test(item.text)) expect(item.sourceIds.length, item.summary).toBeGreaterThan(0);
      }
    }
  });

  it('uses only made-up domains and addresses', () => {
    for (const { module } of modules) {
      const text = readerText(module);
      for (const address of text.match(IPV4) ?? []) expect(address, module.slug).toMatch(/^192\.0\.2\.\d{1,3}$/);
      for (const host of text.match(HOST) ?? []) expect(host.toLowerCase(), module.slug).toMatch(/(^|\.)example\.com$/);
    }
  });

  it('labels the sample data as made up', () => {
    for (const { module } of modules) expect(module.madeUp).toMatch(/^Made-up data/);
  });
});
