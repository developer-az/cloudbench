import { CHAPTERS } from '../lib/chapters';

export const EXHIBIT_ACTS = [
  { id: 'exhibit-light', hash: '#light', n: '01', label: 'Light', blurb: 'One photo, six hops, and the only timed stretch: the glass.' },
  { id: 'exhibit-cost', hash: '#cost', n: '02', label: 'Cost', blurb: 'The same app on AWS, Azure and Google Cloud, plus the wire.' },
  { id: 'exhibit-model', hash: '#model', n: '03', label: 'Model', blurb: 'How the price of a private route steps with every kilometre.' },
  { id: 'exhibit-field', hash: '#field', n: '04', label: 'Field', blurb: 'Six optical vendors, one speed-versus-reach chart.' },
  { id: 'exhibit-initiatives', hash: '#initiatives', n: '05', label: 'Initiatives', blurb: 'Co-packaged optics, 1.6T modulation, multi-rail photonics, software.' },
  { id: 'exhibit-atlas', hash: '#atlas', n: '06', label: 'Atlas', blurb: 'Maryland to the Pacific: sourced sites, corridors and trials.' },
  { id: 'exhibit-story', hash: '#story', n: '07', label: 'Story', blurb: 'Eight operable labs, the company wall and the news radar.' },
  { id: 'exhibit-method', hash: '#method', n: '08', label: 'Method', blurb: 'Assumptions, glossary and every dated source.' },
] as const;

export type ExhibitActId = (typeof EXHIBIT_ACTS)[number]['id'] | 'exhibit-top';
export type StorySlug = (typeof CHAPTERS)[number]['slug'];
export type AtlasViewRequest = 'world' | 'us' | 'midatlantic' | 'pacific';

export interface ExhibitTarget {
  /** The act section that owns the target. */
  act: ExhibitActId;
  /** The element to scroll to; the act itself unless a deeper anchor exists. */
  scrollId: string;
  /** Opens this Story chapter (and its lab) when present. */
  storySlug?: StorySlug;
  /** Switches the Atlas to this view when present. */
  atlasView?: AtlasViewRequest;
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
  '#learn': act('exhibit-story'),
};

/** Every hash resolves inside the exhibit; an unknown one opens the prologue, never a legacy page. */
export function resolveExhibitTarget(rawHash: string): ExhibitTarget {
  const hash = decodeURIComponent(rawHash.trim()).toLowerCase();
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
  if (hash.startsWith('#atlas')) return act('exhibit-atlas');

  return TOP;
}

/** The hash a Story chapter deep link uses. */
export const storyHash = (slug: StorySlug) => `#learn-${slug}`;
