import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import billRaw from './data/bill.json';
import cienaRaw from './data/ciena.json';
import raw from './data/compute.json';
import interconnectRaw from './data/interconnect.json';
import opticalRaw from './data/optical.json';
import scenariosRaw from './data/scenarios.json';
import vendorsRaw from './data/vendors.json';
import { LEARN_HASHES } from './lib/chapters';
import { compareWorkload } from './lib/estimate';
import {
  compareOnramps,
  formatTb,
  sliderFromTb,
  tbFromSlider,
} from './lib/interconnect';
import { centsToNano, formatCents, formatHourly, formatMonthly, formatPercent } from './lib/money';
import {
  compareWire, DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS, wireCurve, type CurvePoint,
} from './lib/wire';
import { OpticalPage } from './pages/OpticalPage';
import { ScenariosPage } from './pages/ScenariosPage';
import type {
  BillExtras,
  CienaSnapshot,
  ComputeSnapshot,
  InterconnectSnapshot,
  OpticalVendor,
  Provider,
  Scenario,
  VendorSnapshot,
} from './types';

const snapshot = raw as ComputeSnapshot;
const bill = billRaw as BillExtras;
const ciena = cienaRaw as CienaSnapshot;
const interconnect = interconnectRaw as InterconnectSnapshot;
const vendors = opticalRaw as OpticalVendor[];
const vendorSnapshot = vendorsRaw as VendorSnapshot;
const scenarios = scenariosRaw as Scenario[];
const IndexView = lazy(() => import('./pages/ReferenceViews').then(({ IndexView }) => ({ default: IndexView })));
const MethodView = lazy(() => import('./pages/ReferenceViews').then(({ MethodView }) => ({ default: MethodView })));

const CienaShowcase = lazy(() => import('./pages/CienaShowcase').then(({ CienaShowcase }) => ({ default: CienaShowcase })));
const LearnPage = lazy(() => import('./pages/LearnPage').then(({ LearnPage }) => ({ default: LearnPage })));

const CLOUD_CHAPTERS = new Set(['#workload', '#wire', '#onramp', '#monthly-total']);
const LEARN_CHAPTERS = new Set(LEARN_HASHES);
const METHOD_CHAPTERS = new Set(['#sources-title', '#assumptions-title', '#excluded-title', '#measure-title']);

const TERMS = [1, 3, 5] as const;

const SHAPES = [
  { vcpu: 2, memoryGb: 8 },
  { vcpu: 4, memoryGb: 16 },
  { vcpu: 8, memoryGb: 32 },
] as const;

const MARKS: Record<Provider, string> = { AWS: 'aws', Azure: 'az', GCP: 'gcp' };

const readOn = new Date(`${snapshot.retrievedAt}T00:00:00Z`).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const readOnOptical = new Date(`${vendorSnapshot.retrievedAt}T00:00:00Z`).toLocaleDateString(
  'en-GB',
  {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  },
);

const VIEWS = ['ciena', 'optical', 'compare', 'scenarios', 'index', 'method', 'learn'] as const;
type ViewName = (typeof VIEWS)[number];

const storedView = (): ViewName | null => {
  const value = (window.history.state as { view?: unknown } | null)?.view;
  return typeof value === 'string' && (VIEWS as readonly string[]).includes(value) ? (value as ViewName) : null;
};

const hashView = (hash: string): ViewName => {
  if (!hash) return 'ciena';
  if (hash.startsWith('#showcase')) return 'ciena';
  if (CLOUD_CHAPTERS.has(hash)) return 'compare';
  if (LEARN_CHAPTERS.has(hash)) return 'learn';
  if (METHOD_CHAPTERS.has(hash)) return 'method';
  return 'optical';
};

// '#showcase' marks the Ciena view; no element carries that id.
const sectionOf = (hash: string) => (hash.length > 1 && hash !== '#showcase' ? hash.slice(1) : undefined);

export function App() {
  const [view, setView] = useState<ViewName>(() => storedView() ?? hashView(window.location.hash));
  useEffect(() => {
    if (!storedView()) {
      window.history.replaceState({ ...(window.history.state ?? {}), view }, '', window.location.href);
    }
    // run once, on the initial entry only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const focusToken = useRef(0);
  const focusTarget = useCallback((section?: string) => {
    const token = ++focusToken.current;
    const tick = (attempt: number) => {
      if (token !== focusToken.current) return;
      if (section) {
        const el = document.getElementById(section);
        if (el) {
          el.scrollIntoView();
          el.focus({ preventScroll: true });
          return;
        }
        if (attempt < 40) window.setTimeout(() => tick(attempt + 1), 25);
        return;
      }
      document.getElementById('main-content')?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    tick(0);
  }, []);
  // Bumping the token turns every pending retry into a no-op.
  useEffect(() => {
    const section = sectionOf(window.location.hash);
    if (section) focusTarget(section);
    return () => {
      focusToken.current++;
    };
  }, [focusTarget]);
  useEffect(() => {
    const onPop = (event: PopStateEvent) => {
      const state = event.state as { view?: ViewName; section?: string } | null;
      const { hash } = window.location;
      const next = state?.view && VIEWS.includes(state.view) ? state.view : hashView(hash);
      setView(next);
      focusTarget(state?.section ?? sectionOf(hash));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [focusTarget]);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
  );
  const [vcpu, setVcpu] = useState(2);
  const [hours, setHours] = useState(730);
  const [storageGb, setStorageGb] = useState(100);
  const [egressGb, setEgressGb] = useState(500);
  const [requestsM, setRequestsM] = useState(5);
  const [durationMs, setDurationMs] = useState(200);
  const [memoryMb, setMemoryMb] = useState(512);
  const [postgresOn, setPostgresOn] = useState(true);
  const [postgresGb, setPostgresGb] = useState(100);
  const [distance, setDistance] = useState(500);
  const [capacity, setCapacity] = useState(3200);
  const [protectedLine, setProtectedLine] = useState(false);
  const [term, setTerm] = useState(3);
  const [transponderCost, setTransponderCost] = useState(DEFAULT_TRANSPONDER_COST_CENTS / 100);
  const [fiberCost, setFiberCost] = useState(DEFAULT_FIBER_PER_KM_CENTS / 100);
  const [volumeTb, setVolumeTb] = useState(100);
  const [rampGbps, setRampGbps] = useState(10);

  const offers = useMemo(() => {
    const shape = SHAPES.find((s) => s.vcpu === vcpu) ?? SHAPES[0];
    return compareWorkload(snapshot, bill, {
      ...shape,
      hoursPerMonth: Math.max(1, hours),
      storageGb: Math.max(0, storageGb),
      egressGb: Math.max(0, egressGb),
      serverless: {
        requests: Math.max(0, requestsM) * 1_000_000,
        durationMs: Math.max(0, durationMs),
        memoryMb: Math.max(0, memoryMb),
      },
      postgres: postgresOn ? { storageGb: Math.max(0, postgresGb) } : undefined,
    });
  }, [vcpu, hours, storageGb, egressGb, requestsM, durationMs, memoryMb, postgresOn, postgresGb]);

  const wire = useMemo(
    () =>
      compareWire(vendors, {
        distanceKm: Math.max(1, distance),
        capacityGbps: Math.max(1, capacity),
        protected: protectedLine,
        years: term,
        transponderCostCents: Math.max(0, Math.round(transponderCost * 100)),
        fiberPerKmMonthCents: Math.max(0, Math.round(fiberCost * 100)),
      }),
    [distance, capacity, protectedLine, term, transponderCost, fiberCost],
  );

  const curve = useMemo(
    () =>
      wireCurve(vendors, {
        distanceKm: distance,
        capacityGbps: Math.max(1, capacity),
        protected: protectedLine,
        years: term,
        transponderCostCents: Math.max(0, Math.round(transponderCost * 100)),
        fiberPerKmMonthCents: Math.max(0, Math.round(fiberCost * 100)),
      }),
    [distance, capacity, protectedLine, term, transponderCost, fiberCost],
  );

  const onramps = useMemo(
    () => compareOnramps(bill.egress, interconnect, volumeTb, rampGbps),
    [volumeTb, rampGbps],
  );
  const bestRamp = onramps.find((offer) => offer.plan) ?? null;
  const rampMax = Math.max(
    ...onramps.map((offer) => Math.max(offer.totalNanoUsd, offer.internetNanoUsd)),
    1,
  );

  const cheapest = offers[0];
  const dearest = offers[offers.length - 1];
  const spread = cheapest && dearest ? dearest.monthlyNanoUsd - cheapest.monthlyNanoUsd : 0;
  const shape = SHAPES.find((s) => s.vcpu === vcpu) ?? SHAPES[0];
  const bestWire = wire[0];
  const bestWireNames = wire.filter((offer) => offer.monthlyCents === bestWire?.monthlyCents)
    .map((offer) => offer.vendor.name);
  const wireNanoUsd = bestWire ? centsToNano(bestWire.monthlyCents) : 0;
  const totalNanoUsd = (cheapest?.monthlyNanoUsd ?? 0) + wireNanoUsd;
  const wireShare = totalNanoUsd > 0 ? wireNanoUsd / totalNanoUsd : 0;

  const openView = (next: typeof view, section?: string) => {
    const url = next === 'ciena' ? '#showcase' : `${window.location.pathname}${window.location.search}`;
    window.history.pushState({ view: next, section }, '', url);
    setView(next);
    focusTarget(section);
  };

  const openLearn = (section?: string) => {
    window.history.pushState({ view: 'learn' }, '', section ? `#${section}` : window.location.pathname);
    setView('learn');
    focusTarget(section);
  };

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('cloudbench-theme', next);
    setTheme(next);
  };

  const applyScenario = (scenario: Scenario) => {
    setVcpu(scenario.workload.vcpu);
    setHours(scenario.workload.hoursPerMonth);
    setStorageGb(scenario.workload.storageGb);
    setEgressGb(scenario.workload.egressGb);
    setRequestsM(scenario.workload.serverless.requests / 1_000_000);
    setDurationMs(scenario.workload.serverless.durationMs);
    setMemoryMb(scenario.workload.serverless.memoryMb);
    setPostgresOn(true);
    setPostgresGb(scenario.workload.postgresGb);
    setDistance(scenario.wire.distanceKm);
    setCapacity(scenario.wire.capacityGbps);
    setProtectedLine(scenario.wire.protected);
    setTerm(scenario.wire.years);
    setTransponderCost(DEFAULT_TRANSPONDER_COST_CENTS / 100);
    setFiberCost(DEFAULT_FIBER_PER_KM_CENTS / 100);
    openView('compare');
  };

  return (
    // Learn reuses the photo-journey look, so it opts out of the tool views' `:not(.app-optical)` rules.
    <div className={`app app-${view}${view === 'learn' || view === 'ciena' ? ' app-optical' : ''}`}>
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="./">
            <Mark />
            <span>Cloudbench</span>
          </a>
          <nav className="view-nav" aria-label="Views">
            <button
              type="button"
              aria-current={view === 'ciena' ? 'page' : undefined}
              onClick={() => openView('ciena')}
            >
              Ciena
            </button>
            <button
              type="button"
              aria-current={view === 'optical' ? 'page' : undefined}
              onClick={() => openView('optical')}
            >
              Optical
            </button>
            <button
              type="button"
              aria-current={view === 'compare' ? 'page' : undefined}
              onClick={() => openView('compare')}
            >
              Cloud
            </button>
            <button
              type="button"
              aria-current={view === 'scenarios' ? 'page' : undefined}
              onClick={() => openView('scenarios')}
            >
              Scenarios
            </button>
            <button type="button" onClick={() => openView('compare', 'onramp')}>
              On-ramp
            </button>
            <button
              type="button"
              aria-current={view === 'index' ? 'page' : undefined}
              onClick={() => openView('index')}
            >
              Index
            </button>
            <button
              type="button"
              aria-current={view === 'learn' ? 'page' : undefined}
              onClick={() => openView('learn')}
            >
              Learn
            </button>
          </nav>
          <span className="scope-label">
            {view === 'ciena'
              ? 'Ciena · the long game'
              : view === 'learn'
              ? 'Learn · a Ciena story'
              : view === 'optical'
                ? 'Optical · 6 vendors'
                : `Cloud · ${snapshot.regionLabel}`}
          </span>
          {view !== 'learn' && view !== 'ciena' && (
            <span className="stamp">
              Snapshot{' '}
              <time dateTime={view === 'optical' ? vendorSnapshot.retrievedAt : snapshot.retrievedAt}>
                {view === 'optical' ? readOnOptical : readOn}
              </time>
            </span>
          )}
        </div>
      </header>

      <main className="page" id="main-content" tabIndex={-1}>
        {view === 'optical' ? (
          <OpticalPage
            ciena={ciena}
            vendors={vendors}
            profiles={vendorSnapshot.vendors}
            onOpenCloud={() => openView('compare')}
          />
        ) : view === 'ciena' ? (
          <Suspense fallback={<p role="status">Loading the Ciena showcase…</p>}>
            <CienaShowcase onOpenLearn={openLearn} />
          </Suspense>
        ) : view === 'learn' ? (
          <Suspense fallback={<p role="status">Loading the lessons…</p>}><LearnPage onOpenOptical={() => openView('optical', 'journey')} /></Suspense>
        ) : view === 'index' ? (
          <Suspense fallback={<p role="status">Loading the price index…</p>}><IndexView /></Suspense>
        ) : view === 'scenarios' ? (
          <ScenariosPage
            scenarios={scenarios}
            compute={snapshot}
            bill={bill}
            vendors={vendors}
            onApply={applyScenario}
          />
        ) : view === 'method' ? (
          <Suspense fallback={<p role="status">Loading methods and sources…</p>}>
            <MethodView compute={snapshot} vendors={vendors} vendorDate={vendorSnapshot.retrievedAt} interconnect={interconnect} />
          </Suspense>
        ) : (
          <>
        <header className="masthead tool-masthead cloud-masthead">
          <div>
            <h1>Follow the cloud bill.</h1>
            <p className="lede">
              Say you run a small app. You pay for a server, space for its files, and the data it sends out.
              Compare that same job on AWS, Azure and Google Cloud, then see what a private connection adds.
            </p>
          </div>
          <dl className="cloud-receipt" aria-label="Current workload">
            <div><dt>Server</dt><dd>{shape.vcpu} vCPU · {shape.memoryGb} GB memory</dd></div>
            <div><dt>Files stored</dt><dd>{storageGb.toLocaleString('en-US')} GB</dd></div>
            <div><dt>Data sent per month</dt><dd>{egressGb.toLocaleString('en-US')} GB</dd></div>
          </dl>
        </header>
        <nav className="tool-chapters" aria-label="Cloud chapters">
          <a href="#workload">Compare cloud bills</a>
          <a href="#wire">Price the fiber route</a>
          <a href="#onramp">Compare ways to connect</a>
          <a href="#monthly-total">See the combined bill</a>
        </nav>

        <section id="workload" className="tool-section" aria-labelledby="workload-title">
          <h2 id="workload-title">What does the app cost?</h2>
        <div className="layout">
          <aside className="controls" aria-label="Workload">
            <div className="field">
              <p className="field-label" id="shape-label">
                Server size
              </p>
              <div className="segmented" role="group" aria-labelledby="shape-label">
                {SHAPES.map((s) => (
                  <button
                    key={s.vcpu}
                    type="button"
                    aria-pressed={s.vcpu === vcpu}
                    onClick={() => setVcpu(s.vcpu)}
                  >
                    <strong>{s.vcpu}</strong> vCPU
                    <span>{s.memoryGb} GB</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span className="field-label" id="hours-label">
                Hours per month
              </span>
              <input
                className="hours"
                type="number"
                min={1}
                max={744}
                step={1}
                value={hours}
                aria-labelledby="hours-label"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setHours(Number.isFinite(next) ? Math.min(744, Math.max(1, next)) : 1);
                }}
              />
              <span className="field-hint">730 is always on. Fewer hours price a working day.</span>
            </label>

            <div className="pair-fields">
              <label className="field">
                <span className="field-label">Storage, GB</span>
                <input
                  className="hours"
                  type="number"
                  min={0}
                  step={50}
                  value={storageGb}
                  onChange={(e) => setStorageGb(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="field">
                <span className="field-label">Data sent out, GB</span>
                <input
                  className="hours"
                  type="number"
                  min={0}
                  step={50}
                  value={egressGb}
                  onChange={(e) => setEgressGb(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
            </div>

            <details className="more">
              <summary>
                Functions · {requestsM}M calls · {durationMs} ms · {memoryMb} MB
              </summary>
              <div className="more-grid">
                <label>
                  <span>Requests, M</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={requestsM}
                    onChange={(e) => setRequestsM(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Duration, ms</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={durationMs}
                    onChange={(e) => setDurationMs(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Memory, MB</span>
                  <input
                    type="number"
                    min={128}
                    step={128}
                    value={memoryMb}
                    onChange={(e) => setMemoryMb(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
              </div>
            </details>

            <details className="more" open>
              <summary>
                Managed Postgres · {postgresOn ? `${postgresGb} GB` : 'off'}
              </summary>
              <div className="more-grid two">
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={postgresOn}
                    onChange={(e) => setPostgresOn(e.target.checked)}
                  />
                  <span>Include</span>
                </label>
                <label>
                  <span>Storage, GB</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={postgresGb}
                    disabled={!postgresOn}
                    onChange={(e) => setPostgresGb(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
              </div>
            </details>

            <details className="more explain-inline">
              <summary>What these inputs mean</summary>
              <dl className="explain-list compact">
                <div>
                  <dt>Shape</dt>
                  <dd>
                    The vCPU and memory of the machine. Providers are matched on these numbers, not
                    on their product names.
                  </dd>
                </div>
                <div>
                  <dt>Hours</dt>
                  <dd>
                    Hours per month the instance is billed for. 730 is always on; fewer hours prices
                    a working day.
                  </dd>
                </div>
                <div>
                  <dt>Storage</dt>
                  <dd>
                    Provisioned block storage attached to the instance — not object storage,
                    snapshots or backups.
                  </dd>
                </div>
                <div>
                  <dt>Egress</dt>
                  <dd>
                    Data leaving the region for the public internet. Traffic between zones or
                    regions is not included.
                  </dd>
                </div>
                <div>
                  <dt>Functions</dt>
                  <dd>
                    Calls, duration and memory per call. AWS and Azure bill GB-seconds; GCP bills
                    vCPU-seconds and GiB-seconds separately.
                  </dd>
                </div>
                <div>
                  <dt>Postgres</dt>
                  <dd>
                    A separate managed database instance with its own compute and storage, not a
                    database running on the application server.
                  </dd>
                </div>
              </dl>
            </details>

            <div className="field">
              <p className="field-label">Region</p>
              <p className="field-value">{snapshot.regionLabel}</p>
              <p className="field-hint">
                us-east-1 · eastus · us-east1. Same region class, different cities.
              </p>
            </div>

            <p className="controls-note">
              {shape.vcpu} vCPU and {shape.memoryGb} GB, on-demand Linux, one instance per
              provider.
            </p>
          </aside>

          <section className="results" aria-live="polite">
            {cheapest && dearest ? (
              <p className="verdict">
                <strong>{cheapest.provider}</strong> is cheapest at{' '}
                <strong>{formatMonthly(cheapest.monthlyNanoUsd)}</strong> a month
                {spread > 0 ? (
                  <>
                    {' '}
                    — <span className="save">{formatMonthly(spread)}</span> below{' '}
                    {dearest.provider}
                  </>
                ) : (
                  ' — all three agree'
                )}
                .
              </p>
            ) : (
              <p className="verdict">No provider publishes an instance this large.</p>
            )}

            <ul className="offers">
              {offers.map((offer) => {
                const isCheapest = offer === cheapest;
                return (
                  <li
                    key={offer.provider}
                    className={`offer${isCheapest ? ' is-cheapest' : ''}`}
                  >
                    <div className="offer-head">
                      <span className={`provider provider-${MARKS[offer.provider]}`}>
                        {offer.provider}
                      </span>
                      {isCheapest && <span className="tag">Cheapest</span>}
                    </div>

                    <p className="instance">{offer.instance}</p>

                    <p className="price">
                      {formatMonthly(offer.monthlyNanoUsd)}
                      <span>/mo</span>
                    </p>
                    <p className="rate mono">
                      {formatHourly(offer.hourlyNanoUsd)}/hr compute × {hours} h
                    </p>
                    <p className="breakdown">
                      {formatMonthly(offer.computeNanoUsd)} compute ·{' '}
                      {formatMonthly(offer.storageNanoUsd)} storage ·{' '}
                      {formatMonthly(offer.egressNanoUsd)} egress
                      {offer.serverlessNanoUsd > 0 && (
                        <> · {formatMonthly(offer.serverlessNanoUsd)} functions</>
                      )}
                      {offer.postgresNanoUsd > 0 && (
                        <> · {formatMonthly(offer.postgresNanoUsd)} postgres</>
                      )}
                    </p>

                    <div className="meter" aria-hidden="true">
                      <span style={{ width: `${Math.max(4, offer.shareOfMax * 100)}%` }} />
                    </div>

                    <p className="delta">
                      {isCheapest ? (
                        <>Baseline for this shape</>
                      ) : (
                        <>
                          +{formatMonthly(offer.vsCheapestNanoUsd)} vs {cheapest!.provider} ·{' '}
                          {formatPercent(
                            offer.monthlyNanoUsd / cheapest!.monthlyNanoUsd - 1,
                          )}{' '}
                          more
                        </>
                      )}
                    </p>

                    <div className="offer-foot">
                      <span className="mono">{offer.region}</span>
                      <a href={offer.source} target="_blank" rel="noreferrer">
                        List price ↗
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>

            {bestWire && (
              <a
                className="wire-jump"
                href="#wire"
              >
                <span className="wire-jump-label">The wire</span>
                <span className="wire-jump-main">
                  {formatCents(bestWire.monthlyCents)}/mo ·{' '}
                  {distance.toLocaleString('en-US')} km
                </span>
                <span className="wire-jump-arrow" aria-hidden="true">
                  ↓
                </span>
              </a>
            )}

            <p className="basis">
              <strong>What's in this number.</strong> On-demand Linux compute, block storage,
              internet egress, serverless functions and managed Postgres for this workload — no
              support, commitments or inter-region transfer.
            </p>
          </section>
        </div>
        </section>

        <section className="wire" id="wire" aria-labelledby="wire-title">
          <div className="wire-head">
            <div className="wire-copy">
              <h2 id="wire-title">Price a private fiber route.</h2>
              <p className="wire-lede">
                If the app needs a private link between sites, add the cost of renting fiber and
                the boxes that send data as light. Change the distance or capacity to see where the
                three equipment platforms land.
              </p>
            </div>

            <div className="wire-inputs">
              <label>
                <span>Distance, km</span>
                <input
                  type="number"
                  min={1}
                  step={50}
                  value={distance}
                  onChange={(e) => setDistance(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
              <label>
                <span>Capacity, Gbps</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={capacity}
                  onChange={(e) => setCapacity(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={protectedLine}
                  onChange={(e) => setProtectedLine(e.target.checked)}
                />
                <span>Backup equipment</span>
              </label>
            </div>
          </div>

          <details className="explain">
            <summary>What these inputs mean</summary>
            <dl className="explain-list">
              <div>
                <dt>Distance</dt>
                <dd>
                  How far the fibre runs between the two sites. Light fades with distance, so a
                  longer route can force a slower wavelength or another regenerator.
                </dd>
              </div>
              <div>
                <dt>Capacity</dt>
                <dd>
                  The total bandwidth you want between the sites, not the speed of one wavelength.
                  More capacity means more wavelengths side by side on the same fibre.
                </dd>
              </div>
              <div>
                <dt>1+1 protection</dt>
                <dd>
                  Two copies of every wavelength on separate paths, so one cut does not take the
                  service down. It roughly doubles the line-side equipment.
                </dd>
              </div>
              <div>
                <dt>Transponder cost</dt>
                <dd>
                  What one line-side unit costs to buy. Vendors negotiate this, so it is an input
                  rather than a public list price.
                </dd>
              </div>
              <div>
                <dt>Fibre, $/km-month</dt>
                <dd>
                  What the glass itself costs per kilometre per month. Dark fibre and right-of-way
                  vary enormously by route, which is why this is yours to set.
                </dd>
              </div>
              <div>
                <dt>Term</dt>
                <dd>
                  The years over which the equipment cost is spread. A longer term lowers the
                  monthly line but locks you in for longer.
                </dd>
              </div>
            </dl>
          </details>

          <p className="wire-why">
            Cloud prices stop at the region edge. The bytes still have to travel, and at this
            distance that path costs more than every cloud line combined — which is why the wire is
            in the bill, not an appendix.
          </p>

          <div className="compare-map">
            <div>
              <h3>What you are comparing</h3>
              <p>
                One route: {distance.toLocaleString('en-US')} km,{' '}
                {capacity.toLocaleString('en-US')} Gbps,{' '}
                {protectedLine ? '1+1 protected' : 'unprotected'}. Every platform is asked the same
                question — the fastest wavelength it can carry, the regenerators the reach forces,
                and the transponders that follow.
              </p>
            </div>
            <div>
              <h3>What it leaves out</h3>
              <p>
                Negotiated line-side prices, SLA, power and rack space. Transponders use the unit
                cost in Assumptions; reach mixes published figures, trial results and modeling assumptions.
              </p>
            </div>
          </div>

          <div className="platforms" aria-label="Platform data">
            {vendors.map((vendor) => {
              const top = vendor.rates[0]!;
              return (
                <article key={vendor.id} className="plat-card">
                  <p className="plat-name">{vendor.name}</p>
                  <a
                    className="plat-link"
                    href={vendor.source}
                    target="_blank"
                    rel="noreferrer"
                    title={vendor.note}
                  >
                    {vendor.platform} ↗
                  </a>
                  <p className="plat-max">
                    {rateLabel(top.gbps)}
                    <span> max per wavelength</span>
                  </p>
                  <ul className="plat-rates">
                    {vendor.rates.map((rate) => (
                      <li key={rate.gbps}>
                        {rateLabel(rate.gbps)} · {rate.reachKm.toLocaleString('en-US')} km
                      </li>
                    ))}
                  </ul>
                  <p className="plat-role">{vendor.role}</p>
                </article>
              );
            })}
          </div>

          {wire.length === 0 ? (
            <p className="empty-wire">No platform in the set reaches this distance.</p>
          ) : (
            <div className="table-wrap">
              <table className="wire-table">
                <thead>
                  <tr>
                    <th>Platform</th>
                    <th>Wavelength</th>
                    <th className="num">Waves</th>
                    <th className="num">Regens/λ</th>
                    <th className="num">Transponders</th>
                    <th className="num">Per month</th>
                  </tr>
                </thead>
                <tbody>
                  {wire.map((offer) => (
                    <tr
                      key={offer.vendor.id}
                      className={offer.monthlyCents === bestWire?.monthlyCents ? 'is-best' : undefined}
                    >
                      <td>
                        <span className="vendor-name">{offer.vendor.name}</span>
                        <a
                          className="platform"
                          href={offer.vendor.source}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {offer.vendor.platform} ↗
                        </a>
                      </td>
                      <td>
                        <span className="rate mono">{rateLabel(offer.rate.gbps)}</span>
                        <span className="reach">{offer.rate.reachKm.toLocaleString('en-US')} km reach</span>
                      </td>
                      <td className="num">{offer.wavelengths}</td>
                      <td className="num">{offer.regenerators}</td>
                      <td className="num">{offer.transponders}</td>
                      <td className="num monthly">
                        {offer.monthlyCents === bestWire?.monthlyCents && <span className="tag">Lowest estimate</span>}
                        {formatCents(offer.monthlyCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="wire-foot">
            <p>
              {bestWire ? (
                <>
                  <strong>{bestWireNames.length > 1 ? `${bestWireNames.join(', ')} tie for the lowest estimate.` : `${bestWire.vendor.name} has the lowest estimate.`}</strong>{' '}
                  {bestWire.vendor.name}’s{' '}
                  {rateLabel(bestWire.rate.gbps)} rate reaches{' '}
                  {bestWire.rate.reachKm.toLocaleString('en-US')} km, so{' '}
                  {capacity.toLocaleString('en-US')} Gbps fits in {bestWire.wavelengths} wavelength
                  {bestWire.wavelengths === 1 ? '' : 's'} with{' '}
                  {bestWire.regenerators === 0
                    ? 'no regeneration'
                    : `${bestWire.regenerators} regenerator${bestWire.regenerators === 1 ? '' : 's'} per wavelength`}
                  . That needs {bestWire.transponders} transponder
                   {bestWire.transponders === 1 ? '' : 's'}. Estimated one-way travel time is{' '}
                   {bestWire.latencyMs.toFixed(1)} ms (
                  {(bestWire.latencyMs * 2).toFixed(1)} ms round trip).
                </>
              ) : (
                <>Pick a route within reach of at least one platform.</>
              )}
            </p>

            <details className="assumptions">
              <summary>Assumptions</summary>
              <div className="assumption-grid">
                <label>
                  <span>Transponder, $</span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={transponderCost}
                    onChange={(e) => setTransponderCost(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Fibre, $/km-month</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={fiberCost}
                    onChange={(e) => setFiberCost(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Term</span>
                  <select value={term} onChange={(e) => setTerm(Number(e.target.value))}>
                    {TERMS.map((y) => (
                      <option key={y} value={y}>
                        {y} years
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="assumption-note">
                Line-side list prices are negotiated, so the transponder cost and fibre rate are
                inputs here, not vendor quotes. Capacity and reach are published platform figures.
              </p>
            </details>
          </div>

          <div className="scrub">
            <div className="scrub-head">
              <div>
                <p className="scrub-label">Cost by distance</p>
                <p className="scrub-value">
                  {distance.toLocaleString('en-US')} km ·{' '}
                  {bestWire ? `${formatCents(bestWire.monthlyCents)}/mo` : 'no route'}
                </p>
              </div>
              <input
                type="range"
                min={100}
                max={6000}
                step={100}
                value={Math.min(6000, Math.max(100, distance))}
                aria-label="Route distance"
                onChange={(e) => setDistance(Number(e.target.value))}
              />
            </div>
            <CurveChart
              points={curve}
              currentKm={distance}
              currentCents={bestWire?.monthlyCents ?? 0}
            />
            <p className="scrub-note">
              Each step is the point where the model changes: a wavelength rate that no longer
              reaches, or one more regenerator.
            </p>
          </div>

          <details className="model">
            <summary>How the wire is calculated</summary>
            <ol>
              <li>
                <strong>Wavelengths</strong> — capacity ÷ the fastest rate the platform can carry
                over the route, rounded up.
              </li>
              <li>
                <strong>Regenerators</strong> — distance ÷ the modeled reach at that rate, rounded
                up, minus one per wavelength.
              </li>
              <li>
                <strong>Transponders</strong> — wavelengths × spans × protection, so 1+1 doubles the
                line side.
              </li>
              <li>
                <strong>Monthly cost</strong> — transponders × unit cost ÷ term, plus fibre at the
                rate per km-month.
              </li>
            </ol>
            <p>
              The model picks the rate that needs the fewest transponders, not the fastest one
              available: at 2,500 km an 800G wavelength with one regenerator can beat 400G without
              one.
            </p>
          </details>
        </section>

        <section className="onramp" id="onramp" aria-labelledby="onramp-title" tabIndex={-1}>
          <div className="wire-head">
            <div className="wire-copy">
              <h2 id="onramp-title">Internet or private connection?</h2>
              <p className="wire-lede">
                Data leaving the cloud can travel over the public internet or a private connection
                called an on-ramp. The private option adds a fixed fee but often costs less per
                gigabyte. Compare both options at the same monthly volume.
              </p>
            </div>

            <div className="wire-inputs">
              <label>
                <span>Data sent out, TB/month</span>
                <input
                  type="number"
                  min={1}
                  max={40_000}
                  step={10}
                  value={volumeTb}
                  onChange={(e) => setVolumeTb(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
              <div className="ramp-cap">
                <span className="ramp-cap-label">Circuit</span>
                <div className="ramp-cap-buttons" role="group" aria-label="Circuit size">
                  {[1, 10, 100].map((gbps) => (
                    <button
                      key={gbps}
                      type="button"
                      aria-pressed={gbps === rampGbps}
                      onClick={() => setRampGbps(gbps)}
                    >
                      {gbps}G
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <details className="explain">
            <summary>What these inputs mean</summary>
            <dl className="explain-list">
              <div>
                <dt>Egress, TB/month</dt>
                <dd>
                  The bytes you send out of the cloud each month. Both the internet and the circuit
                  are priced for exactly the same volume, so the comparison is like for like.
                </dd>
              </div>
              <div>
                <dt>Circuit</dt>
                <dd>
                  The port speed. A bigger circuit has a higher fixed fee but carries more before a
                  second one is needed. 10 Gbps is the smallest size all three sell.
                </dd>
              </div>
              <div>
                <dt>Break-even</dt>
                <dd>
                  The monthly volume where the circuit's fixed fee is paid back by its cheaper
                  per-gigabyte rate. Below it, the internet is cheaper.
                </dd>
              </div>
              <div>
                <dt>80% of line</dt>
                <dd>
                  Networks are planned below 100% so a failure or a burst still fits. The model
                  treats 80% of line rate as usable capacity.
                </dd>
              </div>
            </dl>
          </details>

          <p className="wire-why">
            A circuit only makes sense once the per-gigabyte saving covers its fixed fee. That
            crossing is not the same on three clouds: it depends on the port price, on how steeply
            that provider's internet egress steps down, and on whether it will even sell you the
            circuit size you want.
          </p>

          <div className="scrub">
            <div className="scrub-head">
              <div>
                <p className="scrub-label">Monthly volume</p>
                <p className="scrub-value">{formatTb(volumeTb)}</p>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={0.5}
                value={sliderFromTb(volumeTb)}
                aria-label="Monthly egress volume"
                onChange={(e) => setVolumeTb(tbFromSlider(Number(e.target.value)))}
              />
            </div>
            <div className="ramp-scale" aria-hidden="true">
              <span>10 TB</span>
              <span>100 TB</span>
              <span>1,000 TB</span>
              <span>4,000 TB</span>
            </div>
            <p className="scrub-note">
              Log scale. 10 Gbps is the smallest circuit all three sell; at 80% of line rate it
              carries 2,628 TB a month, and past that the model adds a second circuit.
            </p>
          </div>

          <ul className="ramp-cards">
            {onramps.map((offer) => {
              const isBest = offer === bestRamp;
              const saves = offer.savedNanoUsd > 0;
              const savedShare =
                offer.internetNanoUsd > 0 ? offer.savedNanoUsd / offer.internetNanoUsd : 0;

              return (
                <li
                  key={offer.price.provider}
                  className={`ramp-card${isBest ? ' is-cheapest' : ''}${
                    offer.plan ? '' : ' is-unavailable'
                  }`}
                >
                  <div className="offer-head">
                    <span className={`provider provider-${MARKS[offer.price.provider]}`}>
                      {offer.price.provider}
                    </span>
                    {isBest && <span className="tag">Cheapest</span>}
                  </div>
                  <p className="instance">{offer.price.product}</p>

                  {offer.plan ? (
                    <>
                      <p className="price">
                        {formatMonthly(offer.totalNanoUsd)}
                        <span>/mo</span>
                      </p>
                      <p className="rate mono">
                        {formatMonthly(offer.fixedNanoUsd)} circuit +{' '}
                        {formatMonthly(offer.transferNanoUsd)} transfer
                      </p>

                      <div className="ramp-bars">
                        <div className="ramp-bar">
                          <span className="ramp-label">Internet</span>
                          <span className="ramp-track">
                            <i
                              style={{
                                width: `${(offer.internetNanoUsd / rampMax) * 100}%`,
                              }}
                            />
                          </span>
                          <b>{formatMonthly(offer.internetNanoUsd)}</b>
                        </div>
                        <div className="ramp-bar is-circuit">
                          <span className="ramp-label">Circuit</span>
                          <span className="ramp-track">
                            <i
                              style={{
                                width: `${(offer.totalNanoUsd / rampMax) * 100}%`,
                              }}
                            />
                          </span>
                          <b>{formatMonthly(offer.totalNanoUsd)}</b>
                        </div>
                      </div>

                      <p className={`ramp-delta${saves ? ' is-save' : ' is-premium'}`}>
                        {saves ? (
                          <>
                            Saves {formatMonthly(offer.savedNanoUsd)} (
                            {formatPercent(savedShare)}) vs internet
                          </>
                        ) : (
                          <>Costs {formatMonthly(-offer.savedNanoUsd)} more than internet</>
                        )}
                      </p>

                      <p className="ramp-meta">
                        {offer.circuits} × {offer.plan.gbps} Gbps ·{' '}
                        {formatPercent(offer.utilization)} of line
                        {offer.breakEvenTb != null && (
                          <> · pays back at {formatTb(offer.breakEvenTb)}</>
                        )}
                      </p>
                    </>
                  ) : (
                    <p className="ramp-unavailable">
                      <strong>No {rampGbps} Gbps circuit.</strong> {offer.price.note}
                    </p>
                  )}

                  <div className="offer-foot">
                    <span className="mono">
                      {offer.plan ? offer.plan.note : 'Not offered'}
                    </span>
                    <a href={offer.price.source} target="_blank" rel="noreferrer">
                      List price ↗
                    </a>
                  </div>
                </li>
              );
            })}
          </ul>

          {bestRamp && (
            <p className="ramp-verdict">
              <strong>
                {bestRamp.price.provider} is the cheapest way in at {formatTb(volumeTb)}.
              </strong>{' '}
              It costs {formatMonthly(bestRamp.totalNanoUsd)} a month on {bestRamp.circuits} ×{' '}
              {bestRamp.plan!.gbps} Gbps
              {bestRamp.savedNanoUsd > 0
                ? `, ${formatMonthly(bestRamp.savedNanoUsd)} below ${bestRamp.price.provider}'s own internet egress`
                : `, against ${formatMonthly(bestRamp.internetNanoUsd)} for internet egress`}
              . Break-even at this circuit size:{' '}
              {onramps
                .filter((offer) => offer.plan)
                .map(
                  (offer) =>
                    `${offer.price.provider} ${
                      offer.breakEvenTb == null ? '—' : formatTb(offer.breakEvenTb)
                    }`,
                )
                .join(' · ')}
              .
            </p>
          )}

          <div className="compare-map">
            <div>
              <h3>What the circuit includes</h3>
              <p>
                The port or circuit, the gateway or VLAN attachment it needs, and data transfer out
                over the circuit at each provider's rate. Every figure is a list price for the
                region above; the circuit sizes are the ones each provider publishes.
              </p>
            </div>
            <div>
              <h3>What it leaves out</h3>
              <p>
                Cross-connects, carrier and partner fees, your own router ports, and the build to
                the point of presence — that is the wire. Internet egress uses each provider's own
                tier table, not a flat rate.
              </p>
            </div>
          </div>

          <details className="model">
            <summary>How the on-ramp is calculated</summary>
            <ol>
              <li>
                <strong>Circuits</strong> — monthly volume ÷ usable capacity of one circuit, rounded
                up. Usable capacity is line rate × 80% × 730 hours, so a 10 Gbps circuit carries
                2,628 TB.
              </li>
              <li>
                <strong>Fixed</strong> — the chosen circuit size × the number of circuits, including
                the gateway or attachment that size requires.
              </li>
              <li>
                <strong>Transfer</strong> — every gigabyte sent over the circuit, at that provider's
                rate. GCP bills in gibibytes, so the volume is converted before its rate is applied.
              </li>
              <li>
                <strong>Internet</strong> — the same volume through the public internet, after the
                free allowance, walking each provider's tier table.
              </li>
              <li>
                <strong>Break-even</strong> — the volume where the two are equal, solved numerically
                because a second circuit steps the fixed fee up.
              </li>
            </ol>
            <p>
              The wire and the on-ramp are two ways to reach the cloud, not two line items: the
              total below uses the wire, so the circuit is priced here and not added to it.
            </p>
          </details>
        </section>

        <section className="total" id="monthly-total" aria-labelledby="total-title">
          <h2 id="total-title">Put the bill together.</h2>
          <div className="total-parts">
            <div>
              <span className="total-label">Cloud bill</span>
              <strong>{formatMonthly(cheapest?.monthlyNanoUsd ?? 0)}</strong>
              <span className="total-sub">{cheapest?.provider ?? 'No estimate'}</span>
            </div>
            <div>
              <span className="total-label">The wire</span>
              <strong>{bestWire ? formatCents(bestWire.monthlyCents) : '—'}</strong>
              <span className="total-sub">
                {bestWire ? `${bestWireNames.length > 1 ? 'Tied lowest price' : bestWire.vendor.name} · ${distance.toLocaleString('en-US')} km` : 'No route estimate'}
              </span>
            </div>
            <div className="total-sum">
              <span className="total-label">Total</span>
              <strong>{bestWire && cheapest ? formatMonthly(totalNanoUsd) : '—'}</strong>
              <span className="total-sub">per month, before tax and discounts</span>
            </div>
          </div>
          {bestWire && cheapest && (
            <div className="split" aria-hidden="true">
              <span className="split-cloud" style={{ width: `${(1 - wireShare) * 100}%` }} />
              <span className="split-wire" style={{ width: `${wireShare * 100}%` }} />
            </div>
          )}
          <p className="total-note">
            {bestWire && cheapest
              ? `The fiber route makes up ${formatPercent(wireShare)} of this monthly estimate. The on-ramp comparison is separate.`
              : 'A combined estimate needs both a cloud price and a fiber route price.'}
          </p>
        </section>
          </>
        )}
      </main>

      <footer className="foot">
        <span>Cloudbench · a cost model, not a quote</span>
        <button type="button" className="theme-toggle" onClick={toggleTheme}>
          {theme === 'dark' ? 'Light theme' : 'Dark theme'}
        </button>
        <button type="button" className="foot-method" onClick={() => openView('method')}>
          Method and sources
        </button>
        <a href="https://github.com/developer-az/cloudbench">Source</a>
      </footer>
    </div>
  );
}

function rateLabel(gbps: number): string {
  return gbps >= 1000 ? `${(gbps / 1000).toFixed(1).replace(/\.0$/, '')}T` : `${gbps}G`;
}

/** The cheapest wire price by distance, with the current route marked. */
function CurveChart({
  points,
  currentKm,
  currentCents,
}: {
  points: CurvePoint[];
  currentKm: number;
  currentCents: number;
}) {
  const W = 600;
  const H = 110;
  const pad = 6;
  const maxKm = 6000;
  const maxCents = Math.max(...points.map((p) => p.cents), 1);
  const x = (km: number) => pad + (Math.min(km, maxKm) / maxKm) * (W - pad * 2);
  const y = (cents: number) => H - pad - (cents / maxCents) * (H - pad * 2 - 12);
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.km).toFixed(1)},${y(p.cents).toFixed(1)}`)
    .join('');

  return (
    <svg
      className="curve"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Cheapest wire cost by route distance"
    >
      <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} className="curve-base" />
      <text x={pad} y={pad + 5} className="curve-axis">{formatCents(maxCents).replace('.00', '')}</text>
      <path d={line} className="curve-line" />
      <circle cx={x(currentKm)} cy={y(currentCents)} r="3.4" className="curve-dot" />
      <text x={pad} y={H - 1} className="curve-axis">
        0
      </text>
      <text x={x(3000)} y={H - 1} textAnchor="middle" className="curve-axis">
        3,000 km
      </text>
      <text x={W - pad} y={H - 1} textAnchor="end" className="curve-axis">
        6,000
      </text>
    </svg>
  );
}

/** A bench: the baseline every offer is measured against. */
function Mark() {
  return (
    <svg className="mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 20h20" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 20v-5M12 20v-9M19 20V7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="19" cy="7" r="2.4" fill="currentColor" />
    </svg>
  );
}
