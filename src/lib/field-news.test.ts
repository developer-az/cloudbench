import { describe, expect, it } from 'vitest';
import fieldNewsRaw from '../data/field-news.json';
import showcaseRaw from '../data/ciena-showcase.json';
import type { CienaShowcaseModule } from '../types';
import {
  CIENA_ERAS,
  fieldNewsActionCount,
  newsReach,
  newsVisualKind,
  resolveFieldNewsAction,
  validateFieldNews,
  type FieldNewsItem,
  type FieldNewsModule,
  type NewsVisualKind,
} from './field-news';

const data = fieldNewsRaw as FieldNewsModule;
const showcase = showcaseRaw as CienaShowcaseModule;
const showcaseSources = new Set(showcase.sources.map((source) => source.id));
const KINDS: NewsVisualKind[] = ['reach', 'revenue', 'vendor', 'schematic', 'locator', 'eras'];
const byId = (id: string) => data.items.find((item) => item.id === id)!;

describe('field-news data', () => {
  it('validates items, sources, dates and atlas links', () => {
    validateFieldNews(data, showcaseSources);
    expect(data.items.length).toBeGreaterThanOrEqual(15);
  });

  it('gives every item exactly one resolvable action', () => {
    for (const item of data.items) {
      expect(fieldNewsActionCount(item), item.id).toBe(1);
      expect(() => resolveFieldNewsAction(item)).not.toThrow();
    }
  });

  it('keeps trial items on atlas links and the Internet2 record', () => {
    expect(resolveFieldNewsAction(byId('internet2-2104'))).toEqual({ type: 'atlas', linkId: 'trial-internet2-2104' });
    expect(resolveFieldNewsAction(byId('meta-bifrost'))).toEqual({ type: 'atlas', linkId: 'trial-bifrost' });
  });

  it('spans Ciena, field, and Maryland categories', () => {
    const categories = new Set(data.items.map((item) => item.category));
    expect(categories.has('ciena')).toBe(true);
    expect(categories.has('field')).toBe(true);
    expect(categories.has('maryland')).toBe(true);
  });

  it('carries dated Huawei and ZTE items that open the Field chapter', () => {
    for (const company of ['Huawei', 'ZTE']) {
      const items = data.items.filter((item) => item.company === company);
      expect(items.length, company).toBeGreaterThanOrEqual(1);
      for (const item of items) {
        expect(resolveFieldNewsAction(item).type, item.id).toBe('field');
      }
    }
    expect(resolveFieldNewsAction(byId('zte-turkcell-12t'))).toEqual({ type: 'field', vendorId: 'zte' });
  });

  it('rejects a field action that names an unknown vendor', () => {
    const bad: FieldNewsModule = {
      ...data,
      items: [{ ...byId('zte-turkcell-12t'), fieldVendorId: 'acme' }],
    };
    expect(() => validateFieldNews(bad, showcaseSources)).toThrow(/unknown field vendor/);
  });
});

describe('news visuals', () => {
  it('maps every field-news item to a visual kind', () => {
    for (const item of data.items) {
      const kind = newsVisualKind(item);
      expect(kind, item.id).toBeDefined();
      expect(KINDS, item.id).toContain(kind);
    }
  });

  it('follows the planned mapping', () => {
    const expected: Record<string, NewsVisualKind> = {
      'meta-bifrost': 'reach',
      'internet2-2104': 'reach',
      'nokia-pse-800g-reach': 'reach',
      'fy2025-revenue': 'revenue',
      'fy2026-q3': 'revenue',
      'nokia-infinera-done': 'vendor',
      'cisco-ncs-12t': 'vendor',
      'huawei-osn9800-12t': 'vendor',
      'zte-turkcell-12t': 'vendor',
      'flex-algo-ai': 'schematic',
      'dcom-oob': 'schematic',
      'rls-hyper-rail': 'schematic',
      'nubis-270m': 'schematic',
      'noaa-nwave-2015': 'locator',
      'mbc-middle-mile': 'locator',
      'maple-lawn-office': 'locator',
      'gary-25': 'eras',
    };
    for (const [id, kind] of Object.entries(expected)) expect(newsVisualKind(byId(id)), id).toBe(kind);
  });

  it('falls back by category for an unknown id', () => {
    const base: FieldNewsItem = { ...byId('gary-25'), id: 'future-item' };
    expect(newsVisualKind({ ...base, category: 'maryland' })).toBe('locator');
    expect(newsVisualKind({ ...base, category: 'field', timelineYear: undefined, fieldVendorId: 'zte' })).toBe('vendor');
    expect(newsVisualKind({ ...base, kind: 'Engineering blog' })).toBe('schematic');
    expect(newsVisualKind(base)).toBe('eras');
  });

  it('has reach figures for every reach visual', () => {
    for (const item of data.items.filter((entry) => newsVisualKind(entry) === 'reach')) {
      const reach = newsReach(item);
      expect(reach?.gbps, item.id).toBeGreaterThan(0);
      expect(reach?.km, item.id).toBeGreaterThan(0);
    }
    expect(newsReach(byId('meta-bifrost'))).toEqual({ gbps: 800, km: 16608 });
  });

  it('cites a source for every figure a visual draws', () => {
    const sources = new Set([...data.sources.map((s) => s.id), ...showcaseSources]);
    for (const item of data.items) {
      if (newsVisualKind(item) === 'vendor') expect(item.lineRate, item.id).toBeDefined();
      if (item.lineRate) expect(sources.has(item.lineRate.sourceId), item.id).toBe(true);
      if (item.revenueMix) expect(sources.has(item.revenueMix.sourceId), item.id).toBe(true);
    }
  });

  it('places every timeline year inside a wall era or between them', () => {
    const first = CIENA_ERAS[0].from;
    const last = CIENA_ERAS[CIENA_ERAS.length - 1]!.to;
    for (const entry of showcase.timeline) {
      expect(Number(entry.year), entry.year).toBeGreaterThanOrEqual(first);
      expect(Number(entry.year), entry.year).toBeLessThanOrEqual(last);
    }
  });
});
