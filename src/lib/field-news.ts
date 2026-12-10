import atlasRaw from '../data/atlas-sites.json';
import vendorsRaw from '../data/vendors.json';
import type { ShowcaseSource } from '../types';

export type FieldNewsCategory = 'ciena' | 'field' | 'maryland';
export type FieldNewsFilter = 'all' | FieldNewsCategory;

/** A published per-wavelength line rate for a competitor item; `gbps: null` means the source gives none. */
export interface FieldNewsLineRate {
  gbps: number | null;
  label: string;
  sourceId: string;
}

/** A sourced revenue split for a financial item that is not the fiscal 2025 mix the showcase already holds. */
export interface FieldNewsRevenueMix {
  label: string;
  total: string;
  opticalPercent: number;
  sourceId: string;
}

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
  fieldVendorId?: string;
  followUpUrl?: string;
  lineRate?: FieldNewsLineRate;
  reach?: { gbps: number; km: number };
  revenueMix?: FieldNewsRevenueMix;
}

export interface FieldNewsModule {
  retrievedAt: string;
  sources: ShowcaseSource[];
  items: FieldNewsItem[];
}

export type FieldNewsAction =
  | { type: 'revenue' }
  | { type: 'atlas'; linkId: string }
  | { type: 'timeline'; year: string }
  | { type: 'field'; vendorId: string };

export type NewsVisualKind = 'reach' | 'revenue' | 'vendor' | 'schematic' | 'locator' | 'eras';

/** The four eras of the company wall; the accents step from ink to the room's amber. */
export const CIENA_ERAS = [
  { from: 1992, to: 2000, range: '1992-2000', name: 'Founding', accent: '#14110d' },
  { from: 2001, to: 2010, range: '2001-2010', name: 'Survival and scale', accent: '#5a4a33' },
  { from: 2015, to: 2017, range: '2015-2017', name: 'Software', accent: '#8a6134' },
  { from: 2023, to: 2026, range: '2023-2026', name: 'AI', accent: '#b8782c' },
] as const;

const linkById = new Map(atlasRaw.links.map((link) => [link.id, link]));
const vendorIds = new Set((vendorsRaw as { vendors: Array<{ id: string }> }).vendors.map((vendor) => vendor.id));

const VISUAL_BY_ID: Record<string, NewsVisualKind> = {
  'meta-bifrost': 'reach',
  'internet2-2104': 'reach',
  'nokia-pse-800g-reach': 'reach',
  'fy2025-revenue': 'revenue',
  'fy2026-q3': 'revenue',
  'nokia-infinera-done': 'vendor',
  'cisco-ncs-12t': 'vendor',
  'huawei-osn9800-12t': 'vendor',
  'zte-turkcell-12t': 'vendor',
  'huawei-2t-metro': 'vendor',
  'flex-algo-ai': 'schematic',
  'dcom-oob': 'schematic',
  'rls-hyper-rail': 'schematic',
  'nubis-270m': 'schematic',
  'noaa-nwave-2015': 'locator',
  'mbc-middle-mile': 'locator',
  'maple-lawn-office': 'locator',
  'gary-25': 'eras',
};

/** The visual a news item gets: by id first, then by what the item carries, so a new item still gets one. */
export function newsVisualKind(item: FieldNewsItem): NewsVisualKind {
  const byId = VISUAL_BY_ID[item.id];
  if (byId) return byId;
  if (item.atlasLinkId || item.reach) return 'reach';
  if (item.revenueTarget || item.revenueMix) return 'revenue';
  if (item.fieldVendorId || item.lineRate || item.category === 'field') return 'vendor';
  if (item.category === 'maryland') return 'locator';
  if (/blog|engineering|technology/i.test(item.kind)) return 'schematic';
  return 'eras';
}

/** Reported reach for a trial or reach claim: the Atlas link's figures, else the item's own. */
export function newsReach(item: FieldNewsItem): { gbps: number; km: number } | undefined {
  const link = (item.atlasLinkId ? linkById.get(item.atlasLinkId) : undefined) as
    | { capacityGbps?: number; reportedDistanceKm?: number }
    | undefined;
  if (link?.capacityGbps && link.reportedDistanceKm) {
    return { gbps: link.capacityGbps, km: link.reportedDistanceKm };
  }
  return item.reach;
}

export function resolveFieldNewsAction(item: FieldNewsItem): FieldNewsAction {
  if (item.revenueTarget) return { type: 'revenue' };
  if (item.atlasLinkId) return { type: 'atlas', linkId: item.atlasLinkId };
  if (item.timelineYear) return { type: 'timeline', year: item.timelineYear };
  if (item.fieldVendorId) return { type: 'field', vendorId: item.fieldVendorId };
  throw new Error(`field-news: "${item.id}" has no action`);
}

export function fieldNewsActionCount(item: FieldNewsItem): number {
  return (
    (item.revenueTarget ? 1 : 0) +
    (item.atlasLinkId ? 1 : 0) +
    (item.timelineYear ? 1 : 0) +
    (item.fieldVendorId ? 1 : 0)
  );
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
    if (item.atlasLinkId && !linkById.has(item.atlasLinkId)) {
      throw new Error(`field-news: "${item.id}" unknown atlas link "${item.atlasLinkId}"`);
    }
    if (item.fieldVendorId && !vendorIds.has(item.fieldVendorId)) {
      throw new Error(`field-news: "${item.id}" unknown field vendor "${item.fieldVendorId}"`);
    }
    for (const ref of [item.lineRate?.sourceId, item.revenueMix?.sourceId]) {
      if (ref && !sources.has(ref)) throw new Error(`field-news: "${item.id}" unknown figure source "${ref}"`);
    }
  }

  const dates = data.items.map((item) => item.date);
  const sorted = [...dates].sort();
  if (dates.join(',') !== sorted.join(',')) {
    throw new Error('field-news: items must be sorted ascending by date');
  }
}
