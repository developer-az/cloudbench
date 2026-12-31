import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import opticalRaw from '../data/optical.json';
import { BENCH_MAX_KM, BENCH_MIN_KM } from '../lib/bench';
import {
  buildCurveSamples,
  buildCurveSteps,
  rateWords,
  sandboxRoute,
  thinCurveSamples,
} from '../lib/method-curve';
import { formatCents, formatPercent } from '../lib/money';
import { compareWire, DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS } from '../lib/wire';
import type { CurveStep } from '../lib/method-curve';
import type { OpticalVendor } from '../types';
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { WorkshopFlow } from './WorkshopFlow';
import { useAnimatedNumber } from './useAnimatedNumber';
import './model-act.css';

const vendors = opticalRaw as OpticalVendor[];

const TERMS = [1, 3, 5] as const;
type Term = (typeof TERMS)[number];

const MAX_TRANSPONDER_CENTS = 3_600_000;
const MAX_FIBER_CENTS = 500;

// Money steps a person can read off an axis, in dollars.
const Y_STEPS = [
  500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000, 12500, 15000, 20000, 25000,
  30000, 40000, 50000, 60000, 80000, 100000,
];

/**
 * Fits the y domain to the current curve: at least 8% headroom over the peak, 4-5 round ticks,
 * and the peak between 75% and 90% of the plot so a step reads at its real size.
 */
function fitAxis(maxCents: number) {
  const maxDollars = maxCents / 100;
  const target = Math.max(10_000, maxDollars * 1.08);
  let best: { domain: number; step: number; intervals: number; peak: number; score: number } | null =
    null;

  for (const step of Y_STEPS) {
    const intervals = Math.ceil(target / step);
    if (intervals < 3 || intervals > 4) continue;
    const domain = Math.max(10_000, intervals * step);
    const peak = maxDollars / domain;
    if (peak < 0.75 || peak > 0.9) continue;
    const score = Math.abs(peak - 0.85);
    if (
      !best ||
      score < best.score ||
      (score === best.score && intervals > best.intervals)
    ) {
      best = { domain, step, intervals, peak, score };
    }
  }

  if (!best) {
    // Fibre-only or near-zero curves cannot reach the peak band; the 10k floor still wins.
    const domain = Math.max(10_000, Math.ceil(target / 1_000) * 1_000);
    const step = domain / 4;
    best = {
      domain,
      step,
      intervals: 4,
      peak: maxDollars / domain,
      score: Number.POSITIVE_INFINITY,
    };
  }

  return {
    domainCents: best.domain * 100,
    ticks: Array.from({ length: best.intervals + 1 }, (_, index) => index * best!.step * 100),
    peak: best.peak,
  };
}

const usdShort = (cents: number) => {
  const dollars = cents / 100;
  if (dollars >= 1_000) {
    return `$${(dollars / 1_000).toFixed(dollars % 1_000 === 0 ? 0 : 1)}k`;
  }
  return `$${Math.round(dollars)}`;
};

const usdWhole = (cents: number) => `$${(cents / 100).toLocaleString('en-US')}`;
const signedCents = (cents: number) => `${cents > 0 ? '+' : ''}${formatCents(cents)}`;
// buildCurveSteps says "+1 transponders"; the display keeps the singular.
const whatWords = (text: string) =>
  text.replace(/(^|[^0-9])1 transponders\b/g, (_match, prefix: string) => `${prefix}1 transponder`);

export function ModelAct() {
  const [transponderCents, setTransponderCents] = useState(DEFAULT_TRANSPONDER_COST_CENTS);
  const [fiberCents, setFiberCents] = useState(DEFAULT_FIBER_PER_KM_CENTS);
  const [term, setTerm] = useState<Term>(3);
  const [km, setKm] = useState(500);
  const [hoverKm, setHoverKm] = useState<number | null>(null);
  /** What is in the number box while it is being typed; null when the box simply shows the distance. */
  const [typedKm, setTypedKm] = useState<string | null>(null);
  const [size, setSize] = useState({ w: 1180, h: 490 });
  const [zoom, setZoom] = useState(1);
  const domainRef = useRef<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = plotRef.current;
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

  // Moving the distance only moves the probe, so the curve is keyed to the prices and term.
  const samples = useMemo(
    () => buildCurveSamples(vendors, term, transponderCents, fiberCents),
    [term, transponderCents, fiberCents],
  );
  const steps = useMemo(() => buildCurveSteps(samples), [samples]);
  const axis = useMemo(
    () => fitAxis(samples.reduce((peak, sample) => Math.max(peak, sample.cents), 0)),
    [samples],
  );

  // A dial that moves the ceiling re-ranges the axis with a short zoom; the content stays put.
  useLayoutEffect(() => {
    const previous = domainRef.current;
    domainRef.current = axis.domainCents;
    if (
      previous === null ||
      previous === axis.domainCents ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setZoom(1);
      return;
    }
    setZoom(axis.domainCents / previous);
    let first = 0;
    let second = 0;
    first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => setZoom(1));
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [axis.domainCents]);

  const shownKm = hoverKm ?? km;
  const probe = useMemo(
    () => compareWire(vendors, sandboxRoute(shownKm, term, transponderCents, fiberCents))[0] ?? null,
    [shownKm, term, transponderCents, fiberCents],
  );

  // The probe bill moves with every dial; tweening it keeps term and price changes from snapping.
  const animatedShownKm = useAnimatedNumber(shownKm, 220);
  const animatedCents = useAnimatedNumber(probe?.monthlyCents ?? 0, 220);
  const animatedEquipCents = useAnimatedNumber(probe?.monthlyCapexCents ?? 0, 220);
  const animatedFibreCents = useAnimatedNumber(probe?.monthlyFiberCents ?? 0, 220);
  const animatedTransponderCents = useAnimatedNumber(transponderCents, 280);
  const animatedFiberCents = useAnimatedNumber(fiberCents, 280);

  const layout = useMemo(() => {
    const w = Math.max(280, size.w);
    const h = Math.max(180, size.h);
    const compact = w < 560;
    const pad = compact ? { l: 54, r: 14, t: 30, b: 52 } : { l: 80, r: 24, t: 38, b: 54 };
    const plotW = Math.max(40, w - pad.l - pad.r);
    const plotH = Math.max(40, h - pad.t - pad.b);
    const xAt = (value: number) => pad.l + (value / BENCH_MAX_KM) * plotW;
    const yAt = (cents: number) =>
      pad.t + plotH - Math.min(1, Math.max(0, cents / axis.domainCents)) * plotH;

    const minorX: number[] = [];
    for (let value = 0; value <= BENCH_MAX_KM; value += compact ? 1000 : 500) minorX.push(value);
    const minorY: number[] = [];
    const minorDivisions = (axis.ticks.length - 1) * 2;
    for (let index = 0; index <= minorDivisions; index += 1) {
      minorY.push((axis.domainCents / minorDivisions) * index);
    }

    return {
      w,
      h,
      pad,
      compact,
      xAt,
      yAt,
      minorX,
      minorY,
      xTicks: compact ? [0, 2000, 4000, 6000] : [0, 1500, 3000, 4500, 6000],
      yTicks: axis.ticks,
      baseline: pad.t + plotH,
    };
  }, [size, axis]);

  const path = useMemo(
    () =>
      thinCurveSamples(samples)
        .map((sample) => `${layout.xAt(sample.km).toFixed(1)} ${layout.yAt(sample.cents).toFixed(1)}`)
        .join(' L '),
    [samples, layout],
  );

  // A faint wash under the line shows that distance only ever adds cost.
  const areaPath = useMemo(
    () =>
      path
        ? `M${path} L${layout.xAt(BENCH_MAX_KM).toFixed(1)} ${layout.baseline.toFixed(1)} L${layout
            .xAt(BENCH_MIN_KM)
            .toFixed(1)} ${layout.baseline.toFixed(1)} Z`
        : '',
    [path, layout],
  );

  const shownX = layout.xAt(shownKm);
  const shownY = layout.yAt(probe?.monthlyCents ?? 0);
  const previewing = hoverKm !== null;
  const equipShare =
    probe && probe.monthlyCents > 0 ? probe.monthlyCapexCents / probe.monthlyCents : 0;

  // Each label sits to the right of its step, above the curve, and climbs until it clears its neighbours.
  const stepLabels = useMemo(() => {
    const right = layout.w - layout.pad.r;
    const curveY = (x: number) => {
      const km = ((x - layout.pad.l) / (right - layout.pad.l)) * BENCH_MAX_KM;
      const index = Math.min(samples.length - 1, Math.max(0, Math.round(km) - BENCH_MIN_KM));
      return layout.yAt(samples[index]?.cents ?? 0);
    };
    const placed: { step: CurveStep; x: number; dotY: number; left: number; y: number; width: number }[] = [];
    for (const step of [...steps].sort((a, b) => b.km - a.km)) {
      const x = layout.xAt(step.km);
      const width = `${step.km.toLocaleString('en-US')} km`.length * 7.6 + 8;
      const left = Math.min(x, right - width);
      let y = Math.min(curveY(left + width), layout.yAt(step.after)) - 12;
      const blocked = () =>
        placed.some((other) => left < other.left + other.width + 4 && left + width > other.left - 4 && Math.abs(other.y - y) < 21) ||
        (Math.abs(shownY - (y - 5)) < 19 && shownX + 9 > left && shownX - 9 < left + width);
      while (y > 18 && blocked()) y -= 3;
      placed.push({ step, x, dotY: layout.yAt(step.after), left, y, width });
    }
    return placed;
  }, [steps, samples, layout, shownX, shownY]);

  const kmFromClientX = (clientX: number) => {
    const rect = plotRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return km;
    const fraction = (clientX - rect.left - layout.pad.l) / (layout.w - layout.pad.l - layout.pad.r);
    return Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, Math.round(fraction * BENCH_MAX_KM)));
  };

  const onPlotMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    setHoverKm(kmFromClientX(event.clientX));
  };

  // A finger has no hover, so a tap sets the distance in one gesture.
  const onPlotDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return;
    setHoverKm(null);
    setKm(kmFromClientX(event.clientX));
  };

  const onPlotKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const jump = event.shiftKey ? 100 : 10;
    let next: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = km + jump;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = km - jump;
    else if (event.key === 'PageUp') next = km + 500;
    else if (event.key === 'PageDown') next = km - 500;
    else if (event.key === 'Home') next = BENCH_MIN_KM;
    else if (event.key === 'End') next = BENCH_MAX_KM;
    if (next === null) return;
    event.preventDefault();
    setHoverKm(null);
    setKm(Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, next)));
  };

  return (
    <section id="exhibit-model" className="model-act" aria-labelledby="model-title">
      <div className="model-inner">
        <header className="model-head">
          <SectionLabel id="exhibit-model" className="model-chapter" />
          <div className="model-mast">
            <h2 id="model-title" tabIndex={-1}>Every kilometre, priced.</h2>
            <p className="model-deck">
              One curve of line-side equipment and fibre, from 100 to 6,000 km. Move the distance and
              the bill answers.
            </p>
          </div>
        </header>

        <div className="model-dials">
          <div className="model-dial">
            <label className="model-dial-head" htmlFor="model-transponder">
              <span className="model-label">Transponder <small>turns data into light</small></span>
              <span className="model-dial-value">
                {usdWhole(Math.round(animatedTransponderCents))}
                <i>each</i>
              </span>
            </label>
            <input
              id="model-transponder"
              className="model-range"
              type="range"
              min={0}
              max={MAX_TRANSPONDER_CENTS}
              step={50_000}
              value={transponderCents}
              style={{ '--fill': `${(transponderCents / MAX_TRANSPONDER_CENTS) * 100}%` } as CSSProperties}
              onChange={(event) => setTransponderCents(Number(event.target.value))}
            />
          </div>

          <div className="model-dial">
            <label className="model-dial-head" htmlFor="model-fiber">
              <span className="model-label">Fibre</span>
              <span className="model-dial-value">
                ${(animatedFiberCents / 100).toFixed(2)}
                <i className="unit-case">/km-mo</i>
              </span>
            </label>
            <input
              id="model-fiber"
              className="model-range"
              type="range"
              min={0}
              max={MAX_FIBER_CENTS}
              step={50}
              value={fiberCents}
              style={{ '--fill': `${(fiberCents / MAX_FIBER_CENTS) * 100}%` } as CSSProperties}
              onChange={(event) => setFiberCents(Number(event.target.value))}
            />
          </div>

          <div className="model-dial model-dial--term">
            <div className="model-dial-head">
              <span className="model-label" id="model-term-label">
                Term
              </span>
              <span className="model-dial-value">
                {term}
                <i>years</i>
              </span>
            </div>
            <div className="model-term" role="group" aria-labelledby="model-term-label">
              {TERMS.map((years) => (
                <label key={years} className="model-term-opt">
                  <input
                    type="radio"
                    name="model-term"
                    value={years}
                    checked={term === years}
                    onChange={() => setTerm(years)}
                  />
                  <span>{years}y</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        <WorkshopFlow label="What the selected distance requires" steps={[
          ['Distance', `${shownKm.toLocaleString('en-US')} km`],
          ['Signal rebuilds', probe ? probe.regenerators : 'No modeled offer'],
          ['Monthly bill', probe ? formatCents(probe.monthlyCents) : 'Unavailable'],
        ]} />
        <div className="model-sheet">
          <div
            ref={plotRef}
            className="model-plot"
            tabIndex={0}
            role="slider"
            aria-label="Distance along the modelled route"
            aria-valuemin={BENCH_MIN_KM}
            aria-valuemax={BENCH_MAX_KM}
            aria-valuenow={km}
            aria-valuetext={`${km.toLocaleString('en-US')} kilometres, ${
              probe ? formatCents(probe.monthlyCents) : 'no offer'
            } a month`}
            onPointerMove={onPlotMove}
            onPointerLeave={() => setHoverKm(null)}
            onPointerDown={onPlotDown}
            onClick={() => {
              if (hoverKm !== null) {
                setKm(hoverKm);
                setHoverKm(null);
              }
            }}
            onKeyDown={onPlotKey}
          >
            <svg
              className="model-art"
              width={layout.w}
              height={layout.h}
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                {/* A few px of bleed keep the probe ring and line ends whole at the plot edges. */}
                <clipPath id="model-plot-clip">
                  <rect
                    x={layout.pad.l - 10}
                    y={layout.pad.t - 12}
                    width={layout.w - layout.pad.l - layout.pad.r + 20}
                    height={layout.h - layout.pad.t - layout.pad.b + 22}
                  />
                </clipPath>
              </defs>
              <g clipPath="url(#model-plot-clip)">
                <g
                  className="model-zoom"
                  style={{
                    transform: `scaleY(${zoom})`,
                    transformOrigin: `0px ${layout.baseline}px`,
                  }}
                >
              <path className="model-area" d={areaPath} />
              {layout.minorX.map((value) => (
                <line
                  key={`mx-${value}`}
                  className="model-grid"
                  x1={layout.xAt(value)}
                  y1={layout.pad.t}
                  x2={layout.xAt(value)}
                  y2={layout.h - layout.pad.b}
                />
              ))}
              {layout.minorY.map((value) => (
                <line
                  key={`my-${value}`}
                  className="model-grid"
                  x1={layout.pad.l}
                  y1={layout.yAt(value)}
                  x2={layout.w - layout.pad.r}
                  y2={layout.yAt(value)}
                />
              ))}
              {layout.xTicks.map((value) => (
                <line
                  key={`gx-${value}`}
                  className="model-grid-major"
                  x1={layout.xAt(value)}
                  y1={layout.pad.t}
                  x2={layout.xAt(value)}
                  y2={layout.h - layout.pad.b}
                />
              ))}
              {layout.yTicks.map((value) => (
                <line
                  key={`gy-${value}`}
                  className="model-grid-major"
                  x1={layout.pad.l}
                  y1={layout.yAt(value)}
                  x2={layout.w - layout.pad.r}
                  y2={layout.yAt(value)}
                />
              ))}
              <line
                className="model-baseline"
                x1={layout.pad.l}
                y1={layout.h - layout.pad.b}
                x2={layout.w - layout.pad.r}
                y2={layout.h - layout.pad.b}
              />

              <path className="model-line" d={`M${path}`} />

              <line
                className="model-probe-line"
                x1={shownX}
                y1={layout.pad.t}
                x2={shownX}
                y2={layout.h - layout.pad.b}
              />
              {stepLabels.map(({ step, x, dotY, left, y, width }) => (
                <g key={`${step.km}-${step.after}`}>
                  <line className="model-step-riser" x1={x} y1={layout.yAt(step.before)} x2={x} y2={dotY} />
                  <line className="model-step-leader" x1={x} y1={dotY} x2={x} y2={y + 5} />
                  <circle className="model-step-dot" cx={x} cy={dotY} r={2.4} />
                  <rect className="model-step-plate" x={left} y={y - 13} width={width} height={18} />
                  <text className="model-step-text" x={left + 4} y={y}>
                    {step.km.toLocaleString('en-US')}
                    <tspan className="model-step-unit"> km</tspan>
                  </text>
                </g>
              ))}
              <circle className="model-probe-ring" cx={shownX} cy={shownY} r={6.5} />
              <circle className="model-probe-core" cx={shownX} cy={shownY} r={2.4} />
                </g>
              </g>

              {layout.xTicks.map((value) => (
                <text
                  key={`tx-${value}`}
                  className="model-tick"
                  x={layout.xAt(value)}
                  y={layout.baseline + 19}
                  textAnchor={value === 0 ? 'start' : value === BENCH_MAX_KM ? 'end' : 'middle'}
                >
                  {value === BENCH_MAX_KM
                    ? `${value.toLocaleString('en-US')} km`
                    : value.toLocaleString('en-US')}
                </text>
              ))}
              {layout.yTicks.map((value) => (
                <text
                  key={`ty-${value}`}
                  className="model-tick"
                  x={layout.pad.l - 10}
                  y={layout.yAt(value)}
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {usdShort(value)}
                </text>
              ))}
            </svg>

            <span
              className="model-axis-note"
              style={{ left: layout.pad.l - 6, top: layout.pad.t - 26 }}
              aria-hidden="true"
            >
              $ / month
            </span>
            <span
              className="model-axis-note model-axis-note--x"
              style={{ left: layout.pad.l, right: layout.pad.r, bottom: 4 }}
              aria-hidden="true"
            >
              Distance (km)
            </span>
          </div>

          <div className="model-scrub">
            <div className="model-scrub-meta">
              <label className="model-label" htmlFor="model-distance">
                Distance
              </label>
              <span>100–6,000 km · drag, or click or tap the curve, or type a distance</span>
              <span className="model-km-field">
                <input
                  id="model-distance-typed"
                  type="number"
                  inputMode="numeric"
                  aria-label="Type a distance in kilometers"
                  min={BENCH_MIN_KM}
                  max={BENCH_MAX_KM}
                  value={typedKm ?? km}
                  onChange={(event) => {
                    setTypedKm(event.target.value);
                    const next = Math.round(Number(event.target.value));
                    if (next >= BENCH_MIN_KM && next <= BENCH_MAX_KM) {
                      setHoverKm(null);
                      setKm(next);
                    }
                  }}
                  onBlur={() => {
                    if (typedKm) setKm(Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, Math.round(Number(typedKm)))));
                    setTypedKm(null);
                  }}
                  onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                />
                km
              </span>
            </div>
            <input
              id="model-distance"
              className="model-range model-range--distance"
              type="range"
              min={BENCH_MIN_KM}
              max={BENCH_MAX_KM}
              step={1}
              value={km}
              style={{
                '--fill': `${
                  ((km - BENCH_MIN_KM) / (BENCH_MAX_KM - BENCH_MIN_KM)) * 100
                }%`,
              } as CSSProperties}
              onChange={(event) => {
                setHoverKm(null);
                setKm(Number(event.target.value));
              }}
            />
          </div>

          <div className="model-probe">
            <div className="model-probe-km">
              <p className="model-label">
                Probe{previewing ? <span className="model-preview"> · preview</span> : null}
              </p>
              <p className="model-km-figure">
                {Math.round(animatedShownKm).toLocaleString('en-US')}
                <i>km</i>
              </p>
            </div>

            <dl className="model-probe-meta">
              <div>
                <dt>Cheapest</dt>
                <dd>{probe ? probe.vendor.name : '—'}</dd>
              </div>
              <div>
                <dt>Wavelength</dt>
                <dd>{probe ? rateWords(probe.rate.gbps) : '—'}</dd>
              </div>
              <div>
                <dt>Reach</dt>
                <dd>{probe ? `${probe.rate.reachKm.toLocaleString('en-US')} km` : '—'}</dd>
              </div>
              <div>
                <dt>Regenerators <small>(signal rebuilds)</small></dt>
                <dd>{probe ? probe.regenerators : '—'}</dd>
              </div>
              <div>
                <dt>Transponders</dt>
                <dd>{probe ? probe.transponders : '—'}</dd>
              </div>
            </dl>

            <div className="model-probe-total">
              <p className="model-label">Total / month</p>
              <p className="model-total-figure">
                {probe ? formatCents(Math.round(animatedCents)) : '—'}
                <i>/mo</i>
              </p>
            </div>

            <div className="model-balance">
              <div className="model-balance-bar" aria-hidden="true">
                <span className="model-balance-equip" style={{ width: `${equipShare * 100}%` }} />
                <span className="model-balance-fibre" style={{ width: `${(1 - equipShare) * 100}%` }} />
              </div>
              <div className="model-balance-legend">
                <span>
                  Equipment <b>{probe ? formatCents(Math.round(animatedEquipCents)) : '—'}</b> ·{' '}
                  {probe ? formatPercent(equipShare) : '—'}
                </span>
                <span>
                  Fibre <b>{probe ? formatCents(Math.round(animatedFibreCents)) : '—'}</b> ·{' '}
                  {probe ? formatPercent(1 - equipShare) : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="model-steps">
          <div className="model-steps-head">
            <p className="model-label">Steps in the curve</p>
            <p className="model-steps-note">
              {steps.length > 0
                ? 'Largest equipment jump first · click or tap a step to probe it'
                : 'Equipment steps appear when a different wavelength wins'}
            </p>
          </div>

          {steps.length > 0 ? (
            <ol className="model-steps-list">
              {steps.map((step) => (
                <li key={`${step.km}-${step.after}`}>
                  <button
                    type="button"
                    className="model-step"
                    onMouseEnter={() => setHoverKm(step.km)}
                    onMouseLeave={() => setHoverKm(null)}
                    onFocus={() => setHoverKm(step.km)}
                    onBlur={() => setHoverKm(null)}
                    onClick={() => {
                      setHoverKm(null);
                      setKm(step.km);
                    }}
                  >
                    <span className="model-step-km">{step.km.toLocaleString('en-US')} km</span>
                    <span className="model-step-money">
                      {formatCents(step.before)} → {formatCents(step.after)}
                    </span>
                    <span className="model-step-delta">{signedCents(step.delta)}</span>
                    <span className="model-step-what">{whatWords(step.what)}</span>
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="model-steps-empty">No equipment steps at these settings.</p>
          )}
        </div>

        <p className="model-caveat">
          Model, not a quote. Equipment specs and published list prices: compute snapshot 28 Nov
          2026, index and on-ramp 29 Nov 2026, optical vendor profiles 29 Nov 2026.{' '}
          <ExhibitLink hash="#method">Read the full method</ExhibitLink>
        </p>
        <ExhibitLink className="reference-story-link" hash="#cost">Compare the cloud and fiber bills <span aria-hidden="true">→</span></ExhibitLink>
      </div>
    </section>
  );
}
