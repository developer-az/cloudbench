import { describe, expect, it } from 'vitest';
import { ATLAS_LINK_VIEWS, labPage, resolveExhibitTarget } from '../exhibit/router';
import { pageCopy, STORY, storyIndex, TOPIC_GROUPS, topicFor, TOPICS } from '../exhibit/site';
import atlasData from '../data/atlas-sites.json';
import { CHAPTERS } from './chapters';

describe('resolveExhibitTarget', () => {
  // Every address any earlier version of the site handed out, and the page that now carries its content.
  it.each([
    ['', 'top'], ['#', 'top'], ['#exhibit', 'top'], ['#top', 'top'], ['#exhibit-top', 'top'],
    ['#light', 'photo'], ['#exhibit-light', 'photo'], ['#journey', 'photo'],
    ['#cost', 'app-bill'], ['#exhibit-cost', 'app-bill'], ['#compare', 'app-bill'], ['#workload', 'app-bill'],
    ['#monthly-total', 'app-bill'], ['#onramp', 'app-bill'], ['#link-price', 'cost'], ['#nearest-cloud', 'cloud-near'], ['#index', 'server-prices'],
    ['#bench', 'cloud-pick'], ['#exhibit-bench', 'cloud-pick'], ['#benchmarks', 'cloud-pick'],
    ['#benchmark', 'cloud-pick'], ['#cloud-bench', 'cloud-pick'],
    ['#latency-test', 'latency'], ['#latency', 'latency'], ['#measure', 'latency'],
    ['#model', 'fiber-price'], ['#exhibit-model', 'fiber-price'], ['#wire', 'fiber-price'], ['#method-sandbox', 'fiber-price'],
    ['#field', 'makers'], ['#exhibit-field', 'makers'], ['#optical', 'makers'], ['#vendors', 'makers'],
    ['#initiatives', 'next'], ['#exhibit-initiatives', 'next'],
    ['#atlas', 'map'], ['#exhibit-atlas', 'map'], ['#measure-title', 'map'], ['#maryland-dc', 'map'],
    ['#atlas-midatlantic', 'map'], ['#atlas-us', 'map'], ['#atlas-pacific', 'map'], ['#atlas-unknown', 'map'],
    ['#story', 'explore'], ['#exhibit-story', 'explore'], ['#learn', 'explore'], ['#learn-chapters', 'explore'],
    ['#news', 'news'], ['#exhibit-news', 'news'], ['#developments', 'news'],
    ['#showcase', 'history'], ['#showcase-timeline', 'history'], ['#exhibit-company', 'history'], ['#ciena', 'history'],
    ['#optical-debrief', 'backup'],
    ['#method', 'assumptions'], ['#exhibit-method', 'assumptions'], ['#method-assumptions', 'assumptions'],
    ['#assumptions-title', 'assumptions'], ['#excluded-title', 'assumptions'],
    ['#sources-title', 'sources'], ['#method-sources', 'sources'],
    ['#glossary', 'glossary'], ['#glossary-title', 'glossary'], ['#method-glossary', 'glossary'], ['#scenarios', 'glossary'],
    ['#arena', 'maker-pair'], ['#arena-optical', 'maker-pair'], ['#arena-reach', 'maker-pair'],
    ['#arena-cloud', 'server-pair'], ['#leaderboard', 'server-pair'], ['#head-to-head', 'server-pair'],
    ['#benchmarks-upper', 'top'], ['#not-a-view', 'top'], ['#%', 'top'],
  ])('opens "%s" on the %s page', (hash, page) => {
    expect(resolveExhibitTarget(hash).page).toBe(page);
  });

  it('opens each hands-on lesson by its original hash', () => {
    for (const chapter of CHAPTERS) {
      expect(resolveExhibitTarget(`#${chapter.id}`)).toEqual({ page: labPage(chapter.slug) });
    }
  });

  it.each([
    '#optical-restoration',
    '#optical-restoration?%',
    '#optical-restoration?v=1&rate=800&load=clear&steps=provision.cut.restore',
    '#optical-restoration?v=2&strategy=reserve&rate=800&load=clear&steps=provision.cut',
  ])('routes %s to the drill and preserves the replay record', (hash) => {
    expect(resolveExhibitTarget(hash)).toEqual({ page: 'drill', opticalHash: hash });
  });

  it('opens shareable map routes in the proper view', () => {
    for (const [id, view] of Object.entries(ATLAS_LINK_VIEWS)) {
      expect(atlasData.links.some((link) => link.id === id), id).toBe(true);
      expect(resolveExhibitTarget(`#atlas-${id}`)).toMatchObject({ page: 'map', atlasLink: id, atlasView: view });
    }
    expect(resolveExhibitTarget('#atlas-unknown').atlasLink).toBeUndefined();
    expect(resolveExhibitTarget('#maryland-dc').atlasView).toBe('midatlantic');
  });
});

describe('site table', () => {
  const views = TOPICS.flatMap((topic) => topic.views);

  it('gives every page its own hash, and every hash opens its own page', () => {
    const pages = [...STORY, ...views];
    expect(new Set(pages.map((item) => item.hash)).size).toBe(pages.length);
    expect(new Set(pages.map((item) => item.page)).size).toBe(pages.length);
    for (const item of pages) expect(resolveExhibitTarget(item.hash).page).toBe(item.page);
  });

  it('keeps the story and Explore apart', () => {
    for (const step of STORY) expect(topicFor(step.page)).toBeUndefined();
    for (const view of views) expect(storyIndex(view.page)).toBe(-1);
  });

  it('heads each page with the name its links use', () => {
    for (const group of TOPIC_GROUPS) {
      for (const topic of group.topics) {
        for (const view of topic.views) {
          expect(pageCopy(view.page)).toEqual({ kicker: group.question, title: topic.title, deck: view.deck });
        }
      }
    }
    expect(pageCopy('cost').kicker).toBe(`Step ${STORY.length} of ${STORY.length} · Cost`);
  });
});
