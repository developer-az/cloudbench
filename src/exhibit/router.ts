import { CHAPTERS } from '../lib/chapters';
import { OPTICAL_DEBRIEF_HASH, OPTICAL_DEBRIEF_ID, OPTICAL_HASH, OPTICAL_ID } from '../lib/optical-restoration';

const ACT_DEFS = [
  { id: 'exhibit-light', hash: '#light', label: 'Light', blurb: 'One photo, six hops, and the only timed stretch: the glass.' },
  { id: 'exhibit-cost', hash: '#cost', label: 'Cost', blurb: 'The same app on AWS, Azure and Google Cloud, plus the wire.' },
  { id: 'exhibit-bench', hash: '#bench', label: 'Bench', blurb: 'Real benchmarks and your own latency, turned into answers for use cases.' },
  { id: 'exhibit-model', hash: '#model', label: 'Model', blurb: 'How the price of a private route steps with every kilometre.' },
  { id: 'exhibit-field', hash: '#field', label: 'Field', blurb: 'Six optical vendors, one speed-versus-reach chart.' },
  { id: 'exhibit-initiatives', hash: '#initiatives', label: 'Initiatives', blurb: 'Co-packaged optics, 1.6T modulation, multi-rail photonics, software.' },
  { id: 'exhibit-atlas', hash: '#atlas', label: 'Atlas', blurb: 'Maryland to the Pacific: sourced sites, corridors and trials.' },
  { id: 'exhibit-story', hash: '#story', label: 'Learn', blurb: 'Work the optical labs, then follow the signal through Ciena’s equipment.' },
  { id: 'exhibit-method', hash: '#method', label: 'Method', blurb: 'Assumptions, glossary and every dated source.' },
] as const;

export type ExhibitActId = (typeof ACT_DEFS)[number]['id'] | 'exhibit-top';

export interface ExhibitAct {
  id: (typeof ACT_DEFS)[number]['id'];
  hash: (typeof ACT_DEFS)[number]['hash'];
  label: string;
  blurb: string;
  n: string;
}

/** The single numbered list of acts; every chapter label derives from it. */
export const EXHIBIT_ACTS: readonly ExhibitAct[] = ACT_DEFS.map((item, index) => ({
  ...item,
  n: String(index + 1).padStart(2, '0'),
}));

/** The chapter label shown at the head of an act, e.g. "03 / Bench". */
export function actChapterLabel(id: ExhibitActId): string {
  const item = EXHIBIT_ACTS.find((entry) => entry.id === id);
  return item ? `${item.n} / ${item.label}` : '';
}
export type StorySlug = (typeof CHAPTERS)[number]['slug'];
export type AtlasViewRequest = 'world' | 'us' | 'midatlantic' | 'pacific';
export type ArenaMode = 'optical' | 'cloud';
export const ARENA_REACH_ID = 'arena-reach';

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
  /** The act section that owns the target. */
  act: ExhibitActId;
  /** The element to scroll to; the act itself unless a deeper anchor exists. */
  scrollId: string;
  /** Opens this Story chapter (and its lab) when present. */
  storySlug?: StorySlug;
  /** Switches the Atlas to this view when present. */
  atlasView?: AtlasViewRequest;
  atlasLink?: string;
  arenaMode?: ArenaMode;
  /** Kept verbatim for versioned replay validation in the optical exercise. */
  opticalHash?: string;
}

const TOP: ExhibitTarget = { act: 'exhibit-top', scrollId: 'exhibit-top' };

const act = (id: ExhibitActId, scrollId: string = id): ExhibitTarget => ({ act: id, scrollId });

// Hashes from the retired reference views land on the act that now carries that content.
const ALIASES: Record<string, ExhibitTarget> = {
  '#exhibit': TOP,
  '#top': TOP,
  '#compare': act('exhibit-cost'),
  '#workload': act('exhibit-cost'),
  '#monthly-total': act('exhibit-cost'),
  '#onramp': act('exhibit-cost'),
  '#index': act('exhibit-cost'),
  '#wire': act('exhibit-model'),
  '#optical': act('exhibit-field'),
  '#vendors': act('exhibit-field'),
  '#field': act('exhibit-field'),
  '#journey': act('exhibit-light'),
  '#news': act('exhibit-story', 'exhibit-news'),
  '#developments': act('exhibit-story', 'exhibit-news'),
  '#showcase': act('exhibit-story', 'exhibit-company'),
  '#exhibit-company': act('exhibit-story', 'exhibit-company'),
  '#ciena': act('exhibit-story', 'exhibit-company'),
  '#scenarios': act('exhibit-method', 'method-glossary'),
  '#glossary-title': act('exhibit-method', 'method-glossary'),
  '#glossary': act('exhibit-method', 'method-glossary'),
  '#method-sandbox': act('exhibit-model'),
  '#assumptions-title': act('exhibit-method', 'method-assumptions'),
  '#excluded-title': act('exhibit-method', 'method-assumptions'),
  '#sources-title': act('exhibit-method', 'method-sources'),
  '#measure-title': act('exhibit-atlas'),
  '#maryland-dc': { act: 'exhibit-atlas', scrollId: 'exhibit-atlas', atlasView: 'midatlantic' },
  '#atlas-midatlantic': { act: 'exhibit-atlas', scrollId: 'exhibit-atlas', atlasView: 'midatlantic' },
  '#atlas-us': { act: 'exhibit-atlas', scrollId: 'exhibit-atlas', atlasView: 'us' },
  '#atlas-pacific': { act: 'exhibit-atlas', scrollId: 'exhibit-atlas', atlasView: 'pacific' },
  '#learn': act('exhibit-story'),
  '#learn-chapters': act('exhibit-story', 'story-panel'),
  [OPTICAL_DEBRIEF_HASH]: act('exhibit-story', OPTICAL_DEBRIEF_ID),
  '#benchmarks': act('exhibit-bench'),
  '#benchmark': act('exhibit-bench'),
  '#cloud-bench': act('exhibit-bench'),
  '#latency-test': act('exhibit-bench'),
  '#latency': act('exhibit-bench'),
  '#measure': act('exhibit-bench'),
  // The Arena is an unnumbered showcase between the prologue and Light; it scrolls
  // to its own element while the chapter machinery still belongs to the first act.
  '#arena': { act: 'exhibit-light', scrollId: 'arena', arenaMode: 'optical' },
  '#arena-optical': { act: 'exhibit-light', scrollId: 'arena', arenaMode: 'optical' },
  [`#${ARENA_REACH_ID}`]: { act: 'exhibit-light', scrollId: ARENA_REACH_ID, arenaMode: 'optical' },
  '#arena-cloud': { act: 'exhibit-light', scrollId: 'arena', arenaMode: 'cloud' },
  '#leaderboard': { act: 'exhibit-light', scrollId: 'arena', arenaMode: 'cloud' },
  '#head-to-head': { act: 'exhibit-light', scrollId: 'arena', arenaMode: 'cloud' },
};

/** Every hash resolves inside the exhibit; an unknown one opens the prologue, never a legacy page. */
export function resolveExhibitTarget(rawHash: string): ExhibitTarget {
  const trimmed = rawHash.trim();
  const opticalAnchor = trimmed.split('?', 1)[0]?.toLowerCase();
  if (opticalAnchor === OPTICAL_HASH) {
    return { ...act('exhibit-story', OPTICAL_ID), opticalHash: OPTICAL_HASH + trimmed.slice(OPTICAL_HASH.length) };
  }
  let hash: string;
  try {
    hash = decodeURIComponent(trimmed).toLowerCase();
  } catch {
    return TOP;
  }
  if (hash === '' || hash === '#') return TOP;

  const known = EXHIBIT_ACTS.find((item) => item.hash === hash || `#${item.id}` === hash);
  if (known) return act(known.id);

  const alias = ALIASES[hash];
  if (alias) return alias;

  if (hash.startsWith('#learn-')) {
    const slug = hash.slice('#learn-'.length);
    const chapter = CHAPTERS.find((item) => item.slug === slug);
    if (chapter) return { act: 'exhibit-story', scrollId: 'story-panel', storySlug: chapter.slug };
    return act('exhibit-story');
  }
  if (hash.startsWith('#showcase')) return act('exhibit-story', 'exhibit-company');
  if (hash.startsWith('#method')) return act('exhibit-method');
  if (hash.startsWith('#atlas')) {
    const atlasLink = hash.slice('#atlas-'.length);
    if (Object.hasOwn(ATLAS_LINK_VIEWS, atlasLink)) {
      return { ...act('exhibit-atlas'), atlasLink, atlasView: ATLAS_LINK_VIEWS[atlasLink] };
    }
    return act('exhibit-atlas');
  }

  return TOP;
}

/** The hash a Story chapter deep link uses. */
export const storyHash = (slug: StorySlug) => `#learn-${slug}`;
