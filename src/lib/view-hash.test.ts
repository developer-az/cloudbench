import { describe, expect, it } from 'vitest';
import { EXHIBIT_ACTS, resolveExhibitTarget } from '../exhibit/router';
import { CHAPTERS, LEARN_HASHES } from './chapters';

describe('resolveExhibitTarget', () => {
  it.each([
    ['', 'exhibit-top', 'exhibit-top'],
    ['#', 'exhibit-top', 'exhibit-top'],
    ['#exhibit', 'exhibit-top', 'exhibit-top'],
    ['#light', 'exhibit-light', 'exhibit-light'],
    ['#cost', 'exhibit-cost', 'exhibit-cost'],
    ['#model', 'exhibit-model', 'exhibit-model'],
    ['#field', 'exhibit-field', 'exhibit-field'],
    ['#initiatives', 'exhibit-initiatives', 'exhibit-initiatives'],
    ['#atlas', 'exhibit-atlas', 'exhibit-atlas'],
    ['#story', 'exhibit-story', 'exhibit-story'],
    ['#method', 'exhibit-method', 'exhibit-method'],
    ['#news', 'exhibit-story', 'exhibit-news'],
    ['#learn', 'exhibit-story', 'exhibit-story'],
    ['#optical', 'exhibit-field', 'exhibit-field'],
    ['#compare', 'exhibit-cost', 'exhibit-cost'],
    ['#workload', 'exhibit-cost', 'exhibit-cost'],
    ['#wire', 'exhibit-model', 'exhibit-model'],
    ['#showcase', 'exhibit-story', 'exhibit-company'],
    ['#showcase-timeline', 'exhibit-story', 'exhibit-company'],
    ['#glossary-title', 'exhibit-method', 'method-glossary'],
    ['#method-sandbox', 'exhibit-model', 'exhibit-model'],
    ['#sources-title', 'exhibit-method', 'method-sources'],
    ['#exhibit-atlas', 'exhibit-atlas', 'exhibit-atlas'],
    ['#not-a-view', 'exhibit-top', 'exhibit-top'],
  ])('routes "%s" to %s (%s)', (hash, act, scrollId) => {
    const target = resolveExhibitTarget(hash);
    expect(target.act).toBe(act);
    expect(target.scrollId).toBe(scrollId);
  });

  it('opens the matching Story chapter for every learn hash', () => {
    for (const chapter of CHAPTERS) {
      expect(resolveExhibitTarget(`#${chapter.id}`)).toEqual({
        act: 'exhibit-story',
        scrollId: 'story-panel',
        storySlug: chapter.slug,
      });
    }
    for (const hash of LEARN_HASHES) expect(resolveExhibitTarget(hash).act).toBe('exhibit-story');
  });

  it('switches the Atlas to the Mid-Atlantic view for regional deep links', () => {
    expect(resolveExhibitTarget('#atlas-midatlantic')).toMatchObject({ act: 'exhibit-atlas', atlasView: 'midatlantic' });
    expect(resolveExhibitTarget('#maryland-dc').atlasView).toBe('midatlantic');
  });

  it('lists eight numbered acts with unique hashes', () => {
    expect(EXHIBIT_ACTS.map((item) => item.n)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08']);
    expect(new Set(EXHIBIT_ACTS.map((item) => item.hash)).size).toBe(8);
  });
});
