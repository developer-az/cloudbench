import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { OPTICAL_HASH } from '../lib/optical-restoration';
import { ArenaAct } from './ArenaAct';
import { AtlasAct } from './AtlasAct';
import type { AtlasRequest } from './AtlasAct';
import { BenchAct } from './BenchAct';
import { BenchLatency } from './BenchLatency';
import { CienaWall } from './CienaWall';
import { AppBill } from './AppBill';
import { CostStep } from './CostStep';
import { DistanceStep } from './DistanceStep';
import { EquipmentStep } from './EquipmentStep';
import { ExploreIndex } from './ExploreIndex';
import { FieldAct } from './FieldAct';
import { InitiativesAct } from './InitiativesAct';
import { LightAct } from './LightAct';
import { MarketAct } from './MarketAct';
import { MethodAct } from './MethodAct';
import { ModelAct } from './ModelAct';
import { ExhibitNavContext } from './nav';
import type { ExhibitNav } from './nav';
import { PageFoot, PageHead } from './PageFrame';
import { Prologue } from './Prologue';
import { resolveExhibitTarget } from './router';
import type { ExhibitTarget } from './router';
import { SiteBar } from './SiteBar';
import { pageCopy, STORY, storyIndex, storyPlace } from './site';
import type { PageId, StoryPage } from './site';
import { StoryAct } from './StoryAct';
import { OpticalRestoration } from './story-labs/OpticalRestoration';
import './exhibit.css';
import './site.css';

/** Where a visit should land: restored when it came from Back, otherwise the top or a deeper anchor. */
interface Arrival {
  target: ExhibitTarget;
  y?: number;
  /** The hash just left, so returning to Explore can put focus back on the link that was used. */
  from?: string;
}

const inApp = () => Boolean((window.history.state as { cloudbench?: boolean } | null)?.cloudbench);

/** Pages stay mounted while hidden, so a half-finished drill or a chosen setting survives a detour. */
function Page({ on, children }: { on: boolean; children: ReactNode }) {
  return <div className="page-body" hidden={!on}>{children}</div>;
}

export function ExhibitApp() {
  const [arrival, setArrival] = useState<Arrival>(() => ({ target: resolveExhibitTarget(window.location.hash) }));
  const page = arrival.target.page;
  const [atlasRequest, setAtlasRequest] = useState<AtlasRequest | null>(null);
  const [drill, setDrill] = useState({ hash: OPTICAL_HASH, nonce: 0 });
  const [place, setPlace] = useState<StoryPage | null>(null);
  const [drillDone, setDrillDone] = useState(false);
  const lastHash = useRef(window.location.hash);

  const apply = useCallback((hash: string, options: { fresh: boolean; y?: number }) => {
    const target = resolveExhibitTarget(hash);
    const { opticalHash } = target;
    setPlace((last) => storyPlace(last, target.page));
    if (target.atlasView) {
      setAtlasRequest((current) => ({ target: target.atlasLink, view: target.atlasView, nonce: (current?.nonce ?? 0) + 1 }));
    }
    // Moving around inside the site keeps the current run; a replay or a typed address starts its own.
    if (opticalHash && (options.fresh || opticalHash !== OPTICAL_HASH)) {
      setDrill((current) => ({ hash: opticalHash, nonce: current.nonce + 1 }));
    }
    setArrival({ target, y: options.y, from: lastHash.current });
    lastHash.current = hash;
  }, []);

  useEffect(() => {
    window.history.scrollRestoration = 'manual';
    apply(window.location.hash, { fresh: true });
    const onPop = () => {
      const state = window.history.state as { y?: number } | null;
      apply(window.location.hash, { fresh: !inApp(), y: state?.y });
    };
    const onHash = () => {
      if (window.location.hash !== lastHash.current) apply(window.location.hash, { fresh: true });
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onHash);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onHash);
    };
  }, [apply]);

  useLayoutEffect(() => {
    const { target, y, from } = arrival;
    document.title = target.page === 'top' ? 'CloudBench: Keep the light on' : `${pageCopy(target.page).title} · CloudBench`;

    const used = target.page === 'explore' && y !== undefined && from
      ? document.querySelector<HTMLElement>(`.explore a[href="${CSS.escape(from).replace(/^\\#/, '#')}"]`)
      : null;
    const anchor = target.scrollId ? document.getElementById(target.scrollId) : null;
    const top = target.page === 'top' ? null : document.getElementById('page-title');
    const heading = used ?? anchor?.querySelector<HTMLElement>('h2, h3') ?? anchor ?? top;
    if (heading) {
      if (!used && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }

    const land = () => {
      if (y !== undefined) window.scrollTo(0, y);
      else if (anchor) anchor.scrollIntoView();
      else window.scrollTo(0, 0);
    };
    land();
    // Fonts that arrive after a cold deep link move the anchor; settle once more if nobody has scrolled.
    if (!anchor || document.fonts.status !== 'loading') return;
    let current = true;
    const at = window.scrollY;
    void document.fonts.ready.then(() => { if (current && window.scrollY === at) land(); });
    return () => { current = false; };
  }, [arrival]);

  const nav = useMemo<ExhibitNav>(
    () => ({
      navigate: (hash) => {
        if (hash !== window.location.hash) {
          window.history.replaceState({ cloudbench: inApp(), y: window.scrollY }, '');
          window.history.pushState({ cloudbench: true }, '', `${window.location.pathname}${window.location.search}${hash}`);
        }
        apply(hash, { fresh: false });
      },
    }),
    [apply],
  );

  const on = (...pages: PageId[]) => pages.includes(page);
  const lab = page.startsWith('learn-') ? page : null;

  return (
    <ExhibitNavContext.Provider value={nav}>
      <div className="exhibit">
        <SiteBar page={page} storyHash={place ? STORY[storyIndex(place)]!.hash : '#exhibit'} />
        <main>
          <div hidden={page !== 'top'}><Prologue place={place} /></div>
          <div className="page" hidden={page === 'top'}>
            <PageHead page={page} />

            <Page on={on('equipment')}><EquipmentStep /></Page>
            <Page on={on('route', 'map')}><AtlasAct request={atlasRequest} guided={page === 'route'} /></Page>
            <Page on={on('distance')}><DistanceStep /></Page>
            <Page on={on('drill', 'backup')}><OpticalRestoration request={drill} screen={page === 'backup' ? 'backup' : 'drill'} onDone={setDrillDone} /></Page>
            <Page on={on('cost')}><CostStep /></Page>

            <Page on={on('explore')}><ExploreIndex /></Page>
            <Page on={on('photo')}><LightAct /></Page>
            {lab && <StoryAct key={lab} page={lab} />}
            <Page on={on('makers')}><FieldAct /></Page>
            <Page on={on('maker-pair')}><ArenaAct kind="optical" /></Page>
            <Page on={on('server-pair')}><ArenaAct kind="cloud" /></Page>
            <Page on={on('history', 'news')}><CienaWall view={page === 'news' ? 'news' : 'history'} /></Page>
            <Page on={on('next')}><InitiativesAct /></Page>
            <Page on={on('fiber-price')}><ModelAct /></Page>
            <Page on={on('app-bill')}><AppBill /></Page>
            <Page on={on('server-prices')}><MarketAct /></Page>
            <Page on={on('cloud-near')}><BenchAct nearest /></Page>
            <Page on={on('cloud-pick')}><BenchAct /></Page>
            <Page on={on('latency')}><BenchLatency /></Page>
            <Page on={on('assumptions')}><MethodAct part="assumptions" /></Page>
            <Page on={on('sources')}><MethodAct part="sources" /></Page>
            <Page on={on('glossary')}><MethodAct part="glossary" /></Page>

            <PageFoot page={page} drillDone={drillDone} />
          </div>
        </main>

        <footer className="exhibit-foot">
          <span>CloudBench · modeled costs, not quotes</span>
          <a href="https://github.com/developer-az/cloudbench" target="_blank" rel="noreferrer">
            Source code
          </a>
        </footer>
      </div>
    </ExhibitNavContext.Provider>
  );
}
