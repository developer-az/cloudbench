import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import showcaseRaw from '../data/ciena-showcase.json';
import {
  BASIS_WORDS,
  FIELD_ORDER,
  FIELD_POINTS,
  FIELD_STATUS,
  MODELED_VENDORS,
  headToHeadReach,
  kmLabel,
  logScale,
  profileFor,
  rateLabel,
  rateShort,
  recordFor,
  sourceFor,
  sourcesFor,
  stepPath,
  topRateVerdict,
  vendorSourceIds,
} from '../lib/field-act';
import type { FieldPoint, FieldVendorId } from '../lib/field-act';
import type { CienaShowcaseModule } from '../types';
import { ExhibitLink } from './nav';
import { actChapterLabel } from './router';
import { SectionLabel } from './SectionLabel';
import { WorkshopFlow } from './WorkshopFlow';
import './field-act.css';

const showcase = showcaseRaw as CienaShowcaseModule;
const POSITION = showcase.field.position as Record<FieldVendorId, string>;

const X_MIN = 50;
const X_MAX = 25_000;
const Y_MAX = 1_800;
const Y_TICKS = [400, 800, 1200, 1600];
const X_MAJOR = [100, 1_000, 10_000];
const X_MINOR = [200, 500, 2_000, 5_000, 20_000];

// logoRatio is each wordmark's width / height, so every logo gets about the same ink area on the wall.
// nudge offsets overlapping model steps by a couple of pixels so each trace stays visible.
const VENDOR_STYLE: Record<FieldVendorId, { color: string; dash?: string; logoRatio: number; nudge: number }> = {
  ciena: { color: '#1f3a68', logoRatio: 3.15, nudge: 0 },
  nokia: { color: '#4a63c9', logoRatio: 4.25, nudge: -2 },
  infinera: { color: '#7c6cc4', dash: '6 4', logoRatio: 4.78, nudge: 2 },
  cisco: { color: '#2f6f73', logoRatio: 1.89, nudge: 0 },
  huawei: { color: '#a3402e', logoRatio: 6.17, nudge: 0 },
  zte: { color: '#5f7a3a', logoRatio: 2.79, nudge: 0 },
};

const LISTED_COLUMNS: FieldVendorId[] = ['cisco', 'huawei', 'zte'];

const RATE_CAVEAT: Partial<Record<FieldVendorId, string>> = {
  zte: '1.6T is listed on the ZXONE 9700 page; 1.2T is the rate shown live (Turkcell, 2024).',
  huawei: 'Huawei also mentions a 2T roadmap; roadmaps are not plotted.',
  cisco: 'Data sheet: 400G to 1.2T in 100G steps.',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const readDate = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;
  return `${day} ${MONTHS[month - 1]} ${year}`;
};

const logoUrl = (id: FieldVendorId) => `${import.meta.env.BASE_URL}logos/${id}.svg`;

const TABLE_ROWS = FIELD_ORDER.flatMap((id) =>
  FIELD_POINTS.filter((point) => point.vendorId === id).sort(
    (a, b) => b.gbps - a.gbps || (a.km ?? 0) - (b.km ?? 0),
  ),
);

const MARKS = FIELD_POINTS.filter((point) => point.basis !== 'model' && point.km !== null);
const LISTED = FIELD_POINTS.filter((point) => point.basis === 'listed');

export function FieldAct() {
  const [pinned, setPinned] = useState<FieldVendorId>('ciena');
  const [size, setSize] = useState({ w: 760, h: 420 });
  const plotRef = useRef<HTMLDivElement>(null);
  const tileRefs = useRef<Partial<Record<FieldVendorId, HTMLButtonElement | null>>>({});

  const active = pinned;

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

  const pin = (id: FieldVendorId) => setPinned(id);

  const onWallKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = FIELD_ORDER.indexOf(pinned);
    const last = FIELD_ORDER.length - 1;
    let next: number;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else return;
    event.preventDefault();
    const id = FIELD_ORDER[next]!;
    pin(id);
    tileRefs.current[id]?.focus();
  };

  const layout = useMemo(() => {
    const w = Math.max(300, size.w);
    const h = Math.max(260, size.h);
    const compact = w < 560;
    const pad = compact ? { l: 36, r: 66, t: 34, b: 32 } : { l: 50, r: 104, t: 38, b: 36 };
    const plotR = w - pad.r;
    const baseline = h - pad.b;
    const plotH = baseline - pad.t;
    const xAt = logScale(X_MIN, X_MAX, pad.l, plotR);
    const yAt = (gbps: number) => baseline - (gbps / Y_MAX) * plotH;
    const gutterX = plotR + (compact ? 10 : 16);
    const gutterW = w - 4 - gutterX;
    return { w, h, compact, pad, plotR, baseline, xAt, yAt, gutterX, gutterW };
  }, [size]);

  const traces = useMemo(
    () =>
      MODELED_VENDORS.map((vendor) => {
        const id = vendor.id as FieldVendorId;
        const nudge = VENDOR_STYLE[id].nudge;
        return {
          id,
          d: stepPath(vendor.rates, layout.xAt, (gbps) => layout.yAt(gbps) + nudge, X_MIN),
          corners: vendor.rates.map((rate) => ({
            gbps: rate.gbps,
            km: rate.reachKm,
            x: layout.xAt(rate.reachKm),
            y: layout.yAt(rate.gbps) + nudge,
          })),
        };
      }),
    [layout],
  );

  const profile = profileFor(active);
  const status = FIELD_STATUS[active];
  const sources = sourcesFor(vendorSourceIds(active));
  const ciena = profileFor('ciena');
  const reach = active === 'ciena' ? null : headToHeadReach(FIELD_POINTS, active);
  const cienaAtTop = FIELD_POINTS.find(
    (point) => point.vendorId === 'ciena' && point.basis === 'model' && point.gbps === profile.maxGbps,
  );

  type FaLabelRect = { left: number; right: number; top: number; bottom: number };
  type FaLabelAnchor = 'start' | 'middle' | 'end';

  const faLabelRect = (
    text: string,
    x: number,
    y: number,
    anchor: FaLabelAnchor,
    charW = 7.6,
    lineH = 14,
  ): FaLabelRect => {
    const width = text.length * charW;
    let left: number;
    let right: number;
    if (anchor === 'start') {
      left = x;
      right = x + width;
    } else if (anchor === 'end') {
      right = x;
      left = x - width;
    } else {
      const half = width / 2;
      left = x - half;
      right = x + half;
    }
    return { left, right, top: y - lineH, bottom: y + 4 };
  };

  const faRectsOverlap = (a: FaLabelRect, b: FaLabelRect, gap = 4) =>
    !(a.right + gap < b.left || b.right + gap < a.left || a.bottom + gap < b.top || b.bottom + gap < a.top);

  // Greedy placement keeps active-vendor mark labels from stacking on each other or the gutter.
  const markLabel = (point: FieldPoint, x: number, y: number, avoid: FaLabelRect[] = []) => {
    const km = kmLabel(point.km ?? 0, point.atLeast);
    const text = !layout.compact && point.short ? `${point.short} · ${km}` : km;
    const charW = 7.6;
    const textW = text.length * charW;
    const flipX = x + 10 + textW > layout.plotR - 4;
    const nearTop = y < layout.pad.t + 28;
    const nearBottom = y > layout.baseline - 22;
    const anchorDefault: FaLabelAnchor = flipX ? 'end' : 'start';
    const lxDefault = flipX ? x - 10 : x + 10;
    const yCandidates = [
      nearTop ? y + 18 : nearBottom ? y - 12 : flipX ? y - 10 : y + 16,
      y + 22,
      y - 16,
      y + 32,
      y - 28,
      y + 8,
    ];

    for (const ly of yCandidates) {
      if (ly - 14 < layout.pad.t + 8 || ly > layout.baseline - 6) continue;
      const candidate = { text, x: lxDefault, y: ly, anchor: anchorDefault };
      const rect = faLabelRect(text, lxDefault, ly, anchorDefault, charW);
      if (rect.right > layout.plotR + 2 && anchorDefault === 'start') continue;
      if (rect.left < layout.pad.l - 2 && anchorDefault === 'end') continue;
      if (!avoid.some((other) => faRectsOverlap(rect, other))) return candidate;
    }

    return null;
  };

  const activeMarkLabels = useMemo(() => {
    const avoid = traces.find((trace) => trace.id === active)?.corners
      .map((corner) => faLabelRect(kmLabel(corner.km), corner.x + 5, corner.y - 7, 'start')) ?? [];
    const map = new Map<string, ReturnType<typeof markLabel>>();
    const activeMarks = MARKS.filter((point) => point.vendorId === active).sort(
      (a, b) => layout.yAt(a.gbps) - layout.yAt(b.gbps),
    );
    for (const point of activeMarks) {
      const x = layout.xAt(point.km ?? X_MIN);
      const y = layout.yAt(point.gbps);
      const key = `${point.vendorId}-${point.gbps}-${point.km}`;
      const label = markLabel(point, x, y, avoid);
      if (label) {
        map.set(key, label);
        avoid.push(faLabelRect(label.text, label.x, label.y, label.anchor));
      }
    }
    return map;
  }, [active, layout, traces]);

  // The spotlighted vendor paints last so its marks sit on top of the dimmed field.
  const onTop = <T,>(list: T[], idOf: (item: T) => FieldVendorId) =>
    [...list].sort((a, b) => Number(idOf(a) === active) - Number(idOf(b) === active));
  const orderedTraces = onTop(traces, (trace) => trace.id);
  const orderedMarks = onTop(MARKS, (point) => point.vendorId);
  const orderedListed = onTop(LISTED, (point) => point.vendorId);

  const logoSpots = (() => {
    const namesShown = [
      ...[...activeMarkLabels.values()].flatMap((label) => label ? [faLabelRect(label.text, label.x, label.y, label.anchor)] : []),
      ...(traces.find((trace) => trace.id === active)?.corners ?? []).map((corner) => faLabelRect(kmLabel(corner.km), corner.x + 5, corner.y - 7, 'start')),
    ];
    const placed: { id: FieldVendorId; x: number; y: number; w: number }[] = [];
    for (const id of FIELD_ORDER) {
      const w = Math.min(layout.compact ? 30 : 44, 12 * VENDOR_STYLE[id].logoRatio);
      const trace = traces.find((item) => item.id === id);
      const marks = MARKS.filter((point) => point.vendorId === id);
      const listed = LISTED.filter((point) => point.vendorId === id);
      const homes = [
        ...(trace ? [...trace.corners].reverse().flatMap(({ x, y }) => [[x + 8, y + 12], [x + 8, y - 14], [x + 8, y + 34], [x - w - 10, y + 14]]) : []),
        ...marks.flatMap((point) => [[14, 0], [-w - 14, 0], [-w / 2, 22], [-w / 2, -22]].map(([dx, dy]) => [layout.xAt(point.km ?? X_MIN) + dx!, layout.yAt(point.gbps) + dy!])),
        ...listed.map((point) => [layout.w - w - 8, layout.yAt(point.gbps) + 16]),
      ];
      // Keep clear of other logos, of every mark and of the names drawn on the chosen maker's marks.
      const free = homes.find(([x, y]) => x! > layout.pad.l && x! + w < layout.w - 2 && y! > layout.pad.t && y! < layout.baseline - 10
        && placed.every((other) => x! + w + 10 < other.x || other.x + other.w + 10 < x! || Math.abs(other.y - y!) > 20)
        && MARKS.every((point) => { const [mx, my] = [layout.xAt(point.km ?? X_MIN), layout.yAt(point.gbps)]; return mx < x! - 8 || mx > x! + w + 8 || Math.abs(my - y!) > 14; })
        && namesShown.every((box) => x! + w + 6 < box.left || x! - 6 > box.right || y! - 10 > box.bottom || y! + 10 < box.top));
      if (free) placed.push({ id, x: free[0]!, y: free[1]!, w });
    }
    return placed;
  })();

  const gutterRuleX = layout.gutterX - (layout.compact ? 5 : 8);

  return (
    <section id="exhibit-field" className="fa-act" aria-labelledby="field-title">
      <div className="fa-inner">
        <header className="fa-head">
          <SectionLabel id="exhibit-field" className="fa-chapter" />
          <div className="fa-mast">
            <h2 id="field-title" tabIndex={-1}>
              Six vendors, one chart.
            </h2>
            <p className="fa-deck">
              Ask every company the same questions: how fast is one wavelength (one color of light), how far does it go,
              what box does it come in, and what software runs it?
            </p>
          </div>
        </header>

        <div
          className="fa-wall"
          role="group"
          aria-label="Optical vendors. Arrow keys move between them."
          onKeyDown={onWallKey}
        >
          {FIELD_ORDER.map((id) => {
            const vendor = profileFor(id);
            const style = VENDOR_STYLE[id];
            return (
              <button
                key={id}
                ref={(node) => {
                  tileRefs.current[id] = node;
                }}
                type="button"
                className={`fa-tile${id === active ? ' is-active' : ''}`}
                aria-pressed={id === pinned}
                aria-controls="fa-profile"
                tabIndex={id === pinned ? 0 : -1}
                style={
                  {
                    '--fa-vendor': style.color,
                    '--fa-logo-scale': (1 / Math.sqrt(style.logoRatio)).toFixed(3),
                  } as CSSProperties
                }
                onFocus={() => {
                  if (pinned !== id) pin(id);
                }}
                onClick={() => pin(id)}
              >
                <span className="fa-tile-logo">
                  <img src={logoUrl(id)} alt={vendor.name} draggable={false} />
                </span>
                <span className="fa-tile-meta">
                  <span className="fa-tile-rate">{rateLabel(vendor.maxGbps)}</span>
                  <span className="fa-tile-tag"> top rate</span>
                </span>
              </button>
            );
          })}
        </div>
        <WorkshopFlow label="Evidence for the selected equipment maker" steps={[
          ['Selected maker', profile.name],
          ['Listed rate', rateLabel(profile.maxGbps)],
          ['Reach evidence', MODELED_VENDORS.some((vendor) => vendor.id === active) ? 'Planning table' : reach ? 'Matched terrestrial trials' : 'No comparable reach'],
        ]} />
        <div className="fa-stage">
          <figure className="fa-chart fa-chart--lead" aria-labelledby="fa-chart-title">
            <div className="fa-chart-head">
              <p className="fa-kicker" id="fa-chart-title">
                Speed against reach
              </p>
              <div className="fa-legend" role="group" aria-label="Highlight a vendor on the chart">
                {FIELD_ORDER.map((id) => {
                  const style = VENDOR_STYLE[id];
                  const modeled = MODELED_VENDORS.some((vendor) => vendor.id === id);
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`fa-key${id === active ? ' is-active' : ''}`}
                      aria-pressed={id === pinned}
                      style={{ '--fa-vendor': style.color } as CSSProperties}
                      onClick={() => pin(id)}
                    >
                      <svg className="fa-key-swatch" width="20" height="10" aria-hidden="true" focusable="false">
                        {modeled ? (
                          <line x1="1" y1="5" x2="19" y2="5" strokeDasharray={style.dash} />
                        ) : (
                          <circle cx="10" cy="5" r="3.4" />
                        )}
                      </svg>
                      <img className="fa-key-logo" src={logoUrl(id)} alt="" width={Math.round(Math.min(56, 15 * style.logoRatio))} height={15} />
                      {profileFor(id).name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div ref={plotRef} className="fa-plot">
              <svg className="fa-art" width={layout.w} height={layout.h} aria-hidden="true" focusable="false">
                {X_MINOR.map((km) => (
                  <line
                    key={`xm-${km}`}
                    className="fa-grid"
                    x1={layout.xAt(km)}
                    x2={layout.xAt(km)}
                    y1={layout.pad.t}
                    y2={layout.baseline}
                  />
                ))}
                {X_MAJOR.map((km) => (
                  <line
                    key={`xM-${km}`}
                    className="fa-grid-major"
                    x1={layout.xAt(km)}
                    x2={layout.xAt(km)}
                    y1={layout.pad.t}
                    y2={layout.baseline}
                  />
                ))}
                {Y_TICKS.map((gbps) => (
                  <line
                    key={`y-${gbps}`}
                    className="fa-grid-major"
                    x1={layout.pad.l}
                    x2={layout.w - 4}
                    y1={layout.yAt(gbps)}
                    y2={layout.yAt(gbps)}
                  />
                ))}
                <line
                  className="fa-baseline"
                  x1={layout.pad.l}
                  x2={layout.plotR}
                  y1={layout.baseline}
                  y2={layout.baseline}
                />
                <line
                  className="fa-gutter-rule"
                  x1={gutterRuleX}
                  x2={gutterRuleX}
                  y1={layout.pad.t - 24}
                  y2={layout.baseline}
                />
                <text className="fa-gutter-head" x={layout.w - 7} y={layout.pad.t - 20} textAnchor="end">
                  Reach not
                </text>
                <text className="fa-gutter-head" x={layout.w - 7} y={layout.pad.t - 6} textAnchor="end">
                  published
                </text>

                {orderedTraces.map((trace) => {
                  const on = trace.id === active;
                  const style = VENDOR_STYLE[trace.id];
                  return (
                    <g
                      key={trace.id}
                      className={`fa-trace${on ? ' is-on' : ' is-off'}`}
                      style={{ '--fa-vendor': style.color } as CSSProperties}
                      onClick={() => pin(trace.id)}
                    >
                      <path className="fa-trace-hit" d={trace.d} />
                      <path className="fa-trace-line" d={trace.d} strokeDasharray={style.dash} />
                      {trace.corners.map((corner) => (
                        <g key={corner.gbps}>
                          <circle className="fa-trace-end" cx={corner.x} cy={corner.y} r={on ? 3 : 2.2} />
                          {on ? (
                            <text className="fa-mark-text" x={corner.x + 5} y={corner.y - 7}>
                              {kmLabel(corner.km)}
                            </text>
                          ) : null}
                        </g>
                      ))}
                    </g>
                  );
                })}

                {orderedMarks.map((point) => {
                  const on = point.vendorId === active;
                  const x = layout.xAt(point.km ?? X_MIN);
                  const y = layout.yAt(point.gbps);
                  const key = `${point.vendorId}-${point.gbps}-${point.km}`;
                  const label = activeMarkLabels.get(key);
                  return (
                    <g
                      key={`${point.vendorId}-${point.gbps}-${point.km}`}
                      className={`fa-mark fa-mark--${point.basis}${on ? ' is-on' : ' is-off'}`}
                      style={{ '--fa-vendor': VENDOR_STYLE[point.vendorId].color } as CSSProperties}
                      onClick={() => pin(point.vendorId)}
                    >
                      <circle className="fa-mark-hit" cx={x} cy={y} r={11} />
                      <circle className="fa-mark-dot" cx={x} cy={y} r={4.4} />
                      {point.atLeast ? (
                        <path
                          className="fa-mark-more"
                          d={`M${x + 7} ${y - 4} L${x + 11} ${y} L${x + 7} ${y + 4}`}
                        />
                      ) : null}
                      {on && label ? (
                        <text className="fa-mark-text" x={label.x} y={label.y} textAnchor={label.anchor}>
                          {label.text}
                        </text>
                      ) : null}
                    </g>
                  );
                })}

                {orderedListed.map((point) => {
                  const on = point.vendorId === active;
                  const colW = layout.gutterW / LISTED_COLUMNS.length;
                  const x1 = layout.gutterX + LISTED_COLUMNS.indexOf(point.vendorId) * colW;
                  const y = layout.yAt(point.gbps);
                  return (
                    <g
                      key={`${point.vendorId}-${point.gbps}-listed`}
                      className={`fa-listed${on ? ' is-on' : ' is-off'}`}
                      style={{ '--fa-vendor': VENDOR_STYLE[point.vendorId].color } as CSSProperties}
                      onClick={() => pin(point.vendorId)}
                    >
                      <rect className="fa-mark-hit" x={x1} y={y - 9} width={colW} height={18} />
                      <line className="fa-listed-tick" x1={x1 + 1} x2={x1 + colW - 3} y1={y} y2={y} />
                      {on ? (
                        <text className="fa-mark-text" x={gutterRuleX - 6} y={y - 6} textAnchor="end">
                          {point.short}
                        </text>
                      ) : null}
                    </g>
                  );
                })}

                {/* Each maker's logo sits beside one of its own marks, so the chart reads without the legend. */}
                {logoSpots.map(({ id, x, y, w }) => (
                  <g key={id} className={`fa-logo${id === active ? ' is-on' : ' is-off'}`} onClick={() => pin(id)}>
                    <rect x={x - 4} y={y - 9} width={w + 8} height={18} rx={4} />
                    <image href={logoUrl(id)} x={x} y={y - 6} width={w} height={12} />
                  </g>
                ))}

                {X_MAJOR.map((km) => (
                  <text
                    key={`tx-${km}`}
                    className="fa-tick"
                    x={layout.xAt(km)}
                    y={layout.h - 12}
                    textAnchor="middle"
                  >
                    {km === 10_000 ? '10,000 km' : km.toLocaleString('en-US')}
                  </text>
                ))}
                {Y_TICKS.map((gbps) => (
                  <text
                    key={`ty-${gbps}`}
                    className="fa-tick"
                    x={layout.pad.l - 8}
                    y={layout.yAt(gbps) + 4}
                    textAnchor="end"
                  >
                    {rateShort(gbps)}
                  </text>
                ))}
              </svg>
              <span className="fa-axis-note" style={{ top: layout.pad.t - 30 }} aria-hidden="true">
                Rate per wavelength
              </span>
            </div>

            <figcaption className="fa-caption">
              <span className="fa-caption-keys" aria-hidden="true">
                <span>
                  <i className="fa-glyph fa-glyph--line" /> cost-model reach table
                </span>
                <span>
                  <i className="fa-glyph fa-glyph--ring" /> field trial
                </span>
                <span>
                  <i className="fa-glyph fa-glyph--dot" /> data sheet
                </span>
                <span>
                  <i className="fa-glyph fa-glyph--tick" /> rate only
                </span>
              </span>
              Reach in km on a log scale. Step lines are the site cost-model reach tables (snapshot{' '}
              {readDate(sourceFor('model-ciena').readOn)}), the same ones that price routes in{' '}
              <ExhibitLink hash="#model">{actChapterLabel('exhibit-model')}</ExhibitLink>. Every figure is the vendor’s own claim
              or the site’s model, not an independent measurement.
            </figcaption>

            <details className="fa-data">
              <summary>The chart as a table</summary>
              <div className="fa-data-scroll">
                <table role="table">
                  <caption className="fa-sr">
                    Line rate and reach by vendor, with the basis and source of each figure
                  </caption>
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col">Vendor</th>
                      <th scope="col">Rate</th>
                      <th scope="col">Reach</th>
                      <th scope="col">Basis</th>
                      <th scope="col">Source</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {TABLE_ROWS.map((point) => {
                      const source = sourceFor(point.sourceIds[0]!);
                      return (
                        <tr role="row" key={`${point.vendorId}-${point.gbps}-${point.km}-${point.basis}`}>
                          <th scope="row" role="rowheader">{profileFor(point.vendorId).name}</th>
                          <td role="cell"><span className="fa-cell-label" aria-hidden="true">Rate</span>{rateLabel(point.gbps)}</td>
                          <td role="cell"><span className="fa-cell-label" aria-hidden="true">Reach</span>{point.km === null ? 'Not published' : kmLabel(point.km, point.atLeast)}</td>
                          <td role="cell">
                            <span className="fa-cell-label" aria-hidden="true">Basis</span>
                            {point.basis === 'model' ? BASIS_WORDS.model : point.label}
                            {point.date ? `, ${point.date}` : ''}
                          </td>
                          <td role="cell">
                            <span className="fa-cell-label" aria-hidden="true">Source</span>
                            <a href={source.url} target="_blank" rel="noreferrer">
                              {source.label}
                            </a>{' '}
                            <span className="fa-data-read">read {readDate(source.readOn)}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          </figure>

          <article
            key={active}
            id="fa-profile"
            className="fa-profile"
            aria-labelledby="fa-profile-name"
            style={{ '--fa-vendor': VENDOR_STYLE[active].color } as CSSProperties}
          >
            <p className="fa-kicker">
              Spotlight · {POSITION[active]}
            </p>
            <h3 id="fa-profile-name" className="fa-profile-name">
              {profile.name}
            </h3>
            <p className="fa-profile-hero" aria-label={`Top published rate ${rateLabel(profile.maxGbps)}`}>
              <span className="fa-profile-hero-val">{rateLabel(profile.maxGbps)}</span>
              <span className="fa-profile-hero-cap">top published rate</span>
            </p>
            <p className="fa-profile-platform">{profile.platform}</p>

            <dl className="fa-facts">
              <div>
                <dt>Ownership</dt>
                <dd>{profile.ownership}</dd>
              </div>
              <div>
                <dt>Headquarters</dt>
                <dd>{profile.hq}</dd>
              </div>
              <div className="fa-fact-wide">
                <dt>Status and deals</dt>
                <dd>{status.text}</dd>
              </div>
              <div className="fa-fact-wide">
                <dt>Portfolio</dt>
                <dd>{profile.portfolio}</dd>
              </div>
              <div className="fa-fact-wide">
                <dt>Headline record</dt>
                <dd>{recordFor(active)}</dd>
              </div>
            </dl>

            <ul className="fa-sources" aria-label={`Sources for ${profile.name}`}>
              {sources.map((source) => (
                <li key={source.id}>
                  <a href={source.url} target="_blank" rel="noreferrer">
                    <span className="fa-source-label">{source.label}</span>
                    <span className="fa-source-meta">
                      {source.published} · read {readDate(source.readOn)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </article>
        </div>

        <section className="fa-h2h" aria-labelledby="fa-h2h-title">
          <div className="fa-h2h-head">
            <p className="fa-kicker">Head to head</p>
            <h3 id="fa-h2h-title" className="fa-h2h-title">
              {active === 'ciena' ? 'Ciena, the baseline' : `${profile.name} against Ciena`}
            </h3>
            {active === 'ciena' ? (
              <p className="fa-h2h-hint">Click, tap or use the arrow keys to pick another vendor and set it against Ciena.</p>
            ) : null}
          </div>

          <div className="fa-h2h-grid">
            <dl className="fa-h2h-cell">
              <dt>Top published rate</dt>
              <dd className="fa-h2h-value">{rateLabel(profile.maxGbps)}</dd>
              {active !== 'ciena' ? <dd className="fa-h2h-vs">Ciena {rateLabel(ciena.maxGbps)}</dd> : null}
              <dd className="fa-h2h-note">
                {active === 'ciena'
                  ? 'WaveLogic 6 Extreme, one wavelength.'
                  : topRateVerdict(profile.name, profile.maxGbps, ciena.name, ciena.maxGbps)}
                {RATE_CAVEAT[active] ? ` ${RATE_CAVEAT[active]}` : ''}
              </dd>
            </dl>

            {active === 'ciena' ? (
              <dl className="fa-h2h-cell">
                <dt>Reach at {rateLabel(ciena.maxGbps)}</dt>
                <dd className="fa-h2h-value">{cienaAtTop?.km ? kmLabel(cienaAtTop.km) : 'Not published'}</dd>
                <dd className="fa-h2h-note">From the {BASIS_WORDS.model}.</dd>
              </dl>
            ) : reach ? (
              <dl className="fa-h2h-cell">
                <dt>Reach at {rateLabel(reach.gbps)}</dt>
                <dd className="fa-h2h-value">{kmLabel(reach.rival.km!, reach.rival.atLeast)}</dd>
                <dd className="fa-h2h-vs">Ciena {kmLabel(reach.base.km!, reach.base.atLeast)}</dd>
                <dd className="fa-h2h-note">
                  {reach.base.basis === 'model'
                    ? `Both from the ${BASIS_WORDS.model}s, at the highest rate both give a reach for.`
                    : `${profile.name}: reported terrestrial trial (${reach.rival.date}). Ciena: reported terrestrial trial (${reach.base.date}). Different equipment and networks; no controlled winner.`}
                </dd>
              </dl>
            ) : (
              <dl className="fa-h2h-cell">
                <dt>Reach at {rateLabel(profile.maxGbps)}</dt>
                <dd className="fa-h2h-value is-missing">Not published</dd>
                <dd className="fa-h2h-vs">Ciena {cienaAtTop?.km ? kmLabel(cienaAtTop.km) : 'not published'}</dd>
                <dd className="fa-h2h-note">
                  No shared rate with comparable evidence in these sources: neither a pair of planning tables nor a pair of terrestrial trials.
                </dd>
              </dl>
            )}

            <dl className="fa-h2h-cell">
              <dt>Ownership and status</dt>
              <dd className="fa-h2h-value fa-h2h-value--text">{profile.ownership}</dd>
              {active !== 'ciena' ? <dd className="fa-h2h-vs">Ciena: {ciena.ownership}</dd> : null}
              <dd className="fa-h2h-note">{status.text}</dd>
            </dl>
          </div>
        </section>
        <ExhibitLink className="reference-story-link" hash="#arena-reach">Compare rate and reach in the story <span aria-hidden="true">→</span></ExhibitLink>
        <p className="fa-marks">
          Wordmarks are trademarks of their owners, shown only to identify each company. Files from
          Wikimedia, read {readDate(sourceFor('logo-ciena').readOn)}:{' '}
          {FIELD_ORDER.map((id, index) => (
            <span key={id}>
              <a href={sourceFor(`logo-${id}`).url} target="_blank" rel="noreferrer">
                {profileFor(id).name}
              </a>
              {index < FIELD_ORDER.length - 1 ? ' · ' : ''}
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
