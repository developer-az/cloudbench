import { describe, expect, it } from 'vitest';
import { ATLAS_LINK_VIEWS, EXHIBIT_ACTS, resolveExhibitTarget } from '../exhibit/router';
import atlasData from '../data/atlas-sites.json';
import { CHAPTERS, LEARN_HASHES } from './chapters';

describe('resolveExhibitTarget', () => {
  it.each([
    ['', 'exhibit-top', 'exhibit-top'],
    ['#', 'exhibit-top', 'exhibit-top'],
    ['#exhibit', 'exhibit-top', 'exhibit-top'],
    ['#light', 'exhibit-light', 'exhibit-light'],
    ['#cost', 'exhibit-cost', 'exhibit-cost'],
    ['#bench', 'exhibit-bench', 'exhibit-bench'],
    ['#exhibit-bench', 'exhibit-bench', 'exhibit-bench'],
    ['#benchmarks', 'exhibit-bench', 'exhibit-bench'],
    ['#benchmark', 'exhibit-bench', 'exhibit-bench'],
    ['#cloud-bench', 'exhibit-bench', 'exhibit-bench'],
    ['#latency-test', 'exhibit-bench', 'exhibit-bench'],
    ['#latency', 'exhibit-bench', 'exhibit-bench'],
    ['#measure', 'exhibit-bench', 'exhibit-bench'],
    ['#benchmarks-upper', 'exhibit-top', 'exhibit-top'],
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
    ['#exhibit-company', 'exhibit-story', 'exhibit-company'],
    ['#learn-chapters', 'exhibit-story', 'story-panel'],
    ['#optical-debrief', 'exhibit-story', 'optical-debrief'],
    ['#glossary-title', 'exhibit-method', 'method-glossary'],
    ['#method-sandbox', 'exhibit-model', 'exhibit-model'],
    ['#sources-title', 'exhibit-method', 'method-sources'],
    ['#exhibit-atlas', 'exhibit-atlas', 'exhibit-atlas'],
    ['#arena', 'exhibit-light', 'arena'],
    ['#leaderboard', 'exhibit-light', 'arena'],
    ['#head-to-head', 'exhibit-light', 'arena'],
    ['#arena-optical', 'exhibit-light', 'arena'],
    ['#arena-reach', 'exhibit-light', 'arena-reach'],
    ['#arena-cloud', 'exhibit-light', 'arena'],
    ['#not-a-view', 'exhibit-top', 'exhibit-top'],
    ['#%', 'exhibit-top', 'exhibit-top'],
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

  it.each([
    '#optical-restoration',
    '#optical-restoration?%',
    '#optical-restoration?v=1&rate=800&load=clear&steps=provision.cut.restore',
    '#optical-restoration?v=2&strategy=reserve&rate=800&load=clear&steps=provision.cut',
  ])('routes %s to the drill and preserves the replay record', (hash) => {
    expect(resolveExhibitTarget(hash)).toEqual({
      act: 'exhibit-story',
      scrollId: 'optical-restoration',
      opticalHash: hash,
    });
  });

  it('switches the Atlas to the Mid-Atlantic view for regional deep links', () => {
    expect(resolveExhibitTarget('#atlas-midatlantic')).toMatchObject({ act: 'exhibit-atlas', atlasView: 'midatlantic' });
    expect(resolveExhibitTarget('#maryland-dc').atlasView).toBe('midatlantic');
  });

  it('selects the right Arena mode, including the prior cloud bookmarks', () => {
    expect(resolveExhibitTarget('#arena-optical').arenaMode).toBe('optical');
    expect(resolveExhibitTarget('#arena-reach').arenaMode).toBe('optical');
    for (const hash of ['#arena-cloud', '#leaderboard', '#head-to-head']) {
      expect(resolveExhibitTarget(hash).arenaMode).toBe('cloud');
    }
  });

  it('opens shareable Atlas routes in the proper map view', () => {
    for (const [id, view] of Object.entries(ATLAS_LINK_VIEWS)) {
      expect(atlasData.links.some((link) => link.id === id), id).toBe(true);
      expect(resolveExhibitTarget(`#atlas-${id}`)).toMatchObject({ atlasLink: id, atlasView: view });
    }
    expect(resolveExhibitTarget('#atlas-unknown').atlasLink).toBeUndefined();
  });

  it('lists nine numbered acts in order with unique hashes and ids', () => {
    expect(EXHIBIT_ACTS.map((item) => item.n)).toEqual([
      '01', '02', '03', '04', '05', '06', '07', '08', '09',
    ]);
    expect(EXHIBIT_ACTS.map((item) => item.id)).toEqual([
      'exhibit-light',
      'exhibit-cost',
      'exhibit-bench',
      'exhibit-model',
      'exhibit-field',
      'exhibit-initiatives',
      'exhibit-atlas',
      'exhibit-story',
      'exhibit-method',
    ]);
    expect(new Set(EXHIBIT_ACTS.map((item) => item.hash)).size).toBe(9);
    expect(new Set(EXHIBIT_ACTS.map((item) => item.id)).size).toBe(9);
    expect(EXHIBIT_ACTS.find((item) => item.id === 'exhibit-bench')?.hash).toBe('#bench');
  });
});
