import { CHAPTERS } from '../lib/chapters';
import { OPTICAL_HASH } from '../lib/optical-restoration';
import { STORY, TOPICS } from './site';
import type { LabPage, PageId } from './site';

export type StorySlug = (typeof CHAPTERS)[number]['slug'];
export type AtlasViewRequest = 'world' | 'us' | 'midatlantic' | 'pacific';
export const ARENA_REACH_ID = 'arena-reach';
export const ROUTE_LINK = 'mbc-chain-east';

export const ATLAS_LINK_VIEWS: Readonly<Record<string, AtlasViewRequest>> = {
  'measure-us-east-1': 'world',
  'trial-bifrost': 'pacific',
  'trial-internet2-2104': 'us',
  'mbc-chain-east': 'midatlantic',
  'mbc-chain-west': 'midatlantic',
  'mbc-chain-hag': 'midatlantic',
  'noaa-md-loop': 'midatlantic',
  'subsea-vb-bilbao': 'world',
};

export interface ExhibitTarget {
  page: PageId;
  /** An element inside the page to scroll to; the page heading when absent. */
  scrollId?: string;
  atlasView?: AtlasViewRequest;
  atlasLink?: string;
  /** Kept verbatim for versioned replay validation in the drill. */
  opticalHash?: string;
}

const to = (page: PageId, scrollId?: string): ExhibitTarget => (scrollId ? { page, scrollId } : { page });
const map = (atlasView: AtlasViewRequest, atlasLink?: string): ExhibitTarget => ({ page: 'map', atlasView, ...(atlasLink && { atlasLink }) });

/** The hash each page links to. */
const PAGES: Record<string, ExhibitTarget> = Object.fromEntries([
  ...STORY.map((step) => [step.hash, to(step.page)]),
  ...TOPICS.flatMap((topic) => topic.views.map((view) => [view.hash, to(view.page)])),
]);

// Hashes from earlier versions of the site land on the page that now carries that content.
const HASHES: Record<string, ExhibitTarget> = {
  ...PAGES,
  '#exhibit': to('top'),
  '#top': to('top'),
  '#exhibit-top': to('top'),
  '#explore': to('explore'),
  '#route': { page: 'route', atlasView: 'midatlantic', atlasLink: ROUTE_LINK },

  '#exhibit-cost': to('cost'),
  '#compare': to('cost'),
  '#workload': to('cost'),
  '#monthly-total': to('cost'),
  '#onramp': to('cost'),
  '#index': to('server-prices'),

  '#exhibit-model': to('fiber-price'),
  '#wire': to('fiber-price'),
  '#method-sandbox': to('fiber-price'),

  '#exhibit-field': to('makers'),
  '#optical': to('makers'),
  '#vendors': to('makers'),
  '#exhibit-initiatives': to('next'),

  '#exhibit-light': to('photo'),
  '#journey': to('photo'),

  '#exhibit-news': to('news'),
  '#developments': to('news'),
  '#exhibit-company': to('history'),
  '#ciena': to('history'),

  '#story': to('explore', 'explore-light'),
  '#exhibit-story': to('explore', 'explore-light'),
  '#learn': to('explore', 'explore-light'),
  '#learn-chapters': to('explore', 'explore-light'),

  '#exhibit-bench': to('cloud-pick'),
  '#benchmarks': to('cloud-pick'),
  '#benchmark': to('cloud-pick'),
  '#cloud-bench': to('cloud-pick'),
  '#latency': to('latency'),
  '#measure': to('latency'),

  '#arena': to('maker-pair'),
  [`#${ARENA_REACH_ID}`]: to('maker-pair', ARENA_REACH_ID),
  '#leaderboard': to('server-pair'),
  '#head-to-head': to('server-pair'),

  '#exhibit-method': to('assumptions'),
  '#method-assumptions': to('assumptions'),
  '#assumptions-title': to('assumptions'),
  '#excluded-title': to('assumptions', 'excluded-title'),
  '#method-sources': to('sources'),
  '#method-glossary': to('glossary'),
  '#glossary-title': to('glossary'),
  '#scenarios': to('glossary'),

  '#atlas': map('world'),
  '#exhibit-atlas': map('world'),
  '#measure-title': map('world'),
  '#maryland-dc': map('midatlantic'),
  '#atlas-midatlantic': map('midatlantic'),
  '#atlas-us': map('us'),
  '#atlas-pacific': map('pacific'),
};

/** Every hash resolves to a page; an unknown one opens the beginning. */
export function resolveExhibitTarget(rawHash: string): ExhibitTarget {
  const trimmed = rawHash.trim();
  if (trimmed.split('?', 1)[0]?.toLowerCase() === OPTICAL_HASH) {
    return { page: 'drill', opticalHash: OPTICAL_HASH + trimmed.slice(OPTICAL_HASH.length) };
  }
  let hash: string;
  try {
    hash = decodeURIComponent(trimmed).toLowerCase();
  } catch {
    return to('top');
  }
  if (Object.hasOwn(HASHES, hash)) return HASHES[hash]!;

  if (hash.startsWith('#atlas-')) {
    const link = hash.slice('#atlas-'.length);
    return Object.hasOwn(ATLAS_LINK_VIEWS, link) ? map(ATLAS_LINK_VIEWS[link]!, link) : map('world');
  }
  if (hash.startsWith('#learn-')) return to('explore', 'explore-light');
  if (hash.startsWith('#showcase')) return to('history');
  if (hash.startsWith('#method')) return to('assumptions');
  if (hash.startsWith('#atlas')) return map('world');
  return to('top');
}

/** The page for a hands-on lesson. */
export const labPage = (slug: StorySlug): LabPage => `learn-${slug}`;
