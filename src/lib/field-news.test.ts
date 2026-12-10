import { describe, expect, it } from 'vitest';
import fieldNewsRaw from '../data/field-news.json';
import showcaseRaw from '../data/ciena-showcase.json';
import type { CienaShowcaseModule } from '../types';
import {
  fieldNewsActionCount,
  resolveFieldNewsAction,
  validateFieldNews,
  type FieldNewsModule,
} from './field-news';

const data = fieldNewsRaw as FieldNewsModule;
const showcase = showcaseRaw as CienaShowcaseModule;
const showcaseSources = new Set(showcase.sources.map((source) => source.id));

describe('field-news data', () => {
  it('validates items, sources, dates and atlas links', () => {
    validateFieldNews(data, showcaseSources);
    expect(data.items.length).toBeGreaterThanOrEqual(12);
  });

  it('gives every item exactly one resolvable action', () => {
    for (const item of data.items) {
      expect(fieldNewsActionCount(item), item.id).toBe(1);
      expect(() => resolveFieldNewsAction(item)).not.toThrow();
    }
  });

  it('keeps trial items on atlas links and the Internet2 record', () => {
    const internet2 = data.items.find((item) => item.id === 'internet2-2104');
    expect(resolveFieldNewsAction(internet2!)).toEqual({ type: 'atlas', linkId: 'trial-internet2-2104' });
    const bifrost = data.items.find((item) => item.id === 'meta-bifrost');
    expect(resolveFieldNewsAction(bifrost!)).toEqual({ type: 'atlas', linkId: 'trial-bifrost' });
  });

  it('spans Ciena, field, and Maryland categories', () => {
    const categories = new Set(data.items.map((item) => item.category));
    expect(categories.has('ciena')).toBe(true);
    expect(categories.has('field')).toBe(true);
    expect(categories.has('maryland')).toBe(true);
  });
});