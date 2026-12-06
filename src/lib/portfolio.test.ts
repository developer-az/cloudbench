import { describe, expect, it } from 'vitest';
import cienaRaw from '../data/ciena.json';
import learnRaw from '../data/learn-ciena.json';
import type { CienaSnapshot, LearnCienaModule } from '../types';
import { CHAPTERS, CHAPTER_IDS, LEARN_HASHES } from './chapters';
import { itemsFor, missingChapters, unexploredChapters } from './portfolio';

const ciena = cienaRaw as CienaSnapshot;
const learn = learnRaw as LearnCienaModule;
const { layers } = learn;

describe('the portfolio picture', () => {
  it('gives every layer at least one real Ciena product or program, each with an https link', () => {
    for (const layer of layers) {
      const items = itemsFor(layer, ciena.products, ciena.software);
      expect(items.length, layer.id).toBeGreaterThan(0);
      for (const item of items) expect(item.link, item.name).toMatch(/^https:\/\//);
    }
  });

  it('covers every hardware layer and every software program in the Ciena data', () => {
    const named = layers.flatMap((l) => itemsFor(l, ciena.products, ciena.software).map((i) => i.name));
    for (const product of ciena.products) expect(named, product.name).toContain(product.name);
    for (const program of ciena.software) expect(named, program.name).toContain(program.name);
  });

  it('puts each product in exactly one layer', () => {
    const named = layers.flatMap((l) => itemsFor(l, ciena.products, ciena.software).map((i) => i.name));
    expect(new Set(named).size).toBe(named.length);
  });

  it('has one step per layer, in the same order', () => {
    expect(learn.steps.length).toBe(layers.length);
    expect(layers.map((l) => l.kind)).toEqual(['hardware', 'hardware', 'hardware', 'software', 'software', 'software']);
  });
});

describe('the chapters it points to', () => {
  it('only point at chapters that exist', () => {
    expect(missingChapters(layers, CHAPTER_IDS)).toEqual([]);
    expect(missingChapters([{ ...layers[0]!, chapters: ['learn-nope'] }], CHAPTER_IDS)).toEqual(['learn-nope']);
  });

  it('leave no chapter unexplained, so the hub never skips one', () => {
    expect(unexploredChapters(layers, CHAPTER_IDS.filter((id) => id !== 'learn-ciena'))).toEqual([]);
  });

  it('keep the chapters in page order with the hub first', () => {
    expect(CHAPTERS.map((c) => c.slug)).toEqual(['ciena', 'compare', 'trip', 'joins', 'light', 'incident', 'pipeline', 'handoff']);
    expect(LEARN_HASHES[0]).toBe('#learn');
    expect(LEARN_HASHES).toContain('#learn-light');
  });
});
