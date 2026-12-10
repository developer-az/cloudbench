import type { ReactNode } from 'react';
import geometryRaw from '../data/atlas-geometry.json';
import sitesRaw from '../data/atlas-sites.json';
import showcaseRaw from '../data/ciena-showcase.json';
import vendorsRaw from '../data/vendors.json';
import { projectAtlasPoint } from '../lib/atlas';
import type { AtlasGeometry, AtlasSite } from '../lib/atlas';
import { CIENA_ERAS, newsReach, newsVisualKind } from '../lib/field-news';
import type { FieldNewsItem, NewsVisualKind } from '../lib/field-news';
import { formatRate } from '../lib/joins';
import type { CienaShowcaseModule, ShowcaseSource } from '../types';
import { useExhibitNav } from './nav';
import { ExhibitReachChart } from './ReachChart';
import './news-visual.css';

const showcase = showcaseRaw as CienaShowcaseModule;
const mid = (geometryRaw as unknown as AtlasGeometry).views.midatlantic;
const atlasSites = (sitesRaw as unknown as { sites: AtlasSite[] }).sites;
const vendorNames = new Map(
  (vendorsRaw as { vendors: Array<{ id: string; name: string }> }).vendors.map((v) => [v.id, v.name]),
);

const CIENA_TOP_GBPS = 1600;
const CIENA_TOP_SOURCE = 'wavelogic6';
const KICKERS: Record<NewsVisualKind, string> = {
  reach: 'Reach · reported against modeled',
  revenue: 'Revenue mix',
  vendor: 'Top line rate per wavelength',
  schematic: 'Schematic',
  locator: 'Mid-Atlantic locator',
  eras: 'On the company timeline',
};

interface NewsVisualProps {
  item: FieldNewsItem;
  sources?: ShowcaseSource[];
  /** A small, decorative thumbnail for a list row; the open detail carries the labelled version. */
  compact?: boolean;
}

export function NewsVisual({ item, sources = [], compact = false }: NewsVisualProps) {
  const kind = newsVisualKind(item);
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const body = renderBody(kind, item, sourceById, compact);
  if (compact) {
    return (
      <span className="nv-thumb" data-kind={kind} aria-hidden="true">
        {body}
      </span>
    );
  }
  return (
    <figure className="nv" data-kind={kind}>
      <p className="nv-kicker">{KICKERS[kind]}</p>
      {body}
    </figure>
  );
}

function renderBody(
  kind: NewsVisualKind,
  item: FieldNewsItem,
  sourceById: Map<string, ShowcaseSource>,
  compact: boolean,
): ReactNode {
  if (kind === 'reach') return <ReachVisual item={item} compact={compact} />;
  if (kind === 'revenue') return <RevenueVisual item={item} compact={compact} />;
  if (kind === 'vendor') return <VendorVisual item={item} sourceById={sourceById} compact={compact} />;
  if (kind === 'schematic') return <SchematicVisual item={item} compact={compact} />;
  if (kind === 'locator') return <LocatorVisual item={item} compact={compact} />;
  return <ErasVisual item={item} compact={compact} />;
}

function SourceNote({ source, prefix }: { source: ShowcaseSource | undefined; prefix: string }) {
  if (!source) return null;
  return (
    <p className="nv-note">
      {prefix}{' '}
      <a href={source.url} target="_blank" rel="noreferrer">
        {source.label}
      </a>
      , {source.published}.
    </p>
  );
}

/* ── Reach ─────────────────────────────────────────────────────────────── */

function ReachVisual({ item, compact }: { item: FieldNewsItem; compact: boolean }) {
  const reach = newsReach(item);
  if (!reach) return <p className="nv-note">No published reach for this item.</p>;
  const claimant = item.category === 'field' ? item.company : undefined;
  return <ExhibitReachChart trialGbps={reach.gbps} trialKm={reach.km} claimant={claimant} compact={compact} />;
}

/* ── Revenue ───────────────────────────────────────────────────────────── */

const REVENUE = showcase.company.revenue;
const TINTS = [
  'rgba(20, 17, 13, 0.92)',
  'rgba(20, 17, 13, 0.6)',
  'rgba(20, 17, 13, 0.45)',
  'rgba(20, 17, 13, 0.3)',
  'rgba(20, 17, 13, 0.17)',
];
const OPTICAL = REVENUE.segments.find((segment) => segment.label === 'Optical networking')!;
const OTHER_TINT = 'rgba(20, 17, 13, 0.14)';

function RevenueVisual({ item, compact }: { item: FieldNewsItem; compact: boolean }) {
  const mix = item.revenueMix;
  if (mix) {
    const rows = [
      { label: 'Fiscal 2025', total: REVENUE.total, optical: OPTICAL.percent },
      { label: mix.label, total: mix.total, optical: mix.opticalPercent },
    ];
    if (compact) {
      return (
        <span className="nv-mini-bars">
          {rows.map((row) => (
            <span key={row.label} className="nv-mini-bar">
              <span style={{ width: `${row.optical}%`, background: TINTS[0] }} />
              <span style={{ width: `${100 - row.optical}%`, background: OTHER_TINT }} />
            </span>
          ))}
        </span>
      );
    }
    return (
      <>
        <ul className="nv-rows" aria-label="Optical networking share of revenue">
          {rows.map((row) => (
            <li key={row.label} className="nv-row">
              <span className="nv-row-label">
                {row.label} <span className="nv-row-meta">of {row.total}</span>
              </span>
              <span className="nv-track" aria-hidden="true">
                <span className="nv-fill" style={{ width: `${row.optical}%` }} />
              </span>
              <span className="nv-row-value">{row.optical}% optical</span>
            </li>
          ))}
        </ul>
        <p className="nv-note">
          Optical networking’s share only: a quarter and a full year, so the dollar totals are not comparable.
          The other lines are not broken out for the quarter here.
        </p>
      </>
    );
  }

  const bar = (
    <span className={compact ? 'nv-mini-bar' : 'nv-stack'}>
      {REVENUE.segments.map((segment, index) => (
        <span key={segment.label} style={{ width: `${segment.percent}%`, background: TINTS[index] }} />
      ))}
    </span>
  );
  if (compact) return <span className="nv-mini-bars">{bar}</span>;
  return (
    <>
      <p className="nv-total">
        {REVENUE.total} <span className="nv-row-meta">{REVENUE.year}</span>
      </p>
      <span aria-hidden="true">{bar}</span>
      <ul className="nv-legend">
        {REVENUE.segments.map((segment, index) => (
          <li key={segment.label}>
            <i style={{ background: TINTS[index] }} aria-hidden="true" />
            <span>{segment.label}</span>
            <b>{segment.percent}%</b>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ── Vendor comparison ─────────────────────────────────────────────────── */

const EXTRA_LOGOS: Record<string, string[]> = { 'nokia-infinera-done': ['infinera'] };
const logoUrl = (id: string) => `${import.meta.env.BASE_URL}logos/${id}.svg`;

function VendorVisual({
  item,
  sourceById,
  compact,
}: {
  item: FieldNewsItem;
  sourceById: Map<string, ShowcaseSource>;
  compact: boolean;
}) {
  const vendorId = item.fieldVendorId ?? item.company.toLowerCase();
  const name = vendorNames.get(vendorId) ?? item.company;
  const logos = [vendorId, ...(EXTRA_LOGOS[item.id] ?? [])].filter((id) => vendorNames.has(id));
  const gbps = item.lineRate?.gbps ?? null;
  const scaleMax = Math.max(2000, gbps ?? 0, CIENA_TOP_GBPS);
  const rows = [
    { key: vendorId, label: `${name}${item.lineRate ? ` · ${item.lineRate.label}` : ''}`, gbps, ciena: false },
    { key: 'ciena', label: 'Ciena · WaveLogic 6 Extreme', gbps: CIENA_TOP_GBPS, ciena: true },
  ];

  if (compact) {
    return (
      <span className="nv-thumb-vendor">
        {logos[0] && <img className="nv-thumb-logo" src={logoUrl(logos[0])} alt="" loading="lazy" />}
        <span className="nv-mini-bars">
          {rows.map((row) => (
            <span key={row.key} className="nv-mini-bar">
              <span
                style={{
                  width: `${((row.gbps ?? 0) / scaleMax) * 100}%`,
                  background: row.ciena ? '#0b3558' : '#a8692a',
                }}
              />
            </span>
          ))}
        </span>
      </span>
    );
  }

  return (
    <>
      <p className="nv-logos">
        {logos.map((id) => (
          <img key={id} className="nv-logo" src={logoUrl(id)} alt={`${vendorNames.get(id)} logo`} loading="lazy" />
        ))}
      </p>
      <ul className="nv-rows" aria-label="Published top line rate per wavelength">
        {rows.map((row) => (
          <li key={row.key} className={`nv-row${row.ciena ? ' is-ciena' : ''}`}>
            <span className="nv-row-label">{row.label}</span>
            <span className="nv-track" aria-hidden="true">
              {row.gbps !== null && <span className="nv-fill" style={{ width: `${(row.gbps / scaleMax) * 100}%` }} />}
            </span>
            <span className="nv-row-value">{row.gbps !== null ? formatRate(row.gbps) : 'not published'}</span>
          </li>
        ))}
      </ul>
      <SourceNote
        source={item.lineRate ? sourceById.get(item.lineRate.sourceId) : undefined}
        prefix={`${name}’s figure, its own claim:`}
      />
      <SourceNote source={sourceById.get(CIENA_TOP_SOURCE)} prefix="Ciena’s figure, its own claim:" />
    </>
  );
}

/* ── Schematics ────────────────────────────────────────────────────────── */

const INK = '#14110d';
const NAVY = '#0b3558';
const ACCENT = '#a8692a';
const RULE = '#cfc5b3';

interface Schematic {
  label: string;
  caption: string;
  draw: (labels: boolean) => ReactNode;
}

const txt = (x: number, y: number, value: string, anchor: 'start' | 'middle' | 'end' = 'middle', fill = '#6e675c') => (
  <text x={x} y={y} textAnchor={anchor} fontSize="10" fill={fill}>
    {value}
  </text>
);

const SCHEMATICS: Record<string, Schematic> = {
  'flex-algo-ai': {
    label: 'Schematic: one fiber graph from A to Z with two path rules; each service follows a different route.',
    caption: 'Two path rules on the same fiber: one service takes the upper route, another the lower. Not a real topology.',
    draw: (labels) => {
      const nodes: Array<[string, number, number]> = [
        ['A', 22, 62],
        ['b', 86, 28],
        ['c', 86, 96],
        ['d', 154, 28],
        ['e', 154, 96],
        ['Z', 218, 62],
      ];
      const at = (id: string) => nodes.find((n) => n[0] === id)!;
      const edge = (a: string, b: string) => {
        const [, x1, y1] = at(a);
        const [, x2, y2] = at(b);
        return { x1, y1, x2, y2 };
      };
      const all = [['A', 'b'], ['b', 'd'], ['d', 'Z'], ['A', 'c'], ['c', 'e'], ['e', 'Z'], ['b', 'c'], ['d', 'e'], ['b', 'e']];
      return (
        <>
          {all.map(([a, b]) => (
            <line key={`${a}${b}`} {...edge(a!, b!)} stroke={RULE} strokeWidth="2" />
          ))}
          <polyline points="22,62 86,28 154,28 218,62" fill="none" stroke={NAVY} strokeWidth="3.5" strokeLinejoin="round" />
          <polyline
            points="22,62 86,96 154,96 218,62"
            fill="none"
            stroke={ACCENT}
            strokeWidth="3.5"
            strokeDasharray="6 4"
            strokeLinejoin="round"
          />
          {nodes.map(([id, x, y]) => (
            <circle key={id} cx={x} cy={y} r={id === 'A' || id === 'Z' ? 6 : 4.5} fill="#f3f0e9" stroke={INK} strokeWidth="1.5" />
          ))}
          {labels && (
            <>
              {txt(22, 84, 'A')}
              {txt(218, 84, 'Z')}
              {txt(120, 18, 'Path rule 1', 'middle', NAVY)}
              {txt(120, 116, 'Path rule 2', 'middle', ACCENT)}
            </>
          )}
        </>
      );
    },
  },
  'dcom-oob': {
    label: 'Schematic: customer traffic path broken, separate out-of-band management path still connects operations to the equipment.',
    caption: 'When the customer path is down, a separate management path still reaches the equipment.',
    draw: (labels) => (
      <>
        <rect x="10" y="30" width="56" height="64" fill="#e7e2d7" stroke={INK} strokeWidth="1.5" />
        <rect x="174" y="30" width="56" height="64" fill="#e7e2d7" stroke={INK} strokeWidth="1.5" />
        <line x1="66" y1="48" x2="108" y2="48" stroke={NAVY} strokeWidth="3" />
        <line x1="132" y1="48" x2="174" y2="48" stroke={NAVY} strokeWidth="3" />
        <path d="M112 40 L128 56 M128 40 L112 56" stroke={INK} strokeWidth="2" />
        <line x1="66" y1="78" x2="174" y2="78" stroke={ACCENT} strokeWidth="3" strokeDasharray="6 4" />
        {labels && (
          <>
            {txt(38, 22, 'Equipment')}
            {txt(202, 22, 'Operations')}
            {txt(120, 34, 'Customer traffic: down', 'middle', NAVY)}
            {txt(120, 98, 'Out-of-band: still up', 'middle', ACCENT)}
          </>
        )}
      </>
    ),
  },
  'rls-hyper-rail': {
    label: 'Schematic: the same line-system shelf height carrying one fiber rail on the left and several rails on the right.',
    caption: 'More fiber pairs through the same line-system space. No density figure is drawn; the claim is Ciena’s.',
    draw: (labels) => (
      <>
        {[
          { x: 24, rails: [62] },
          { x: 136, rails: [40, 52, 64, 76, 88] },
        ].map((shelf) => (
          <g key={shelf.x}>
            <rect x={shelf.x} y="28" width="80" height="72" fill="#e7e2d7" stroke={INK} strokeWidth="1.5" />
            {shelf.rails.map((y, index) => (
              <line
                key={y}
                x1={shelf.x - 14}
                y1={y}
                x2={shelf.x + 94}
                y2={y}
                stroke={index % 2 ? ACCENT : NAVY}
                strokeWidth="2.5"
              />
            ))}
          </g>
        ))}
        {labels && (
          <>
            {txt(64, 18, 'One rail')}
            {txt(176, 18, 'Multi-rail')}
            {txt(120, 116, 'same shelf height')}
          </>
        )}
      </>
    ),
  },
  'nubis-270m': {
    label: 'Schematic: on the left, optics plug in at the faceplate far from the switch chip; on the right, optical engines sit on the package beside the chip.',
    caption: 'Co-packaged optics move the light engines from the faceplate to the switch package, shortening the electrical path.',
    draw: (labels) => (
      <>
        <rect x="8" y="30" width="100" height="70" fill="none" stroke={RULE} strokeWidth="1.5" />
        <rect x="34" y="50" width="30" height="30" fill={INK} />
        {[42, 58, 74, 90].map((y) => (
          <g key={y}>
            <line x1="64" y1="65" x2="98" y2={y - 2} stroke={NAVY} strokeWidth="1.2" />
            <rect x="98" y={y - 6} width="12" height="8" fill={ACCENT} />
          </g>
        ))}
        <rect x="132" y="30" width="100" height="70" fill="none" stroke={RULE} strokeWidth="1.5" />
        <rect x="160" y="43" width="44" height="44" fill="#e7e2d7" stroke={INK} strokeWidth="1" />
        <rect x="172" y="55" width="20" height="20" fill={INK} />
        {[
          [164, 47],
          [196, 47],
          [164, 79],
          [196, 79],
        ].map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="6" height="4" fill={ACCENT} />
        ))}
        {labels && (
          <>
            {txt(58, 20, 'Pluggable optics')}
            {txt(182, 20, 'Co-packaged')}
            {txt(58, 116, 'long electrical path')}
            {txt(182, 116, 'optics on the package')}
          </>
        )}
      </>
    ),
  },
};

const FALLBACK_SCHEMATIC: Schematic = {
  label: 'Schematic: two network sites joined by one fiber.',
  caption: 'A generic link between two sites.',
  draw: (labels) => (
    <>
      <line x1="30" y1="62" x2="210" y2="62" stroke={NAVY} strokeWidth="3" />
      <circle cx="30" cy="62" r="7" fill="#f3f0e9" stroke={INK} strokeWidth="1.5" />
      <circle cx="210" cy="62" r="7" fill="#f3f0e9" stroke={INK} strokeWidth="1.5" />
      {labels && txt(120, 50, 'fiber')}
    </>
  ),
};

function SchematicVisual({ item, compact }: { item: FieldNewsItem; compact: boolean }) {
  const schematic = SCHEMATICS[item.id] ?? FALLBACK_SCHEMATIC;
  if (compact) {
    return (
      <svg className="nv-thumb-svg" viewBox="0 0 240 124" focusable="false">
        {schematic.draw(false)}
      </svg>
    );
  }
  return (
    <>
      <svg className="nv-svg" viewBox="0 0 240 124" role="img" aria-label={schematic.label}>
        {schematic.draw(true)}
      </svg>
      <p className="nv-note">{schematic.caption}</p>
    </>
  );
}

/* ── Mid-Atlantic locator ──────────────────────────────────────────────── */

interface LocatorPoint {
  lon: number;
  lat: number;
  label: string;
  side?: 'left' | 'right';
}

interface LocatorSpec {
  points: LocatorPoint[];
  groupLabel?: string;
  note: string;
}

const siteById = new Map(atlasSites.map((site) => [site.id, site]));
const fromSite = (id: string, label: string, side?: 'left' | 'right'): LocatorPoint[] => {
  const site = siteById.get(id);
  return site ? [{ lon: site.lon, lat: site.lat, label, side }] : [];
};

const LOCATORS: Record<string, LocatorSpec> = {
  'maple-lawn-office': {
    points: [...fromSite('ciena-fulton', 'Maple Lawn, Fulton', 'left'), ...fromSite('ciena-hanover', 'Hanover', 'right')],
    note: 'Atlas pins: the Maple Lawn address in Fulton, and the Hanover office named in the FY2025 10-K.',
  },
  'noaa-nwave-2015': {
    // Approximate city centres rounded to 0.1°: proxies, not facility pins.
    points: [
      { lon: -76.9, lat: 38.8, label: 'Suitland' },
      { lon: -77.0, lat: 39.0, label: 'Silver Spring' },
      { lon: -76.9, lat: 39.0, label: 'College Park' },
      { lon: -77.2, lat: 38.9, label: 'McLean' },
    ],
    groupLabel: 'Four N-Wave sites',
    note: 'City proxies for Suitland, Silver Spring and College Park, Maryland, and McLean, Virginia, the sites the release names.',
  },
  'mbc-middle-mile': {
    points: [],
    note: 'A statewide middle-mile network; the release does not map the 2,500-mile route, so none is drawn.',
  },
};

const viewWindow = mid.window!;
const [, , viewW, viewH] = mid.viewBox;
const baseSites = atlasSites.filter((site) => {
  if (!site.views.includes('midatlantic')) return false;
  return (
    site.lon >= viewWindow.lonMin &&
    site.lon <= viewWindow.lonMax &&
    site.lat >= viewWindow.latMin &&
    site.lat <= viewWindow.latMax
  );
});

function cropBox(points: LocatorPoint[]): [number, number, number, number] {
  if (points.length === 0) return [0, 0, viewW, viewH];
  const projected = points.map((p) => projectAtlasPoint(mid, p.lon, p.lat));
  const xs = projected.map((p) => p.x);
  const ys = projected.map((p) => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const w = Math.max(420, (Math.max(...xs) - Math.min(...xs)) * 2.2);
  const h = w * (viewH / viewW);
  const x = Math.min(Math.max(cx - w / 2, 0), viewW - w);
  const y = Math.min(Math.max(cy - h / 2, 0), viewH - h);
  return [x, y, w, h];
}

function LocatorVisual({ item, compact }: { item: FieldNewsItem; compact: boolean }) {
  const { navigate } = useExhibitNav();
  const spec = LOCATORS[item.id] ?? { points: [], note: 'Maryland and the D.C. area; no single site is named.' };
  const box = cropBox(spec.points);
  // One unit is roughly one screen pixel at the rendered width, so marks keep their size at any crop.
  const unit = box[2] / (compact ? 72 : 260);
  const highlights = spec.points.map((p) => ({ ...p, ...projectAtlasPoint(mid, p.lon, p.lat) }));
  const names = spec.points.map((p) => p.label).join(', ');

  const map = (
    <svg
      className={compact ? 'nv-thumb-svg nv-map' : 'nv-svg nv-map'}
      viewBox={box.join(' ')}
      preserveAspectRatio="xMidYMid slice"
      role={compact ? undefined : 'img'}
      aria-label={
        compact
          ? undefined
          : `Map of the Mid-Atlantic${names ? ` marking ${names}` : ' with no single site marked'}.`
      }
      focusable="false"
    >
      <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} fill="#f3f0e9" />
      {mid.land.map((d, index) => (
        <path key={`land-${index}`} d={d} fill="#ddd5c5" stroke="none" />
      ))}
      {(mid.states ?? []).map((d, index) => (
        <path key={`state-${index}`} d={d} fill="none" stroke="#f3f0e9" strokeWidth={unit * 1.1} />
      ))}
      {baseSites.map((site) => {
        const p = projectAtlasPoint(mid, site.lon, site.lat);
        return <circle key={site.id} cx={p.x} cy={p.y} r={unit * 2.4} fill="none" stroke="#6e675c" strokeWidth={unit} />;
      })}
      {highlights.map((p) => (
        <circle key={p.label} cx={p.x} cy={p.y} r={unit * 4} fill="#a8692a" stroke="#14110d" strokeWidth={unit * 1.2} />
      ))}
      {!compact &&
        !spec.groupLabel &&
        highlights.map((p) => (
          <text
            key={`label-${p.label}`}
            x={p.side === 'left' ? p.x - unit * 8 : p.x + unit * 8}
            y={p.y + unit * 3.5}
            textAnchor={p.side === 'left' ? 'end' : 'start'}
            fontSize={unit * 10.5}
            fontWeight="600"
            fill="#14110d"
          >
            {p.label}
          </text>
        ))}
      {!compact && spec.groupLabel && highlights.length > 0 && (
        <text
          x={Math.max(...highlights.map((p) => p.x)) + unit * 10}
          y={Math.min(...highlights.map((p) => p.y)) - unit * 4}
          fontSize={unit * 10.5}
          fontWeight="600"
          fill="#14110d"
        >
          {spec.groupLabel}
        </text>
      )}
      {!compact && highlights.length === 0 && (
        <text x={box[0] + box[2] / 2} y={box[1] + unit * 18} textAnchor="middle" fontSize={unit * 11} fill="#14110d">
          Statewide · route not mapped
        </text>
      )}
    </svg>
  );

  if (compact) return map;
  return (
    <>
      {map}
      <p className="nv-note">
        {spec.note} Rings mark other Atlas sites.
      </p>
      <button type="button" className="nv-atlas-btn" onClick={() => navigate('#atlas-midatlantic')}>
        Open in the Atlas
      </button>
    </>
  );
}

/* ── Era strip ─────────────────────────────────────────────────────────── */

const FIRST_YEAR = CIENA_ERAS[0].from;
const LAST_YEAR = CIENA_ERAS[CIENA_ERAS.length - 1]!.to;
const TIMELINE_YEARS = showcase.timeline.map((entry) => Number(entry.year));
const CEO_FROM = showcase.timeline.find((entry) => /Gary Smith becomes CEO/.test(entry.text))?.year;

const SPANS: Record<string, { from: number; label: string }> = CEO_FROM
  ? { 'gary-25': { from: Number(CEO_FROM), label: `Gary Smith as CEO since ${CEO_FROM}` } }
  : {};

function ErasVisual({ item, compact }: { item: FieldNewsItem; compact: boolean }) {
  const W = compact ? 120 : 300;
  const H = compact ? 64 : 92;
  const pad = compact ? 6 : 10;
  const x = (year: number) => pad + ((year - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * (W - pad * 2);
  const year = Number(item.timelineYear ?? item.date.slice(0, 4));
  const span = SPANS[item.id];
  const bandY = compact ? 24 : 30;
  const bandH = compact ? 14 : 14;
  const era = CIENA_ERAS.find((entry) => year >= entry.from && year <= entry.to);

  const svg = (
    <svg
      className={compact ? 'nv-thumb-svg' : 'nv-svg'}
      viewBox={`0 0 ${W} ${H}`}
      role={compact ? undefined : 'img'}
      aria-label={
        compact
          ? undefined
          : `Ciena's four eras from ${FIRST_YEAR} to ${LAST_YEAR}, marking ${year}${era ? ` in the ${era.name} era` : ''}${span ? `; ${span.label}` : ''}.`
      }
      focusable="false"
    >
      <line x1={pad} y1={bandY + bandH / 2} x2={W - pad} y2={bandY + bandH / 2} stroke="#cfc5b3" strokeWidth="1" />
      {CIENA_ERAS.map((entry) => (
        <rect
          key={entry.range}
          x={x(entry.from)}
          y={bandY}
          width={Math.max(2, x(entry.to) - x(entry.from))}
          height={bandH}
          fill={entry.accent}
          opacity={era === entry ? 1 : 0.32}
        />
      ))}
      {span && (
        <g>
          <line
            x1={x(span.from)}
            y1={bandY - (compact ? 6 : 9)}
            x2={x(year)}
            y2={bandY - (compact ? 6 : 9)}
            stroke="#a8692a"
            strokeWidth={compact ? 2 : 2.5}
          />
          <line x1={x(span.from)} y1={bandY - 13} x2={x(span.from)} y2={bandY - 4} stroke="#a8692a" strokeWidth="1.5" />
          {!compact && (
            <text x={x(span.from)} y={bandY - 15} fontSize="10" fill="#14110d">
              {span.label}
            </text>
          )}
        </g>
      )}
      {!compact &&
        TIMELINE_YEARS.map((tick) => (
          <line key={tick} x1={x(tick)} y1={bandY + bandH + 2} x2={x(tick)} y2={bandY + bandH + 7} stroke="#6e675c" strokeWidth="1" />
        ))}
      <circle cx={x(year)} cy={bandY + bandH / 2} r={compact ? 4 : 5.5} fill="#f3f0e9" stroke="#14110d" strokeWidth="2" />
      {!compact && (
        <>
          <text x={pad} y={H - 8} fontSize="10" fill="#6e675c">
            {FIRST_YEAR}
          </text>
          <text x={W - pad} y={H - 8} fontSize="10" fill="#6e675c" textAnchor="end">
            {LAST_YEAR}
          </text>
          <text x={x(year)} y={H - 8} fontSize="10" fontWeight="600" fill="#14110d" textAnchor="middle">
            {year}
          </text>
        </>
      )}
    </svg>
  );

  if (compact) return svg;
  return (
    <>
      {svg}
      <p className="nv-note">
        {era ? `${year} sits in the ${era.name.toLowerCase()} era (${era.range}). ` : ''}
        Ticks mark the {TIMELINE_YEARS.length} milestones on the company wall.
      </p>
    </>
  );
}
