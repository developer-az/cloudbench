import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import vendorsRaw from '../data/optical.json';
import { OPTICAL_DEBRIEF_ID } from '../lib/optical-restoration';
import type { OpticalVendor } from '../types';
import { ArenaAct } from './ArenaAct';
import { AtlasAct } from './AtlasAct';
import type { AtlasRequest } from './AtlasAct';
import { BenchAct } from './BenchAct';
import { ChapterRail } from './ChapterRail';
import { CostAct } from './CostAct';
import { FieldAct } from './FieldAct';
import { InitiativesAct } from './InitiativesAct';
import { LightAct } from './LightAct';
import { MethodAct } from './MethodAct';
import { ModelAct } from './ModelAct';
import { ExhibitNavContext } from './nav';
import type { ExhibitNav } from './nav';
import { Prologue } from './Prologue';
import { ARENA_REACH_ID, resolveExhibitTarget } from './router';
import type { ArenaMode, ExhibitTarget, StorySlug } from './router';
import { StoryAct } from './StoryAct';
import './exhibit.css';

const vendors = vendorsRaw as OpticalVendor[];

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// A target is ready once it is laid out and not hidden inside a closed disclosure.
const isReady = (el: HTMLElement) =>
  el.getClientRects().length > 0 && el.closest('details:not([open])') === null;

function focusInside(el: HTMLElement) {
  const heading =
    el.matches('h2, h3, [tabindex]') ? el : el.querySelector<HTMLElement>('h2, h3, [tabindex="-1"]');
  if (!heading) return;
  if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
  heading.focus({ preventScroll: true });
}

export function ExhibitApp() {
  const [contentsOpen, setContentsOpen] = useState(false);
  // The sheet returns focus to whatever opened it, and a tap does not focus that trigger by itself.
  const contentsOpener = useRef<HTMLElement | null>(null);
  const [atlasRequest, setAtlasRequest] = useState<AtlasRequest | null>(null);
  const [arenaMode, setArenaMode] = useState<ArenaMode>('optical');
  const [storyRequest, setStoryRequest] = useState<{ slug: StorySlug; nonce: number } | null>(null);
  const [opticalRequest, setOpticalRequest] = useState<{ hash: string; nonce: number } | null>(null);
  const [debriefRequested, setDebriefRequested] = useState(false);
  const scrollToken = useRef(0);

  const scrollTo = useCallback((target: ExhibitTarget, smooth: boolean) => {
    const token = ++scrollToken.current;
    if (target.act === 'exhibit-top') {
      window.scrollTo({ top: 0, behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
      return;
    }
    // Chapters switch on the next render, so retry briefly until the anchor exists and is laid out.
    const tick = (attempt: number) => {
      if (token !== scrollToken.current) return;
      const needsRender = target.scrollId === OPTICAL_DEBRIEF_ID || target.scrollId === ARENA_REACH_ID;
      const el = document.getElementById(target.scrollId) ?? (needsRender ? null : document.getElementById(target.act));
      if (el && isReady(el)) {
        el.scrollIntoView({ behavior: smooth && !reducedMotion() ? 'smooth' : 'auto', block: 'start' });
        focusInside(el);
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
      if (target.act === 'exhibit-atlas') {
        setAtlasRequest((current) => ({ target: atlasLink, view: atlasView ?? 'world', nonce: (current?.nonce ?? 0) + 1 }));
      }
      if (arenaMode) setArenaMode(arenaMode);
      if (opticalHash) setOpticalRequest((current) => ({ hash: opticalHash, nonce: (current?.nonce ?? 0) + 1 }));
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

  // Acts rise in as they enter the viewport. The prologue keeps its own arrival motion.
  useEffect(() => {
    if (reducedMotion()) return;
    const root = document.querySelector('.exhibit');
    const sections = Array.from(root?.querySelectorAll<HTMLElement>('section') ?? []);
    if (!root || sections.length === 0) return;
    root.classList.add('reveal-on');
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -8% 0px' },
    );
    for (const section of sections) {
      const rect = section.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) {
        section.classList.add('is-in');
      } else {
        io.observe(section);
      }
    }
    return () => io.disconnect();
  }, []);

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

  return (
    <ExhibitNavContext.Provider value={nav}>
      <div className="exhibit">
        <Prologue
          onContents={(trigger) => {
            contentsOpener.current = trigger;
            setContentsOpen(true);
          }}
        />
        <ArenaAct kind={arenaMode} />
        <LightAct vendors={vendors} />
        <CostAct />
        <BenchAct />
        <ModelAct />
        <FieldAct />
        <InitiativesAct />
        <AtlasAct request={atlasRequest} />
        <StoryAct request={storyRequest} opticalRequest={opticalRequest} debriefRequested={debriefRequested} />
        <MethodAct />

        <footer className="exhibit-foot">
          <span>Cloudbench · a cost model, not a quote</span>
          <a href="https://github.com/developer-az/cloudbench" target="_blank" rel="noreferrer">
            Source
          </a>
        </footer>

        <ChapterRail open={contentsOpen} onOpenChange={setContentsOpen} openerRef={contentsOpener} />
      </div>
    </ExhibitNavContext.Provider>
  );
}
