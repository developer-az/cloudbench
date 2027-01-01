import { CHAPTERS } from '../lib/chapters';
import { OPTICAL_DEBRIEF_HASH, OPTICAL_DEBRIEF_ID, OPTICAL_HASH, OPTICAL_ID } from '../lib/optical-restoration';

const ACT_DEFS = [
  { id: 'exhibit-light', hash: '#light', label: 'A photo’s path', blurb: 'One photo, six hops, and the only timed stretch: the glass.' },
  { id: 'exhibit-cost', hash: '#cost', label: 'Cloud and fiber cost', blurb: 'The same app on AWS, Azure and Google Cloud, plus the wire.' },
  { id: 'exhibit-bench', hash: '#bench', label: 'Pick a cloud', blurb: 'Real benchmarks and your own latency, turned into answers for use cases.' },
  { id: 'exhibit-model', hash: '#model', label: 'Fiber price tool', blurb: 'How the price of a private route steps with every kilometre.' },
  { id: 'exhibit-field', hash: '#field', label: 'Equipment makers', blurb: 'Six optical vendors, one speed-versus-reach chart.' },
  { id: 'exhibit-initiatives', hash: '#initiatives', label: 'Ciena’s next projects', blurb: 'Co-packaged optics, 1.6T modulation, multi-rail photonics, software.' },
  { id: 'exhibit-atlas', hash: '#atlas', label: 'Route map (Atlas)', blurb: 'Maryland to the Pacific: sourced sites, corridors and trials.' },
  { id: 'exhibit-story', hash: '#story', label: 'Hands-on labs', blurb: 'Work the optical labs, then follow the signal through Ciena’s equipment.' },
  { id: 'exhibit-method', hash: '#method', label: 'Assumptions and sources', blurb: 'Assumptions, glossary and every dated source.' },
] as const;

export type ExhibitActId = (typeof ACT_DEFS)[number]['id'] | 'exhibit-top';

export interface ExhibitAct {
  id: (typeof ACT_DEFS)[number]['id'];
  hash: (typeof ACT_DEFS)[number]['hash'];
  label: string;
  blurb: string;
  n: string;
}

/** Reference chapters and their stable hashes. */
export const EXHIBIT_ACTS: readonly ExhibitAct[] = ACT_DEFS.map((item, index) => ({
  ...item,
  n: String(index + 1).padStart(2, '0'),
}));

/** The chapter label shown at the head of an act. */
export function actChapterLabel(id: ExhibitActId): string {
  const item = EXHIBIT_ACTS.find((entry) => entry.id === id);
  return item?.label ?? '';
}

/** The story, in page order. The contents list and each section's own label read their names from here. */
export const STORY_STOPS = [
  { id: OPTICAL_ID, hash: OPTICAL_HASH, label: 'Fiber-cut drill' },
  { id: OPTICAL_DEBRIEF_ID, hash: OPTICAL_DEBRIEF_HASH, label: 'Backup comparison' },
  { id: 'exhibit-company', hash: '#showcase', label: 'From data to light' },
  { id: 'exhibit-atlas', hash: '#atlas-mbc-chain-east', label: actChapterLabel('exhibit-atlas') },
  { id: 'arena', hash: '#arena-optical', label: 'Speed and distance' },
  { id: 'exhibit-cost', hash: '#cost', label: actChapterLabel('exhibit-cost') },
] as const;
export const REFERENCE_STOPS = EXHIBIT_ACTS.filter((item) => item.id !== 'exhibit-atlas' && item.id !== 'exhibit-cost');
export type SectionId = (typeof STORY_STOPS)[number]['id'] | (typeof ACT_DEFS)[number]['id'];

const WHY: Record<SectionId, string> = {
  'exhibit-company': 'That service started as ordinary data. Before it could travel, equipment had to turn it into light.',
  'exhibit-atlas': 'Once the data is light, it needs a fiber route to travel along.',
  arena: 'A route only works if the signal can cover its distance at the speed you need.',
  [OPTICAL_ID]: 'The opening showed one cut from the outside. Now you run the service.',
  [OPTICAL_DEBRIEF_ID]: 'A cut can be handled two ways: search for a path afterward, or keep one ready. Compare them.',
  'exhibit-cost': 'Equipment, routes and distance all cost money, and so does a backup. Here is what the drill’s link would cost.',
  'exhibit-light': 'The story ends here. The rest of the page looks closer, starting with one photo’s trip.',
  'exhibit-bench': 'The photo ends its trip in a cloud. Next, choose which cloud suits a job.',
  'exhibit-model': 'Fiber joins those clouds. Change the distance to see what a private link would cost.',
  'exhibit-field': 'That price depends on the equipment. These six companies make it.',
  'exhibit-initiatives': 'Ciena is the baseline in that chart. This is what it is working on now.',
  'exhibit-story': 'Those projects build on a few basic skills. Practice them in eight small labs.',
  'exhibit-method': 'Every section above rests on assumptions and sources. They are listed here.',
};
export const sectionWhy = (id: SectionId): string => WHY[id];
export const sectionLabel = (id: SectionId): string =>
  STORY_STOPS.find((stop) => stop.id === id)?.label ?? actChapterLabel(id as ExhibitActId);

export type StorySlug = (typeof CHAPTERS)[number]['slug'];
export type AtlasViewRequest = 'world' | 'us' | 'midatlantic' | 'pacific';
export type ArenaMode = 'optical' | 'cloud';
export const ARENA_REACH_ID = 'arena-reach';
export const NEAREST_CLOUD_ID = 'nearest-cloud';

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
  '#trace-inspector': act('exhibit-atlas', 'trace-inspector'),
  '#trace-input': act('exhibit-atlas', 'trace-input'),
  '#trace-practice': act('exhibit-atlas', 'trace-practice'),
  '#fiber-3d': act('exhibit-light', 'fiber-3d'),
  '#optical-3d': act('exhibit-story', 'optical-3d'),
  '#exhibit': TOP,
  '#link-price': act('exhibit-cost', 'link-price'),
  '#nearest-cloud': act('exhibit-bench', NEAREST_CLOUD_ID),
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
  // Keep legacy Arena URLs mapped to the existing comparison, including its evidence view.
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
