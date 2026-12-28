import { describe, expect, it } from 'vitest';
import type { CienaShowcaseModule } from '../types';
import atlasRaw from '../data/atlas-sites.json';
import compareRaw from '../data/learn-compare.json';
import fieldNewsRaw from '../data/field-news.json';
import showcaseRaw from '../data/ciena-showcase.json';
import { resolveFieldNewsAction, validateFieldNews, type FieldNewsModule } from './field-news';
import vendorsRaw from '../data/vendors.json';
import { CHAPTER_IDS } from './chapters';

const data = showcaseRaw as CienaShowcaseModule;
const fieldNews = fieldNewsRaw as FieldNewsModule;
const compare = compareRaw as unknown as { software: Record<string, unknown[]> };
const vendorIds = (vendorsRaw as { vendors: { id: string }[] }).vendors.map((vendor) => vendor.id);
const sourceIds = new Set(data.sources.map((source) => source.id));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

describe('Ciena showcase data', () => {
  it('has an ascending timeline with a full entry each', () => {
    expect(data.timeline.length).toBeGreaterThanOrEqual(12);
    const years = data.timeline.map((entry) => Number(entry.year));
    years.forEach((year, index) => {
      if (index > 0) expect(year).toBeGreaterThan(years[index - 1]!);
    });
    for (const entry of data.timeline) {
      expect(entry.title && entry.text && entry.change).toBeTruthy();
      expect(entry.sourceIds.length).toBeGreaterThan(0);
    }
    expect(new Set(data.timeline.map((entry) => entry.stage))).toEqual(
      new Set(['client', 'coherent', 'line', 'control', null]),
    );
    expect(data.timeline.find((entry) => entry.stage === null)?.year).toBe('1997');
  });

  it('has unique source ids', () => {
    expect(sourceIds.size).toBe(data.sources.length);
  });

  it('keeps revenue segments adding up', () => {
    const { segments } = data.company.revenue;
    expect(Math.abs(sum(segments.map((segment) => segment.percent)) - 100)).toBeLessThanOrEqual(0.1);
    expect(Math.abs(sum(segments.map((segment) => segment.value)) - 4769.5)).toBeLessThanOrEqual(0.1);
  });

  it('links all four hinge stages to real Learn chapters', () => {
    expect(data.hinge).toHaveLength(4);
    for (const stage of data.hinge) expect(CHAPTER_IDS).toContain(stage.learnId);
  });

  it('positions exactly the six vendors, each with a software entry', () => {
    expect(vendorIds).toHaveLength(6);
    expect(Object.keys(data.field.position).sort()).toEqual([...vendorIds].sort());
    for (const id of Object.keys(data.field.position)) expect(compare.software[id], id).toBeDefined();
  });

  it('has no empty claim arrays and covers the hero', () => {
    const claims: Record<string, { sourceIds: string[] }[]> = {
      stats: data.stats,
      timeline: data.timeline,
      principles: data.principles,
      segments: data.company.revenue.segments,
      facts: data.company.facts,
      acquisitions: data.company.acquisitions,
      hinge: data.hinge,
      findings: data.field.findings,
      note: [data.field.note],
      hero: [data.hero],
    };
    for (const [name, group] of Object.entries(claims)) {
      for (const claim of group) {
        expect(claim.sourceIds.length, name).toBeGreaterThan(0);
        for (const id of claim.sourceIds) expect(sourceIds.has(id), `${name}:${id}`).toBe(true);
      }
    }
    expect(sourceIds.has(data.hero.photo.sourceId)).toBe(true);
  });

  it('has real fields on every source', () => {
    for (const source of data.sources) {
      expect(source.url, source.id).toMatch(/^https:\/\//);
      expect(source.label.length, source.id).toBeGreaterThan(0);
      expect(source.published.length, source.id).toBeGreaterThan(0);
      expect(source.readOn, source.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(source.supports.length, source.id).toBeGreaterThan(10);
    }
  });

  it('sources every software row', () => {
    const compareSources = new Set((compareRaw as unknown as { sources: { id: string }[] }).sources.map((s) => s.id));
    for (const id of Object.keys(data.field.position)) {
      const rows = compare.software[id] as { sourceId: string }[] | undefined;
      expect(rows, id).toBeDefined();
      expect(rows!.length, id).toBeGreaterThan(0);
      for (const row of rows!) expect(compareSources.has(row.sourceId), `${id}:${row.sourceId}`).toBe(true);
    }
  });

  it('can link every vendor row to a source', () => {
    const vendors = (vendorsRaw as { vendors: { id: string; source?: string }[] }).vendors;
    for (const id of Object.keys(data.field.position)) {
      const vendor = vendors.find((v) => v.id === id);
      expect(vendor?.source, id).toMatch(/^https:\/\//);
    }
  });

  it('keeps the stat, limit and principle counts', () => {
    expect(data.stats.length).toBeGreaterThanOrEqual(6);
    expect(data.limits.length).toBeGreaterThanOrEqual(4);
    expect(data.principles).toHaveLength(5);
  });

  it('shares field-news with sourced items and valid atlas links', () => {
    const years = new Set(data.timeline.map((entry) => entry.year));
    validateFieldNews(fieldNews, sourceIds);
    for (const item of fieldNews.items) {
      for (const id of item.sourceIds) {
        expect(sourceIds.has(id) || fieldNews.sources.some((s) => s.id === id), `${item.id}:${id}`).toBe(true);
      }
      const action = resolveFieldNewsAction(item);
      if (action.type === 'timeline') expect(years.has(action.year), item.id).toBe(true);
      if (action.type === 'atlas') {
        expect(atlasRaw.links.some((link) => link.id === action.linkId), item.id).toBe(true);
      }
    }
    expect(fieldNews.items.filter((item) => item.revenueTarget).length).toBeLessThanOrEqual(1);
  });
});
