import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { bootDone, bootLit, firstOpening } from '../lib/boot';
import { OPTICAL_DEBRIEF_ID } from '../lib/optical-restoration';
import { loadPlace, nextPlace, savePlace } from '../lib/resume';
import type { AtlasRequest } from './AtlasAct';
import { ChapterRail } from './ChapterRail';
import { ExhibitNavContext } from './nav';
import type { ExhibitNav } from './nav';
import { Prologue } from './Prologue';
import { ARENA_REACH_ID, NEAREST_CLOUD_ID, REFERENCE_STOPS, resolveExhibitTarget, STORY_STOPS } from './router';
import type { ArenaMode, ExhibitTarget, StorySlug } from './router';
import './shell.css';

// The opening renders first; the chapters, their data and their styles follow in one piece. They download at
// once, but wait for the entrance to finish (or for the first sign of a reader) before taking the main thread.
const ENTRANCE_MS = 1700;
const loadChapters = () => import('./Sections');
let openChapters = () => {};
const entranceOver = new Promise<void>((resolve) => { openChapters = resolve; });
const Sections = lazy(() => {
  const chapters = loadChapters();
  return Promise.all([chapters, entranceOver]).then(([module]) => module);
});

class ChaptersFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { bootDone(); }
  render() {
    return this.state.failed
      ? <div className="chapters-pending" role="alert"><p>The chapters did not load. Check your connection, then <a href="">reload the page</a>.</p></div>
      : this.props.children;
  }
}

const SCROLL_KEY = 'cloudbench:scroll';
/** Where a reload or a return from another site should put the reader back, when no link says otherwise. */
function savedScroll(): number {
  try {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (window.location.hash || !entry || entry.type === 'navigate') return 0;
    return Number(window.sessionStorage.getItem(SCROLL_KEY)) || 0;
  } catch {
    return 0;
  }
}

const STOPS = [...STORY_STOPS, ...REFERENCE_STOPS];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function focusInside(el: HTMLElement) {
  const heading =
    el.matches('h1, h2, h3, [tabindex]') ? el : el.querySelector<HTMLElement>('h1, h2, h3, [tabindex="-1"]');
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}

export function ExhibitApp() {
  const [atlasRequest, setAtlasRequest] = useState<AtlasRequest | null>(null);
  const [arenaMode, setArenaMode] = useState<ArenaMode>('optical');
  const [storyRequest, setStoryRequest] = useState<{ slug: StorySlug; nonce: number } | null>(null);
  const [opticalRequest, setOpticalRequest] = useState<{ hash: string; nonce: number } | null>(null);
  const [debriefRequested, setDebriefRequested] = useState(false);
  const [nearestNonce, setNearestNonce] = useState(0);
  const [place, setPlace] = useState(() => loadPlace(STOPS.map((stop) => stop.id)));
  const scrollToken = useRef(0);
  const ready = useRef(false);
  const [back] = useState(savedScroll);
  // A link into a chapter, or a return to one, skips the opening's entrance.
  const [intro] = useState(() => !back && resolveExhibitTarget(window.location.hash).act === 'exhibit-top' && firstOpening());

  const [elsewhere] = useState(() => Boolean(back) || resolveExhibitTarget(window.location.hash).act !== 'exhibit-top');

  const onRead = useCallback((id: string) => setPlace((saved) => nextPlace(saved, id, 'exhibit-top')), []);
  useEffect(() => { if (place) savePlace(place); }, [place]);

  const onReady = useCallback(() => {
    ready.current = true;
    if (!back) return;
    window.scrollTo(0, back);
    bootDone();
  }, [back]);

  useEffect(() => {
    if (!intro) { openChapters(); return; }
    const timer = window.setTimeout(openChapters, ENTRANCE_MS);
    const events = ['wheel', 'touchstart', 'keydown', 'click'] as const;
    events.forEach((name) => window.addEventListener(name, openChapters, { once: true, passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, openChapters));
    };
  }, [intro]);

  // At the top, the page is ready once the opening and its type are. Slow type never holds it for long.
  useEffect(() => {
    bootLit(80);
    if (back || resolveExhibitTarget(window.location.hash).act !== 'exhibit-top') return;
    let over = false;
    const finish = () => { if (!over) { over = true; bootDone(); } };
    void Promise.all([document.fonts.load("650 80px 'Archivo'"), document.fonts.load("450 16px 'Archivo'")]).then(finish, finish);
    const timer = window.setTimeout(finish, 900);
    return () => { over = true; window.clearTimeout(timer); };
  }, [back]);

  useEffect(() => {
    const keep = () => { try { window.sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY))); } catch { /* a convenience */ } };
    window.addEventListener('pagehide', keep);
    return () => window.removeEventListener('pagehide', keep);
  }, []);

  const scrollTo = useCallback((target: ExhibitTarget, smooth: boolean) => {
    const token = ++scrollToken.current;
    if (target.act === 'exhibit-top') {
      window.scrollTo({ top: 0, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
      const opening = document.getElementById(target.scrollId);
      if (opening && smooth) focusInside(opening);
      return;
    }
    // Chapters switch on the next render, so retry briefly until the anchor exists and is laid out.
    const tick = (attempt: number) => {
      if (token !== scrollToken.current) return;
      const needsRender = target.scrollId === OPTICAL_DEBRIEF_ID || target.scrollId === ARENA_REACH_ID;
      const el = !ready.current ? null : document.getElementById(target.scrollId) ?? (needsRender ? null : document.getElementById(target.act));
      // A deep link must still reach its content when the surrounding reference is folded.
      let disclosure = el?.closest<HTMLDetailsElement>('details:not([open])');
      while (disclosure) {
        disclosure.open = true;
        disclosure = disclosure.parentElement?.closest<HTMLDetailsElement>('details:not([open])') ?? null;
      }
      if (el?.getClientRects().length) {
        const land = () => el.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'auto', block: 'start' });
        land();
        bootDone();
        focusInside(el);
        // On a cold load, wrapping in earlier chapters can shift the anchor as the fonts arrive.
        if (!smooth && document.fonts.status === 'loading') {
          const heading = document.activeElement;
          void document.fonts.ready.then(() => {
            if (token === scrollToken.current && heading === document.activeElement &&
                Math.abs(el.getBoundingClientRect().top) < window.innerHeight / 3) land();
          });
        }
        return;
      }
      // Until the chapters are in the page there is nothing to count against.
      if (!ready.current) window.setTimeout(() => tick(0), 50);
      else if (attempt < 40) window.setTimeout(() => tick(attempt + 1), 25);
      else bootDone();
    };
    tick(0);
  }, []);

  const apply = useCallback(
    (target: ExhibitTarget, smooth: boolean) => {
      const { storySlug, atlasView, atlasLink, opticalHash, arenaMode } = target;
      if (storySlug) setStoryRequest((current) => ({ slug: storySlug, nonce: (current?.nonce ?? 0) + 1 }));
      if (target.act === 'exhibit-atlas' && target.scrollId === 'exhibit-atlas') {
        setAtlasRequest((current) => ({ target: atlasLink, view: atlasView ?? 'world', nonce: (current?.nonce ?? 0) + 1 }));
      }
      if (arenaMode) setArenaMode(arenaMode);
      if (opticalHash) setOpticalRequest((current) => ({ hash: opticalHash, nonce: (current?.nonce ?? 0) + 1 }));
      if (target.scrollId === NEAREST_CLOUD_ID) setNearestNonce((nonce) => nonce + 1);
      setDebriefRequested(target.scrollId === OPTICAL_DEBRIEF_ID);
      scrollTo(target, smooth);
    },
    [scrollTo],
  );

  // A deep link lands without animation; Back, Forward and edited hashes move smoothly.
  useEffect(() => {
    apply(resolveExhibitTarget(window.location.hash), false);
    const sync = () => apply(resolveExhibitTarget(window.location.hash), true);
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      scrollToken.current++;
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, [apply]);

  const nav = useMemo<ExhibitNav>(
    () => ({
      navigate: (hash: string) => {
        if (hash !== window.location.hash) {
          window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
        }
        apply(resolveExhibitTarget(hash), true);
      },
    }),
    [apply],
  );

  const resumeStop = STOPS.find((stop) => stop.id === place);
  /** Goes back to the section as it was left: a drill run or map selection is not reset. */
  const resume = (id: string, hash: string) => {
    window.history.pushState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    if (id === OPTICAL_DEBRIEF_ID) setDebriefRequested(true);
    scrollTo({ act: 'exhibit-story', scrollId: id }, true);
  };

  return (
    <ExhibitNavContext.Provider value={nav}>
      <div className="exhibit">
        <ChapterRail onRead={onRead} />
        <main>
          <Prologue intro={intro} elsewhere={elsewhere} resume={resumeStop && { ...resumeStop, go: () => resume(resumeStop.id, resumeStop.hash) }} />
          <ChaptersFallback>
            <Suspense fallback={<div className="chapters-pending"><p role="status">Loading the chapters</p></div>}>
              <Sections atlasRequest={atlasRequest} arenaMode={arenaMode} storyRequest={storyRequest}
                opticalRequest={opticalRequest} debriefRequested={debriefRequested} nearestNonce={nearestNonce} onReady={onReady} />
            </Suspense>
          </ChaptersFallback>
        </main>

        <footer className="exhibit-foot">
          <span>CloudBench. A cost model, not a quote.</span>
          <a href="https://github.com/developer-az/cloudbench" target="_blank" rel="noreferrer">
            Source on GitHub
          </a>
        </footer>
      </div>
    </ExhibitNavContext.Provider>
  );
}
