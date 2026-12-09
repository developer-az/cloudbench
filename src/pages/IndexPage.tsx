import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { IndexEntry, IndexSnapshot, LatencySnapshot, Provider } from '../types';
import { filterIndex, perVcpu, summarise } from '../lib/index-stats';
import { formatHourly, formatMonthly } from '../lib/money';
import './index-view.css';

const PROVIDERS: Array<'all' | Provider> = ['all', 'AWS', 'Azure', 'GCP'];
const PROVIDER_LIST: Provider[] = ['AWS', 'Azure', 'GCP'];
const VCPU_STEPS = [0, 2, 4, 8, 16];
const PAGE_SIZE = 50;
const TOP_SHOWN = 10;
const HOURS = 730;
const X_TICKS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
const MONTHLY_TICKS = [10, 100, 1_000, 10_000, 100_000];
const RATE_TICKS = [0.002, 0.01, 0.1, 1];

type PriceMode = 'monthly' | 'rate';

/** One plotted position. Prices that land on the same screen point share a bucket. */
interface PlotPoint {
  key: string;
  cx: number;
  cy: number;
  entries: IndexEntry[];
}

interface Pad {
  l: number;
  r: number;
  t: number;
  b: number;
}

interface PlotLayout {
  w: number;
  h: number;
  pad: Pad;
  plotW: number;
  plotH: number;
  points: PlotPoint[];
  dotPaths: Record<Provider, string>;
  xTicks: number[];
  yTicks: number[];
  xAt: (value: number) => number;
  yAt: (value: number) => number;
}

const keyOf = (entry: IndexEntry) => `${entry.provider}:${entry.region}:${entry.instance}`;
const monthlyNano = (entry: IndexEntry) => entry.hourlyNanoUsd * HOURS;
const monthlyUsd = (entry: IndexEntry) => monthlyNano(entry) / 1e9;
const rateUsd = (entry: IndexEntry) => perVcpu(entry) / 1e9;
const byRate = (a: IndexEntry, b: IndexEntry) => perVcpu(a) - perVcpu(b);
const providerClass = (provider: Provider) => `ix-${provider.toLowerCase()}`;

/** The smallest 1-2-5 step at or below the data, so a log axis starts on a round price. */
function niceLow(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * base).reverse().find((step) => step <= value) ?? base / 10;
}

/** The smallest 1-2-5 step at or above the data. */
function niceHigh(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 10;
  const base = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * base).find((step) => step >= value) ?? base * 10;
}

/** Log mapping with the low end at `from` and the high end at `to`. */
function logMap(domain: [number, number], from: number, to: number) {
  const low = Math.log10(domain[0]);
  const span = Math.log10(domain[1]) - low || 1;
  return (value: number) => {
    const clamped = Math.min(Math.max(value, domain[0]), domain[1]);
    return from + ((Math.log10(clamped) - low) / span) * (to - from);
  };
}

export function IndexPage({
  index,
  latency,
}: {
  index: IndexSnapshot;
  latency: LatencySnapshot;
}) {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<'all' | Provider>('all');
  const [minVcpu, setMinVcpu] = useState(0);
  const [mode, setMode] = useState<PriceMode>('monthly');
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);
  const [hoverPointKey, setHoverPointKey] = useState<string | null>(null);
  const [pointIndex, setPointIndex] = useState(0);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [jumpKey, setJumpKey] = useState<string | null>(null);
  const [plotWidth, setPlotWidth] = useState(900);

  const plotWrap = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>());

  useEffect(() => {
    const node = plotWrap.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect.width ?? 0);
      if (next > 0) setPlotWidth(next);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // A new filter set starts at the first page.
  useEffect(() => {
    setPage(0);
    setJumpKey(null);
  }, [query, provider, minVcpu]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of index.entries) {
      map.set(entry.provider, (map.get(entry.provider) ?? 0) + 1);
    }
    return map;
  }, [index.entries]);

  const filtered = useMemo(
    () => filterIndex(index.entries, { query, provider, minVcpu }),
    [index.entries, query, provider, minVcpu],
  );
  const summary = useMemo(() => summarise(filtered), [filtered]);

  const ranked = useMemo(() => [...filtered].sort(byRate), [filtered]);
  const top = useMemo(() => ranked.slice(0, TOP_SHOWN), [ranked]);

  const pageCount = Math.max(1, Math.ceil(ranked.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * PAGE_SIZE;
  const rows = useMemo(
    () => ranked.slice(pageStart, pageStart + PAGE_SIZE),
    [ranked, pageStart],
  );

  const pinnedEntry = useMemo(
    () => (pinnedKey ? (index.entries.find((entry) => keyOf(entry) === pinnedKey) ?? null) : null),
    [index.entries, pinnedKey],
  );

  // A pending jump waits for its page to render, then scrolls to and focuses the row.
  useEffect(() => {
    if (!listOpen || jumpKey === null) return;
    const row = rowRefs.current.get(jumpKey);
    if (!row) return;
    row.scrollIntoView({ block: 'center' });
    row.focus({ preventScroll: true });
    setJumpKey(null);
  }, [listOpen, jumpKey, currentPage, rows]);

  // Fixed domains over the whole index: filtering removes marks without moving the frame.
  const ranges = useMemo(() => {
    let vMin = Infinity;
    let vMax = 0;
    let mMin = Infinity;
    let mMax = 0;
    let rMin = Infinity;
    let rMax = 0;
    for (const entry of index.entries) {
      vMin = Math.min(vMin, entry.vcpu);
      vMax = Math.max(vMax, entry.vcpu);
      const monthly = monthlyUsd(entry);
      mMin = Math.min(mMin, monthly);
      mMax = Math.max(mMax, monthly);
      const rate = rateUsd(entry);
      rMin = Math.min(rMin, rate);
      rMax = Math.max(rMax, rate);
    }
    return { vMin, vMax, mMin, mMax, rMin, rMax };
  }, [index.entries]);

  const domains = useMemo(() => {
    const xHigh = 2 ** Math.ceil(Math.log2(Math.max(ranges.vMax, 2)));
    return {
      x: [1, xHigh] as [number, number],
      monthly: [niceLow(ranges.mMin), niceHigh(ranges.mMax)] as [number, number],
      rate: [niceLow(ranges.rMin), niceHigh(ranges.rMax)] as [number, number],
    };
  }, [ranges]);

  const layout = useMemo<PlotLayout>(() => {
    const w = Math.max(280, plotWidth);
    const h = w < 560 ? 330 : Math.round(Math.min(420, Math.max(340, w * 0.425)));
    const pad: Pad = w < 560 ? { l: 42, r: 10, t: 14, b: 26 } : { l: 52, r: 16, t: 18, b: 30 };
    const plotW = Math.max(40, w - pad.l - pad.r);
    const plotH = h - pad.t - pad.b;
    const xAt = logMap(domains.x, pad.l, pad.l + plotW);
    const yDomain = mode === 'monthly' ? domains.monthly : domains.rate;
    const yAt = logMap(yDomain, pad.t + plotH, pad.t);
    const pointsByCell = new Map<string, PlotPoint>();
    const dotPaths: Record<Provider, string> = { AWS: '', Azure: '', GCP: '' };
    for (const entry of filtered) {
      const cx = xAt(entry.vcpu);
      const cy = yAt(mode === 'monthly' ? monthlyUsd(entry) : rateUsd(entry));
      dotPaths[entry.provider] += `M${cx.toFixed(1)} ${cy.toFixed(1)}h0.01`;
      // Prices within a pixel of each other are the same point, not one arbitrary row.
      const cell = `${Math.round(cx)}:${Math.round(cy)}`;
      const point = pointsByCell.get(cell);
      if (point) point.entries.push(entry);
      else pointsByCell.set(cell, { key: cell, cx, cy, entries: [entry] });
    }
    const points = [...pointsByCell.values()];
    for (const point of points) point.entries.sort(byRate);
    const allX = X_TICKS.filter((tick) => tick < domains.x[1]);
    const allY = (mode === 'monthly' ? MONTHLY_TICKS : RATE_TICKS).filter(
      (tick) => tick >= yDomain[0] && tick <= yDomain[1],
    );
    return {
      w,
      h,
      pad,
      plotW,
      plotH,
      points,
      dotPaths,
      xTicks: w < 560 ? allX.filter((_, i) => i % 2 === 0) : allX,
      yTicks: allY,
      xAt,
      yAt,
    };
  }, [plotWidth, domains, mode, filtered]);

  const hoverPoint = hoverPointKey
    ? (layout.points.find((point) => point.key === hoverPointKey) ?? null)
    : null;
  const hoverEntry = hoverPoint
    ? (hoverPoint.entries[Math.min(pointIndex, hoverPoint.entries.length - 1)] ?? null)
    : null;
  const focusEntry = focusKey
    ? (filtered.find((entry) => keyOf(entry) === focusKey) ?? null)
    : null;
  const panelEntry = hoverEntry ?? focusEntry ?? pinnedEntry ?? summary.cheapest;
  const panelInFilter = panelEntry !== null && filtered.includes(panelEntry);

  const ringPoint =
    hoverPoint ??
    (focusEntry ? (layout.points.find((point) => point.entries.includes(focusEntry)) ?? null) : null) ??
    (pinnedEntry
      ? (layout.points.find((point) => point.entries.includes(pinnedEntry)) ?? null)
      : null);
  const showCrosshair = Boolean(hoverPoint ?? focusEntry);

  const displayedPinned =
    pinnedKey !== null && panelEntry !== null && keyOf(panelEntry) === pinnedKey;
  const tag = displayedPinned
    ? 'Pinned price'
    : hoverPoint
      ? 'Hovering a mark'
      : focusEntry
        ? 'Focused row'
        : 'Cheapest per vCPU shown';

  const pickPoint = (
    svg: SVGSVGElement,
    clientX: number,
    clientY: number,
  ): PlotPoint | null => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const px = ((clientX - rect.left) / rect.width) * layout.w;
    const py = ((clientY - rect.top) / rect.height) * layout.h;
    const radius = layout.w < 560 ? 20 : 14;
    let best: PlotPoint | null = null;
    let bestDistance = radius * radius;
    for (const point of layout.points) {
      const dx = point.cx - px;
      const dy = point.cy - py;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = point;
      }
    }
    return best;
  };

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const point = pickPoint(event.currentTarget, event.clientX, event.clientY);
    // Blank plot space and the same bucket keep the index, so "Next price" survives a re-entry.
    if (!point || point.key === hoverPointKey) return;
    setHoverPointKey(point.key);
    setPointIndex(0);
  };

  const handleClick = (event: ReactPointerEvent<SVGSVGElement>) => {
    // Resolve from the click's own coordinates: a click pins the row under the pointer.
    const point = pickPoint(event.currentTarget, event.clientX, event.clientY);
    if (!point) return;
    const sameBucket = point.key === hoverPointKey;
    const index = sameBucket ? Math.min(pointIndex, point.entries.length - 1) : 0;
    const entry = point.entries[index];
    if (!entry) return;
    if (!sameBucket) {
      setHoverPointKey(point.key);
      setPointIndex(0);
    }
    const key = keyOf(entry);
    setPinnedKey((current) => (current === key ? null : key));
  };

  const cyclePrice = () => {
    if (!hoverPoint || hoverPoint.entries.length < 2) return;
    setPointIndex((current) => (current + 1) % hoverPoint.entries.length);
  };

  const togglePin = (entry: IndexEntry) => {
    const key = keyOf(entry);
    setPinnedKey((current) => (current === key ? null : key));
  };

  const showRow = (entry: IndexEntry) => {
    const position = ranked.findIndex((row) => keyOf(row) === keyOf(entry));
    if (position < 0) return;
    setListOpen(true);
    setPage(Math.floor(position / PAGE_SIZE));
    setJumpKey(keyOf(entry));
  };

  const formatTick = (tick: number) => {
    if (mode === 'monthly') return tick >= 1000 ? `${tick / 1000}k` : String(tick);
    return tick < 1 ? tick.toPrecision(1) : String(tick);
  };

  const formatBound = (bound: number) => {
    if (mode === 'monthly') return bound >= 1000 ? `$${bound / 1000}k` : `$${bound}`;
    return `$${bound < 0.01 ? bound.toFixed(3) : bound}`;
  };

  const dataSpan =
    mode === 'monthly'
      ? `${formatMonthly(ranges.mMin * 1e9)}–${formatMonthly(ranges.mMax * 1e9)}`
      : `${formatHourly(ranges.rMin * 1e9)}–${formatHourly(ranges.rMax * 1e9)}`;
  const axisSpan = `${formatBound(mode === 'monthly' ? domains.monthly[0] : domains.rate[0])}–${formatBound(
    mode === 'monthly' ? domains.monthly[1] : domains.rate[1],
  )}`;

  // Only AWS is measured: DynamoDB publishes a per-region endpoint. Azure and GCP front their
  // public endpoints at the nearest edge, so a handshake there measures the edge, not the region.
  const regional = latency.endpoints;
  const measuredAt = new Date(latency.measuredAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="ix-view">
      <header className="masthead tool-masthead">
        <h1>Cloud server price index.</h1>
        <p className="lede">
          Search {index.entries.length.toLocaleString('en-US')} published prices for Linux servers.
          Compare the whole server’s price or the price per virtual CPU core (vCPU).
        </p>
        <details className="explain index-context">
          <summary>What this index covers</summary>
          <p>{index.coverage} Prices are for the server only, before storage and network charges.</p>
        </details>
      </header>

      <section className="ix-stage" aria-labelledby="ix-stage-title">
        <div className="ix-head">
          <div className="ix-head-copy">
            <h2 id="ix-stage-title">Price field</h2>
            <p className="ix-lede">
              Hover to read a price, click to pin it. Marks close together are grouped for
              inspection; the list below reaches every row.
            </p>
          </div>
          <div className="ix-head-tools">
            <label className="search">
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                value={query}
                placeholder="Search instance or region"
                aria-label="Search the index"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>

            <div className="chips" role="group" aria-label="Price axis">
              <button
                type="button"
                className="chip"
                aria-pressed={mode === 'monthly'}
                onClick={() => setMode('monthly')}
              >
                Monthly · {HOURS} h
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={mode === 'rate'}
                onClick={() => setMode('rate')}
              >
                $ / vCPU-hr
              </button>
            </div>
          </div>
        </div>

        <div className="ix-controls">
          <div className="chips" role="group" aria-label="Provider">
            {PROVIDERS.map((p) => (
              <button
                key={p}
                type="button"
                className="chip"
                aria-pressed={provider === p}
                onClick={() => setProvider(p)}
              >
                {p === 'all' ? 'All' : p}
                <span>{p === 'all' ? index.entries.length : (counts.get(p) ?? 0)}</span>
              </button>
            ))}
          </div>

          <div className="chips" role="group" aria-label="Minimum vCPU">
            {VCPU_STEPS.map((step) => (
              <button
                key={step}
                type="button"
                className="chip"
                aria-pressed={minVcpu === step}
                onClick={() => setMinVcpu(step)}
              >
                {step === 0 ? 'Any size' : `${step}+ vCPU`}
              </button>
            ))}
          </div>
        </div>

        <div className="ix-meta">
          <p className="ix-count" aria-live="polite">
            <strong>{summary.count.toLocaleString('en-US')}</strong> of{' '}
            {index.entries.length.toLocaleString('en-US')} prices shown
          </p>
          <ul className="ix-legend" aria-label="Provider colour">
            {PROVIDER_LIST.map((p) => (
              <li key={p} data-on={provider === 'all' || provider === p}>
                <i className={`ix-sw ${providerClass(p)}`} aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div
          className="ix-body"
          onPointerLeave={() => {
            setHoverPointKey(null);
            setPointIndex(0);
          }}
        >
          <div className="ix-plotwrap" ref={plotWrap}>
            <svg
              className="ix-plot"
              viewBox={`0 0 ${layout.w} ${layout.h}`}
              width={layout.w}
              height={layout.h}
              aria-hidden="true"
              focusable="false"
              data-over={hoverPoint ? 'mark' : undefined}
              onPointerMove={handleMove}
              onClick={handleClick}
            >
              <rect
                className="ix-field"
                x={layout.pad.l}
                y={layout.pad.t}
                width={layout.plotW}
                height={layout.plotH}
              />
              {layout.xTicks.map((tick) => (
                <line
                  key={`x-${tick}`}
                  className="ix-grid"
                  x1={layout.xAt(tick)}
                  x2={layout.xAt(tick)}
                  y1={layout.pad.t}
                  y2={layout.pad.t + layout.plotH}
                />
              ))}
              {layout.yTicks.map((tick) => (
                <line
                  key={`y-${tick}`}
                  className="ix-grid"
                  x1={layout.pad.l}
                  x2={layout.pad.l + layout.plotW}
                  y1={layout.yAt(tick)}
                  y2={layout.yAt(tick)}
                />
              ))}
              {layout.xTicks.map((tick) => (
                <text
                  key={`xl-${tick}`}
                  className="ix-tick"
                  x={layout.xAt(tick)}
                  y={layout.pad.t + layout.plotH + 16}
                  textAnchor={layout.xAt(tick) < layout.pad.l + 10 ? 'start' : 'middle'}
                >
                  {tick}
                </text>
              ))}
              {layout.yTicks.map((tick) => (
                <text
                  key={`yl-${tick}`}
                  className="ix-tick"
                  x={layout.pad.l - 8}
                  y={layout.yAt(tick)}
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {formatTick(tick)}
                </text>
              ))}
              {PROVIDER_LIST.map((p) => (
                <path
                  key={`soft-${p}`}
                  className={`ix-dots ${providerClass(p)}`}
                  d={layout.dotPaths[p]}
                />
              ))}
              {PROVIDER_LIST.map((p) => (
                <path
                  key={`core-${p}`}
                  className={`ix-cores ${providerClass(p)}`}
                  d={layout.dotPaths[p]}
                />
              ))}
              {ringPoint && (
                <g>
                  {showCrosshair && (
                    <>
                      <line
                        className="ix-cross"
                        x1={layout.pad.l}
                        x2={ringPoint.cx}
                        y1={ringPoint.cy}
                        y2={ringPoint.cy}
                      />
                      <line
                        className="ix-cross"
                        x1={ringPoint.cx}
                        x2={ringPoint.cx}
                        y1={ringPoint.cy}
                        y2={layout.pad.t + layout.plotH}
                      />
                    </>
                  )}
                  <circle className="ix-ring" cx={ringPoint.cx} cy={ringPoint.cy} r={6} />
                  <circle
                    className={`ix-ring-core ${providerClass(panelEntry?.provider ?? 'AWS')}`}
                    cx={ringPoint.cx}
                    cy={ringPoint.cy}
                    r={2.4}
                  />
                </g>
              )}
            </svg>
            <p className="ix-axis-note">
              <b>both</b> axes log · <b>x</b> vCPU: data {ranges.vMin}–{ranges.vMax}, axis 1–
              {domains.x[1].toLocaleString('en-US')} · <b>y</b>{' '}
              {mode === 'monthly' ? 'US$ per month at 730 h' : 'US$ per vCPU-hour'}: data {dataSpan},
              axis {axisSpan} · colour = provider. One logical mark per published price; marks
              within about a pixel are grouped for inspection. Hover picks the nearest within 14 px
              (20 px on narrow screens).
            </p>
            {summary.count === 0 && (
              <p className="empty-wire">No instance matches those filters.</p>
            )}
          </div>

          <aside className="ix-readout" aria-label="Selected price">
            <div className="ix-readout-head">
              <span className="ix-tag">{tag}</span>
              {pinnedEntry && (
                <button type="button" className="ix-clear" onClick={() => setPinnedKey(null)}>
                  Clear pin
                </button>
              )}
            </div>

            {panelEntry ? (
              <>
                {hoverPoint && hoverPoint.entries.length > 1 && (
                  <div className="ix-bucket">
                    <p>
                      <strong>{hoverPoint.entries.length}</strong> prices near this point
                      <span>
                        {' '}
                        · showing {Math.min(pointIndex, hoverPoint.entries.length - 1) + 1} of{' '}
                        {hoverPoint.entries.length}
                      </span>
                    </p>
                    <button type="button" className="ix-next" onClick={cyclePrice}>
                      Next price →
                    </button>
                  </div>
                )}
                <p className="ix-instance mono">{panelEntry.instance}</p>
                <p className="ix-where">
                  <i className={`ix-dotkey ${providerClass(panelEntry.provider)}`} aria-hidden="true" />
                  {panelEntry.provider} · {panelEntry.region}
                </p>
                <p className="ix-big">
                  {mode === 'monthly'
                    ? formatMonthly(monthlyNano(panelEntry))
                    : formatHourly(perVcpu(panelEntry))}
                  <span>{mode === 'monthly' ? `for ${HOURS} hours` : 'per vCPU-hour'}</span>
                </p>
                <dl className="ix-facts">
                  <div>
                    <dt>vCPU</dt>
                    <dd>{panelEntry.vcpu}</dd>
                  </div>
                  <div>
                    <dt>RAM</dt>
                    <dd>{panelEntry.memoryGb} GB</dd>
                  </div>
                  <div>
                    <dt>Per hour</dt>
                    <dd>{formatHourly(panelEntry.hourlyNanoUsd)}</dd>
                  </div>
                  <div>
                    <dt>$/vCPU-hr</dt>
                    <dd>{formatHourly(perVcpu(panelEntry))}</dd>
                  </div>
                  <div>
                    <dt>{HOURS} hours</dt>
                    <dd>{formatMonthly(monthlyNano(panelEntry))}</dd>
                  </div>
                </dl>
                <div className="ix-actions">
                  {!displayedPinned && (
                    <button
                      type="button"
                      className="ix-pin-action"
                      onClick={() => setPinnedKey(keyOf(panelEntry))}
                    >
                      Pin this price
                    </button>
                  )}
                  {panelInFilter ? (
                    <button
                      type="button"
                      className="ix-rowlink-action"
                      onClick={() => showRow(panelEntry)}
                    >
                      Show its row in the list ↓
                    </button>
                  ) : (
                    <p className="ix-readout-note">This price is outside the current filters.</p>
                  )}
                  <a className="ix-source" href={panelEntry.source} target="_blank" rel="noreferrer">
                    Provider price page ↗
                  </a>
                </div>
              </>
            ) : (
              <p className="ix-readout-note">No price matches those filters.</p>
            )}
          </aside>
        </div>

        <div className="ix-stats">
          <div>
            <span>Matching prices</span>
            <strong>{summary.count.toLocaleString('en-US')}</strong>
          </div>
          <div>
            <span>Median per core per hour</span>
            <strong>{summary.count ? formatHourly(summary.medianPerVcpuNanoUsd) : '—'}</strong>
          </div>
          <div>
            <span>Median for {HOURS} hours</span>
            <strong>{summary.count ? formatMonthly(summary.medianMonthlyNanoUsd) : '—'}</strong>
          </div>
          <div>
            <span>Cheapest per vCPU</span>
            <strong>{summary.cheapest ? summary.cheapest.instance : '—'}</strong>
            {summary.cheapest && (
              <em className="ix-stat-sub">{formatHourly(perVcpu(summary.cheapest))}/vCPU-hr</em>
            )}
          </div>
        </div>
      </section>

      <section className="ix-shortlist" aria-labelledby="ix-shortlist-title">
        <div className="ix-shortlist-head">
          <h2 id="ix-shortlist-title">Top {TOP_SHOWN} cheapest shown</h2>
          <p>Ranked by price per vCPU-hour. Activate a row to pin it in the panel above.</p>
        </div>
        {top.length > 0 ? (
          <ol className="ix-toplist">
            {top.map((entry, position) => (
              <li key={keyOf(entry)}>
                <button
                  type="button"
                  className="ix-top-btn"
                  aria-pressed={pinnedKey === keyOf(entry)}
                  onClick={() => togglePin(entry)}
                  onFocus={() => setFocusKey(keyOf(entry))}
                  onBlur={() => setFocusKey(null)}
                >
                  <span className="ix-rank mono">{String(position + 1).padStart(2, '0')}</span>
                  <span className="ix-top-name mono">{entry.instance}</span>
                  <span className="ix-top-price mono">
                    {formatHourly(perVcpu(entry))}
                    <small>/vCPU-hr</small>
                  </span>
                  <span className="ix-top-meta">
                    {entry.provider} · {entry.region} · {entry.vcpu} vCPU · {entry.memoryGb} GB
                  </span>
                  <span className="ix-top-month mono">{formatMonthly(monthlyNano(entry))}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty-wire">No instance matches those filters.</p>
        )}
      </section>

      <details
        className="ix-list"
        open={listOpen}
        onToggle={(event) => setListOpen(event.currentTarget.open)}
      >
        <summary>
          <span className="ix-list-label">Show all matching rows</span>
          <span className="ix-list-meta mono">
            {filtered.length.toLocaleString('en-US')} rows
          </span>
        </summary>
        <div className="ix-list-body">
          {filtered.length === 0 ? (
            <p className="empty-wire">No instance matches those filters.</p>
          ) : (
            <>
              <div className="ix-pager">
                <p className="ix-page-note" aria-live="polite">
                  Showing {(pageStart + 1).toLocaleString('en-US')}–
                  {(pageStart + rows.length).toLocaleString('en-US')} of{' '}
                  {filtered.length.toLocaleString('en-US')} matched prices, cheapest per vCPU
                  first.
                </p>
                <div className="ix-page-controls">
                  <button
                    type="button"
                    className="ix-page-btn"
                    onClick={() => setPage(Math.max(0, currentPage - 1))}
                    disabled={currentPage === 0}
                  >
                    ← Previous
                  </button>
                  <span className="mono">
                    Page {currentPage + 1} of {pageCount}
                  </span>
                  <button
                    type="button"
                    className="ix-page-btn"
                    onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
                    disabled={currentPage >= pageCount - 1}
                  >
                    Next →
                  </button>
                </div>
              </div>
              <div className="table-wrap">
                <table className="wire-table index-table ix-table">
                  <thead>
                    <tr>
                      <th>Instance</th>
                      <th>Provider</th>
                      <th className="num">vCPU</th>
                      <th className="num">RAM</th>
                      <th className="num">Per hour</th>
                      <th className="num">$/vCPU-hr</th>
                      <th className="num">730 h</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const key = keyOf(row);
                      const isPinned = key === pinnedKey;
                      return (
                        <tr
                          key={key}
                          ref={(node) => {
                            if (node) rowRefs.current.set(key, node);
                            else rowRefs.current.delete(key);
                          }}
                          tabIndex={-1}
                          className={isPinned ? 'is-pinned' : undefined}
                        >
                          <td>
                            <button
                              type="button"
                              className="ix-rowlink mono instance-name"
                              aria-pressed={isPinned}
                              onClick={() => togglePin(row)}
                              onFocus={() => setFocusKey(key)}
                              onBlur={() => setFocusKey(null)}
                            >
                              {row.instance}
                            </button>
                            <span className="reach">{row.region}</span>
                          </td>
                          <td>{row.provider}</td>
                          <td className="num">{row.vcpu}</td>
                          <td className="num">{row.memoryGb} GB</td>
                          <td className="num mono">{formatHourly(row.hourlyNanoUsd)}</td>
                          <td className="num mono">{formatHourly(perVcpu(row))}</td>
                          <td className="num">{formatMonthly(monthlyNano(row))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </details>

      <section className="measured" aria-labelledby="measured-title">
        <div className="measured-head">
          <div>
            <h2 id="measured-title">How long a connection took to start</h2>
            <p className="wire-lede">
              TLS handshake to a regional endpoint in each AWS region — DNS, TCP and TLS over 443,{' '}
              {latency.samplesPerEndpoint} samples each. Measured {measuredAt} from {latency.vantage}.
              This is not region round-trip time.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="wire-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Region</th>
                <th className="num">Median</th>
                <th className="num">p95</th>
                <th className="num">Range</th>
                <th className="num">Samples</th>
              </tr>
            </thead>
            <tbody>
              {regional
                .slice()
                .sort((a, b) => a.medianMs - b.medianMs)
                .map((endpoint) => (
                  <tr key={endpoint.host}>
                    <td>{endpoint.provider}</td>
                    <td className="mono">{endpoint.region}</td>
                    <td className="num mono">{endpoint.medianMs.toFixed(1)} ms</td>
                    <td className="num mono">{endpoint.p95Ms.toFixed(1)} ms</td>
                    <td className="num mono">
                      {endpoint.minMs.toFixed(1)}–{endpoint.maxMs.toFixed(1)} ms
                    </td>
                    <td className="num">{endpoint.samples}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          Only AWS is measured: DynamoDB publishes a per-region endpoint. Azure and GCP front their
          public endpoints at the nearest edge, so a handshake there measures the edge, not the
          region. Comparing those numbers with a regional endpoint would be dishonest. A fair
          multi-cloud test needs a probe VM in each region; that is the next step.
        </p>
      </section>
    </div>
  );
}
