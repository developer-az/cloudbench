import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import indexRaw from '../data/index.json';
import { perVcpu } from '../lib/index-stats';
import { formatHourly, formatMonthly } from '../lib/money';
import type { IndexEntry, IndexSnapshot, Provider } from '../types';
import './cost-act.css';

const index = indexRaw as IndexSnapshot;
const HOURS = 730;
const PROVIDERS: Provider[] = ['AWS', 'Azure', 'GCP'];
const X_TICKS = [1, 2, 4, 8, 16, 32, 48, 64, 96, 128, 192, 256];
const MONTHLY_TICKS = [10, 100, 1_000, 10_000, 100_000];
const RATE_TICKS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];

const keyOf = (entry: IndexEntry) => `${entry.provider}:${entry.region}:${entry.instance}`;
const monthlyNano = (entry: IndexEntry) => entry.hourlyNanoUsd * HOURS;
const monthlyUsd = (entry: IndexEntry) => monthlyNano(entry) / 1e9;
const rateUsd = (entry: IndexEntry) => perVcpu(entry) / 1e9;

/** The round 1-2-5 price at or below the data, so a log axis starts on a readable figure. */
function niceLow(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(value));
  return [10, 5, 2, 1].map((step) => step * base).find((step) => step <= value) ?? base / 10;
}

/** The round 1-2-5 price at or above the data. */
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

const builtOn = new Date(index.builtAt).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const tickLabel = (tick: number) =>
  tick >= 1 ? `$${tick.toLocaleString('en-US')}` : `$${tick.toString()}`;

interface Mark {
  key: string;
  cx: number;
  cy: number;
  entries: IndexEntry[];
}

/** Every listed server price, by size and by bill. */
export function MarketAct() {
  const [mode, setMode] = useState<'monthly' | 'rate'>('monthly');
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [pinKey, setPinKey] = useState<string | null>(null);
  const [keyMode, setKeyMode] = useState(false);
  const [size, setSize] = useState({ w: 900, h: 500 });
  const fieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = fieldRef.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const entries = index.entries;
  const byKey = useMemo(() => new Map(entries.map((entry) => [keyOf(entry), entry])), [entries]);

  // Keyboard order: the same left-to-right the eye reads the field, then by bill.
  const ordered = useMemo(
    () =>
      [...entries].sort(
        (a, b) => a.vcpu - b.vcpu || monthlyUsd(a) - monthlyUsd(b) || keyOf(a).localeCompare(keyOf(b)),
      ),
    [entries],
  );

  const cheapestRate = useMemo(
    () =>
      entries.reduce((best, entry) => (perVcpu(entry) < perVcpu(best) ? entry : best), entries[0]!),
    [entries],
  );

  const ranges = useMemo(() => {
    let vMax = 2;
    let mMin = Infinity;
    let mMax = 0;
    let rMin = Infinity;
    let rMax = 0;
    for (const entry of entries) {
      vMax = Math.max(vMax, entry.vcpu);
      const monthly = monthlyUsd(entry);
      mMin = Math.min(mMin, monthly);
      mMax = Math.max(mMax, monthly);
      const rate = rateUsd(entry);
      rMin = Math.min(rMin, rate);
      rMax = Math.max(rMax, rate);
    }
    return { vMax, mMin, mMax, rMin, rMax };
  }, [entries]);

  const domains = useMemo(() => {
    const xHigh = 2 ** Math.ceil(Math.log2(Math.max(ranges.vMax, 2)));
    return {
      x: [1, xHigh] as [number, number],
      monthly: [niceLow(ranges.mMin), niceHigh(ranges.mMax)] as [number, number],
      rate: [niceLow(ranges.rMin), niceHigh(ranges.rMax)] as [number, number],
    };
  }, [ranges]);

  const layout = useMemo(() => {
    const w = Math.max(280, size.w);
    const h = Math.max(240, size.h);
    // The narrow and desktop fields both reserve a top band for the readout, so it never covers a mark.
    const pad = w < 560 ? { l: 46, r: 12, t: 150, b: 28 } : { l: 60, r: 18, t: 146, b: 32 };
    const plotW = Math.max(40, w - pad.l - pad.r);
    const plotH = Math.max(40, h - pad.t - pad.b);
    const xAt = logMap(domains.x, pad.l, pad.l + plotW);
    const yDomain = mode === 'monthly' ? domains.monthly : domains.rate;
    const yAt = logMap(yDomain, pad.t + plotH, pad.t);

    const buckets = new Map<string, Mark>();
    const markByKey = new Map<string, Mark>();
    for (const entry of entries) {
      const cx = xAt(entry.vcpu);
      const cy = yAt(mode === 'monthly' ? monthlyUsd(entry) : rateUsd(entry));
      // Prices within a pixel of each other are one mark, not one arbitrary row.
      const cell = `${Math.round(cx)}:${Math.round(cy)}`;
      const mark = buckets.get(cell);
      if (mark) mark.entries.push(entry);
      else buckets.set(cell, { key: cell, cx, cy, entries: [entry] });
    }
    const marks = [...buckets.values()];
    for (const mark of marks) {
      mark.entries.sort((a, b) => perVcpu(a) - perVcpu(b));
      for (const entry of mark.entries) markByKey.set(keyOf(entry), mark);
    }

    const xTicks = X_TICKS.filter((tick) => tick < domains.x[1]);
    const yTicks = (mode === 'monthly' ? MONTHLY_TICKS : RATE_TICKS).filter(
      (tick) => tick >= yDomain[0] && tick <= yDomain[1],
    );
    return {
      w,
      h,
      pad,
      marks,
      markByKey,
      xAt,
      yAt,
      xTicks: w < 560 ? xTicks.filter((tick) => [1, 4, 16, 64].includes(tick)) : xTicks,
      yTicks: w < 560 ? yTicks.filter((_, i) => i % 2 === 0 || i === yTicks.length - 1) : yTicks,
    };
  }, [size, mode, domains, entries]);

  const compact = layout.w < 560;

  const panelEntry =
    (focusKey ? byKey.get(focusKey) : null) ??
    (pinKey ? byKey.get(pinKey) : null) ??
    cheapestRate;
  const panelKey = keyOf(panelEntry);
  const isPinned = panelKey === pinKey;
  const panelPoint = {
    cx: layout.xAt(panelEntry.vcpu),
    cy: layout.yAt(mode === 'monthly' ? monthlyUsd(panelEntry) : rateUsd(panelEntry)),
  };
  // A mark can hold several prices; the readout says which one of them is showing.
  const panelMark = layout.markByKey.get(panelKey) ?? null;
  const panelGroup = panelMark ? panelMark.entries.length : 1;
  const panelGroupIndex = panelMark
    ? Math.max(
        0,
        panelMark.entries.findIndex((entry) => keyOf(entry) === panelKey),
      )
    : 0;

  const readoutBox = compact
    ? { left: 10, top: 10, width: 210 }
    : { left: 18, top: 16, width: 292, height: 158 };

  const marksPath = useMemo(() => {
    // Single-price marks keep their provider colour; a mark holding several prices is neutral.
    const paths: Record<string, string> = { aws: '', azure: '', gcp: '', shared: '' };
    for (const mark of layout.marks) {
      const group = mark.entries.length > 1 ? 'shared' : mark.entries[0]!.provider.toLowerCase();
      paths[group] += `M${mark.cx.toFixed(1)} ${mark.cy.toFixed(1)}h0.01`;
    }
    return paths;
  }, [layout]);

  const pickNearest = (x: number, y: number) => {
    const radius = 18;
    let best: Mark | null = null;
    let bestDistance = radius * radius;
    for (const mark of layout.marks) {
      const dx = mark.cx - x;
      const dy = mark.cy - y;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = mark;
      }
    }
    return best;
  };

  // Activation pins the record under inspection; activating the same mark again walks its prices.
  // Pointer and keyboard both come through here, so the two paths cannot drift apart.
  const pinMark = (mark: Mark, inspectedKey: string) => {
    // Only a repeat activation of the already-pinned record advances; inspecting another record pins it.
    const current = Math.max(
      0,
      mark.entries.findIndex((entry) => keyOf(entry) === inspectedKey),
    );
    const index = inspectedKey === pinKey ? (current + 1) % mark.entries.length : current;
    const entry = mark.entries[index]!;
    setFocusKey(keyOf(entry));
    setPinKey(keyOf(entry));
    setKeyMode(false);
  };

  const onFieldMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    setKeyMode(false);
    const rect = event.currentTarget.getBoundingClientRect();
    const mark = pickNearest(event.clientX - rect.left, event.clientY - rect.top);
    if (!mark) {
      setFocusKey(null);
      return;
    }
    // Hovering the mark that is already pinned keeps its cycled price on screen.
    const pinnedHere = pinKey !== null && mark.entries.some((entry) => keyOf(entry) === pinKey);
    setFocusKey(pinnedHere ? pinKey : keyOf(mark.entries[0]!));
  };

  // A click commits at the point that was pressed; a press dragged off the field never reaches here.
  const onFieldClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.detail === 0) return; // a keyboard-generated click, not a pointer press
    if (event.button !== 0) return; // primary button only
    const rect = event.currentTarget.getBoundingClientRect();
    const mark = pickNearest(event.clientX - rect.left, event.clientY - rect.top);
    if (!mark) return;
    // Same rule as hover: a pinned mark presents its pinned record, otherwise its first.
    const pinnedHere = pinKey !== null && mark.entries.some((entry) => keyOf(entry) === pinKey);
    pinMark(mark, pinnedHere ? pinKey : keyOf(mark.entries[0]!));
  };

  const onFieldKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (step !== 0) {
      event.preventDefault();
      setKeyMode(true);
      const current = focusKey ?? panelKey;
      const indexNow = ordered.findIndex((entry) => keyOf(entry) === current);
      const start = indexNow === -1 ? 0 : indexNow;
      const next = Math.min(ordered.length - 1, Math.max(0, start + step));
      setFocusKey(keyOf(ordered[next]!));
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      setKeyMode(true);
      setFocusKey(keyOf(ordered[event.key === 'Home' ? 0 : ordered.length - 1]!));
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const key = focusKey ?? panelKey;
      const mark = layout.markByKey.get(key);
      if (mark) pinMark(mark, key);
      else setPinKey(key);
      return;
    }
    if (event.key === 'Escape') setPinKey(null);
  };

  const counts = useMemo(() => {
    const map: Record<Provider, number> = { AWS: 0, Azure: 0, GCP: 0 };
    for (const entry of entries) map[entry.provider] += 1;
    return map;
  }, [entries]);

  const leader = (() => {
    if (compact) return null;
    const right = 18 + 292;
    const bottom = 16 + 158;
    // A leader is a pointer, not a route: it only appears when the mark is near the readout.
    if (panelPoint.cx > right && panelPoint.cx - right <= 190 && Math.abs(panelPoint.cy - 95) <= 135) {
      return { x1: right, y1: 16 + 158 / 2, x2: panelPoint.cx, y2: panelPoint.cy };
    }
    if (panelPoint.cy > bottom && panelPoint.cy - bottom <= 135 && Math.abs(panelPoint.cx - 164) <= 190) {
      return { x1: 18 + 292 / 2, y1: bottom, x2: panelPoint.cx, y2: panelPoint.cy };
    }
    return null;
  })();

  return (
    <section id="exhibit-market" className="cost" aria-labelledby="page-title">
      <div className="cost-inner page-inner">
        <div className="cost-market">
          <div className="cost-market-head">
            <p className="cost-market-lede">
              On-demand Linux servers. Both axes are logarithmic, so each step multiplies the size or price.
            </p>
            <div className="cost-mode choice-strip" role="group" aria-label="Price basis">
              <button
                type="button"
                aria-pressed={mode === 'monthly'}
                className={mode === 'monthly' ? 'is-on' : ''}
                onClick={() => setMode('monthly')}
              >
                Monthly
              </button>
              <button
                type="button"
                aria-pressed={mode === 'rate'}
                className={mode === 'rate' ? 'is-on' : ''}
                onClick={() => setMode('rate')}
              >
                $ per <span className="unit-case">vCPU</span>-hr
              </button>
            </div>
          </div>

          <div
            ref={fieldRef}
            className="cost-field"
            tabIndex={0}
            role="group"
            aria-label={`Price field, ${entries.length.toLocaleString(
              'en-US',
            )} on-demand Linux prices. Some marks hold more than one price. Use the arrow keys to inspect a price, Enter to pin it, and press the same mark again to cycle its prices.`}
            onPointerMove={onFieldMove}
            onClick={onFieldClick}
            onPointerLeave={() => {
              setFocusKey(null);
              setKeyMode(false);
            }}
            onKeyDown={onFieldKey}
          >
            <svg
              className="cost-field-art"
              width={layout.w}
              height={layout.h}
              viewBox={`0 0 ${layout.w} ${layout.h}`}
              aria-hidden="true"
              focusable="false"
            >
              {layout.xTicks.map((tick) => (
                <line
                  key={`gx-${tick}`}
                  className="cost-grid"
                  x1={layout.xAt(tick)}
                  y1={layout.pad.t}
                  x2={layout.xAt(tick)}
                  y2={layout.h - layout.pad.b}
                />
              ))}
              {layout.yTicks.map((tick) => (
                <line
                  key={`gy-${tick}`}
                  className="cost-grid"
                  x1={layout.pad.l}
                  y1={layout.yAt(tick)}
                  x2={layout.w - layout.pad.r}
                  y2={layout.yAt(tick)}
                />
              ))}
              {(['aws', 'azure', 'gcp', 'shared'] as const).map((group) => (
                <path
                  key={group}
                  className={`cost-mark cost-mark--${group}`}
                  d={marksPath[group]}
                />
              ))}
              {leader && (
                <line
                  className="cost-leader"
                  x1={leader.x1}
                  y1={leader.y1}
                  x2={leader.x2}
                  y2={leader.y2}
                />
              )}
              <circle className="cost-ring" cx={panelPoint.cx} cy={panelPoint.cy} r={7} />
              <circle className="cost-core" cx={panelPoint.cx} cy={panelPoint.cy} r={2.6} />
            </svg>

            <div
              className="cost-readout"
              style={
                readoutBox
                  ? { left: readoutBox.left, top: readoutBox.top, width: readoutBox.width }
                  : undefined
              }
              aria-live="polite"
            >
              <p className="cost-readout-tag">
                {isPinned ? (
                  'Pinned price'
                ) : keyMode ? (
                  'Inspecting a mark'
                ) : focusKey ? (
                  'Hovering a mark'
                ) : (
                  <>
                    Cheapest per <span className="unit-case">vCPU</span>
                  </>
                )}
                {panelGroup > 1 && (
                  <span className="cost-readout-group">
                    {' · '}
                    {panelGroupIndex + 1} of {panelGroup} prices here
                  </span>
                )}
              </p>
              <p className="cost-readout-name">
                {panelEntry.provider} {panelEntry.instance}
              </p>
              <p className="cost-readout-region">{panelEntry.region}</p>
              <p className="cost-readout-figure">
                {mode === 'monthly'
                  ? formatMonthly(monthlyNano(panelEntry))
                  : formatHourly(perVcpu(panelEntry))}
                <i className="unit-case">{mode === 'monthly' ? '/mo' : '/vCPU-hr'}</i>
              </p>
              <p className="cost-readout-meta">
                {panelEntry.vcpu} vCPU ·{' '}
                {mode === 'monthly'
                  ? `${formatHourly(perVcpu(panelEntry))} per vCPU-hr`
                  : `${formatMonthly(monthlyNano(panelEntry))} a month`}
              </p>
            </div>

            {layout.xTicks.map((tick) => (
              <span
                key={`tx-${tick}`}
                className="cost-tick cost-tick--x"
                style={{ left: layout.xAt(tick), top: layout.h - layout.pad.b + 8 }}
                aria-hidden="true"
              >
                {tick}
              </span>
            ))}
            <span
              className="cost-axis-note"
              style={{ right: 0, top: layout.h - layout.pad.b + 8 }}
              aria-hidden="true"
            >
              vCPU
            </span>
            {layout.yTicks.map((tick) => (
              <span
                key={`ty-${tick}`}
                className="cost-tick cost-tick--y"
                style={{ top: layout.yAt(tick), left: layout.pad.l - 10 }}
                aria-hidden="true"
              >
                {tickLabel(tick)}
              </span>
            ))}
          </div>

          <div className="cost-market-foot">
            <div className="cost-foot-text">
              <p className="cost-legend">
                <span className="cost-legend-total">{entries.length.toLocaleString('en-US')} prices</span>
                {PROVIDERS.map((provider) => (
                  <span key={provider} className={`cost-legend-item cost-legend--${provider.toLowerCase()}`}>
                    <i aria-hidden="true" />
                    {provider} {counts[provider].toLocaleString('en-US')}
                  </span>
                ))}
              </p>
              <p className="cost-shared-note">
                A shared mark holds more than one price — click it again to cycle.
              </p>
            </div>
            <p className="cost-caption">
              Built {builtOn}. {index.coverage}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
