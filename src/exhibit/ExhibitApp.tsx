import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import vendorsRaw from '../data/optical.json';
import { OPTICAL_DEBRIEF_ID } from '../lib/optical-restoration';
import { loadPlace, nextPlace, savePlace } from '../lib/resume';
import type { OpticalVendor } from '../types';
import { ArenaAct } from './ArenaAct';
import { AtlasAct } from './AtlasAct';
import type { AtlasRequest } from './AtlasAct';
import { BenchAct } from './BenchAct';
import { ChapterRail } from './ChapterRail';
import { CienaWall } from './CienaWall';
import { CostAct } from './CostAct';
import { FieldAct } from './FieldAct';
import { InitiativesAct } from './InitiativesAct';
import { LightAct } from './LightAct';
import { MethodAct } from './MethodAct';
import { ModelAct } from './ModelAct';
import { ExhibitNavContext } from './nav';
import type { ExhibitNav } from './nav';
import { Prologue } from './Prologue';
import { ARENA_REACH_ID, NEAREST_CLOUD_ID, REFERENCE_STOPS, resolveExhibitTarget, STORY_STOPS } from './router';
import type { ArenaMode, ExhibitTarget, StorySlug } from './router';
import { StoryAct } from './StoryAct';
import { OpticalRestoration } from './story-labs/OpticalRestoration';
import './exhibit.css';
import './signal-guide.css';
import './notebook.css';
import './chapter-workshop.css';
import './watch-and-locate.css';
import './signal-and-board.css';

const vendors = vendorsRaw as OpticalVendor[];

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

  const onRead = useCallback((id: string) => setPlace((saved) => nextPlace(saved, id, 'exhibit-top')), []);
  useEffect(() => { if (place) savePlace(place); }, [place]);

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
      const el = document.getElementById(target.scrollId) ?? (needsRender ? null : document.getElementById(target.act));
      // A deep link must still reach its content when the surrounding reference is folded.
      let disclosure = el?.closest<HTMLDetailsElement>('details:not([open])');
      while (disclosure) {
        disclosure.open = true;
        disclosure = disclosure.parentElement?.closest<HTMLDetailsElement>('details:not([open])') ?? null;
      }
      if (el?.getClientRects().length) {
        const land = () => el.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'auto', block: 'start' });
        land();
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
      if (attempt < 40) window.setTimeout(() => tick(attempt + 1), 25);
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
      <div className="exhibit notebook">
        <ChapterRail onRead={onRead} />
        <main>
          <Prologue resume={resumeStop && { ...resumeStop, go: () => resume(resumeStop.id, resumeStop.hash) }} />
          <CienaWall />
          <AtlasAct request={atlasRequest} />
          <ArenaAct kind={arenaMode} />
          <div className="drill-chapter">
            <OpticalRestoration request={opticalRequest} debriefRequested={debriefRequested} />
          </div>
          <CostAct />
          <LightAct vendors={vendors} />
          <BenchAct nearestNonce={nearestNonce} />
          <ModelAct />
          <FieldAct />
          <InitiativesAct />
          <StoryAct request={storyRequest} />
          <MethodAct />
        </main>

        <footer className="exhibit-foot">
          <span>Cloudbench · a cost model, not a quote</span>
          <a href="https://github.com/developer-az/cloudbench" target="_blank" rel="noreferrer">
            Source
          </a>
        </footer>

      </div>
    </ExhibitNavContext.Provider>
  );
}
