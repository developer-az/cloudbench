import atlasRaw from '../data/atlas-sites.json';
import type { ShowcaseSource } from '../types';

export type FieldNewsCategory = 'ciena' | 'field' | 'maryland';
export type FieldNewsFilter = 'all' | FieldNewsCategory;

export interface FieldNewsItem {
  id: string;
  date: string;
  company: string;
  kind: string;
  category: FieldNewsCategory;
  title: string;
  summary: string;
  detail?: string;
  sourceIds: string[];
  timelineYear?: string;
  atlasLinkId?: string;
  revenueTarget?: true;
  followUpUrl?: string;
}

export interface FieldNewsModule {
  retrievedAt: string;
  sources: ShowcaseSource[];
  items: FieldNewsItem[];
}

export type FieldNewsAction =
  | { type: 'revenue' }
  | { type: 'atlas'; linkId: string }
  | { type: 'timeline'; year: string };

const linkIds = new Set(atlasRaw.links.map((link) => link.id));

export function resolveFieldNewsAction(item: FieldNewsItem): FieldNewsAction {
  if (item.revenueTarget) return { type: 'revenue' };
  if (item.atlasLinkId) return { type: 'atlas', linkId: item.atlasLinkId };
  if (item.timelineYear) return { type: 'timeline', year: item.timelineYear };
  throw new Error(`field-news: "${item.id}" has no action`);
}

export function fieldNewsActionCount(item: FieldNewsItem): number {
  return (item.revenueTarget ? 1 : 0) + (item.atlasLinkId ? 1 : 0) + (item.timelineYear ? 1 : 0);
}

export function filterFieldNews(items: FieldNewsItem[], filter: FieldNewsFilter): FieldNewsItem[] {
  if (filter === 'all') return items;
  return items.filter((item) => item.category === filter);
}

export function validateFieldNews(data: FieldNewsModule, extraSourceIds?: Set<string>): void {
  const sources = new Set([...data.sources.map((s) => s.id), ...(extraSourceIds ?? [])]);
  const ids = new Set<string>();

  for (const item of data.items) {
    if (ids.has(item.id)) throw new Error(`field-news: duplicate id "${item.id}"`);
    ids.add(item.id);
    if (fieldNewsActionCount(item) !== 1) {
      throw new Error(`field-news: "${item.id}" must have exactly one action`);
    }
    if (new Date(`${item.date}T00:00:00Z`).toISOString().slice(0, 10) !== item.date) {
      throw new Error(`field-news: "${item.id}" date must be ISO YYYY-MM-DD`);
    }
    if (item.sourceIds.length === 0) throw new Error(`field-news: "${item.id}" needs sources`);
    for (const id of item.sourceIds) {
      if (!sources.has(id)) throw new Error(`field-news: "${item.id}" unknown source "${id}"`);
    }
    if (item.atlasLinkId && !linkIds.has(item.atlasLinkId)) {
      throw new Error(`field-news: "${item.id}" unknown atlas link "${item.atlasLinkId}"`);
    }
  }

  const dates = data.items.map((item) => item.date);
  const sorted = [...dates].sort();
  if (dates.join(',') !== sorted.join(',')) {
    throw new Error('field-news: items must be sorted ascending by date');
  }
}