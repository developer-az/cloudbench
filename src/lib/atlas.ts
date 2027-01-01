export type AtlasViewId = 'world' | 'us' | 'midatlantic' | 'pacific';
export type AtlasProjection = 'equal-earth' | 'equirectangular';
export type AtlasKind =
  | 'hq'
  | 'office'
  | 'cloud-region'
  | 'model-origin'
  | 'measurement-vantage'
  | 'trial-proxy';
export type AtlasPrecision =
  | 'address'
  | 'campus'
  | 'city'
  | 'state'
  | 'country'
  | 'regional-display-point';
export type PriceDataset = 'market' | 'calculator';

export interface GeometrySource {
  name: string;
  url: string;
  sha256: string;
}

export interface AtlasViewGeometry {
  projection: AtlasProjection;
  viewBox: [number, number, number, number];
  centralMeridian?: number;
  window?: { lonMin: number; lonMax: number; latMin: number; latMax: number };
  /** Equirectangular only: x shrink (cos of the standard parallel) so a regional window keeps true shapes. */
  lonScale?: number;
  scale: number;
  translate: [number, number];
  land: string[];
  states?: string[];
}

export interface AtlasGeometry {
  projection: 'mixed';
  sources: GeometrySource[];
  views: Record<AtlasViewId, AtlasViewGeometry>;
}

export interface AtlasSource {
  id: string;
  label: string;
  url: string;
  accessedOn: string;
  supports: string;
}

export interface AtlasSite {
  id: string;
  label: string;
  operator: string;
  kind: AtlasKind;
  views: AtlasViewId[];
  lat: number;
  lon: number;
  precision: AtlasPrecision;
  claimSourceIds: string[];
  coordinateSourceId: string;
  publicAddress?: string;
  asOf?: string;
  datasetProvider?: 'AWS' | 'Azure' | 'GCP';
  regionKey?: string;
  priceDatasets?: PriceDataset[];
  note?: string;
}

export interface AtlasLink {
  id: string;
  kind: 'measurement' | 'reported-trial' | 'middle-mile' | 'subsea-corridor';
  from: string;
  to: string;
  endpointKey?: string;
  capacityGbps?: number;
  reportedDistanceKm?: number;
  sourceIds?: string[];
}

export interface AtlasData {
  retrievedAt: string;
  sources: AtlasSource[];
  sites: AtlasSite[];
  links: AtlasLink[];
}

export interface LatencyInput {
  measuredAt: string;
  vantage: string;
  method: string;
  samplesPerEndpoint: number;
  endpoints: Array<{
    provider: string;
    region: string;
    host: string;
    medianMs: number;
    p95Ms: number;
    samples: number;
  }>;
}

export interface MarketInput {
  entries: Array<{ provider: string; region: string }>;
}

export interface ComputeInput {
  entries: Array<{ provider: string; region: string }>;
}

export interface AtlasMeasurement {
  linkId: string;
  endpointKey: string;
  host: string;
  medianMs: number;
  p95Ms: number;
  samples: number;
}

export interface AtlasModel {
  data: AtlasData;
  geometry: AtlasGeometry;
  siteById: Map<string, AtlasSite>;
  linkById: Map<string, AtlasLink>;
  sourceById: Map<string, AtlasSource>;
  measurements: AtlasMeasurement[];
  measurementSnapshot: { measuredAt: string; vantage: string; method: string };
  marketBySite: Map<string, number>;
  calculatorBySite: Map<string, number>;
}

export interface AtlasConnectionPart {
  lonLat: Array<{ lon: number; lat: number }>;
  points: Array<{ x: number; y: number }>;
}

type LonLat = { lon: number; lat: number };

const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const RAD = Math.PI / 180;

const KINDS: AtlasKind[] = ['hq', 'office', 'cloud-region', 'model-origin', 'measurement-vantage', 'trial-proxy'];
const PRECISIONS: AtlasPrecision[] = ['address', 'campus', 'city', 'state', 'country', 'regional-display-point'];
const VIEW_IDS: AtlasViewId[] = ['world', 'us', 'midatlantic', 'pacific'];

const EXPECTED_MARKET: Record<string, number> = {
  'AWS:us-east-1': 870,
  'Azure:eastus': 1501,
  'GCP:us-central1': 315,
  'GCP:us-east1': 3,
};
const EXPECTED_CALCULATOR: Record<string, number> = {
  'AWS:us-east-1': 3,
  'Azure:eastus': 3,
  'GCP:us-east1': 3,
};

// Longitude relative to the central meridian, in [-180, 180]; ±180 stay as given so seam ends are observable.
function relativeLon(lon: number, centralMeridian: number): number {
  let d = lon - centralMeridian;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

// Equirectangular domain: a longitude already inside the window is kept, otherwise its ±360 copy that is.
function windowLon(lon: number, lonMin: number, lonMax: number): number {
  if (lon >= lonMin && lon <= lonMax) return lon;
  return lonMin + ((((lon - lonMin) % 360) + 360) % 360);
}

export function projectAtlasPoint(view: AtlasViewGeometry, lon: number, lat: number): { x: number; y: number } {
  const [tx, ty] = view.translate;
  if (view.projection === 'equirectangular') {
    const win = view.window!;
    return {
      x: tx + view.scale * (view.lonScale ?? 1) * (windowLon(lon, win.lonMin, win.lonMax) - win.lonMin),
      y: ty + view.scale * (win.latMax - lat),
    };
  }
  const theta = Math.asin((Math.sqrt(3) / 2) * Math.sin(lat * RAD));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const lam = relativeLon(lon, view.centralMeridian ?? 0) * RAD;
  const x = (2 * Math.sqrt(3) * lam * Math.cos(theta)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1));
  const y = theta * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return { x: tx + view.scale * x, y: ty - view.scale * y };
}

export function sitesInView(viewId: AtlasViewId, view: AtlasViewGeometry, sites: AtlasSite[]): AtlasSite[] {
  const [x0, y0, w, h] = view.viewBox;
  return sites.filter((site) => {
    if (!site.views.includes(viewId)) return false;
    const p = projectAtlasPoint(view, site.lon, site.lat);
    return p.x >= x0 && p.x <= x0 + w && p.y >= y0 && p.y <= y0 + h;
  });
}

function sampleGreatCircle(from: LonLat, to: LonLat, segments: number): LonLat[] {
  const φ1 = from.lat * RAD;
  const λ1 = from.lon * RAD;
  const φ2 = to.lat * RAD;
  const λ2 = to.lon * RAD;
  const sinΔ =
    Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2;
  const Δ = 2 * Math.atan2(Math.sqrt(sinΔ), Math.sqrt(Math.max(0, 1 - sinΔ)));
  if (Δ < 1e-12) return [from, to];
  const points: LonLat[] = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const a = Math.sin((1 - f) * Δ) / Math.sin(Δ);
    const b = Math.sin(f * Δ) / Math.sin(Δ);
    const x = a * Math.cos(φ1) * Math.cos(λ1) + b * Math.cos(φ2) * Math.cos(λ2);
    const y = a * Math.cos(φ1) * Math.sin(λ1) + b * Math.cos(φ2) * Math.sin(λ2);
    const z = a * Math.sin(φ1) + b * Math.sin(φ2);
    const φ = Math.atan2(z, Math.hypot(x, y));
    const λ = Math.atan2(y, x);
    points.push({ lat: φ / RAD, lon: λ / RAD });
  }
  return points;
}

function linkPathLonLat(from: LonLat, to: LonLat, greatCircle: boolean): LonLat[] {
  return greatCircle ? sampleGreatCircle(from, to, 48) : [from, to];
}

function mergeLonLatRuns(runs: LonLat[][]): LonLat[][] {
  const out: LonLat[][] = [];
  for (const run of runs) {
    if (run.length < 2) continue;
    const prev = out[out.length - 1];
    const last = prev?.at(-1);
    const first = run[0]!;
    if (prev && last && Math.abs(last.lon - first.lon) < 1e-9 && Math.abs(last.lat - first.lat) < 1e-9) {
      prev.push(...run.slice(1));
    } else {
      out.push([...run]);
    }
  }
  return out;
}

// Straight segment in lon/lat, cut at the seam before projection.
export function splitAtlasLonLat(view: AtlasViewGeometry, from: LonLat, to: LonLat): LonLat[][] {
  if (view.projection === 'equirectangular') {
    const { lonMin, lonMax } = view.window!;
    const a = { lon: windowLon(from.lon, lonMin, lonMax), lat: from.lat };
    const b = { lon: windowLon(to.lon, lonMin, lonMax), lat: to.lat };
    const span = b.lon - a.lon;
    let t0 = 0;
    let t1 = 1;
    if (span !== 0) {
      const ta = (lonMin - a.lon) / span;
      const tb = (lonMax - a.lon) / span;
      t0 = Math.max(0, Math.min(ta, tb));
      t1 = Math.min(1, Math.max(ta, tb));
    } else if (a.lon < lonMin || a.lon > lonMax) {
      return [];
    }
    if (t0 > t1) return [];
    const at = (t: number): LonLat => ({
      lon: a.lon + t * span,
      lat: a.lat + t * (b.lat - a.lat),
    });
    return [[t0 === 0 ? a : at(t0), t1 === 1 ? b : at(t1)]];
  }

  const cm = view.centralMeridian ?? 0;
  const d1 = relativeLon(from.lon, cm);
  const d2 = relativeLon(to.lon, cm);
  const a = { lon: d1 + cm, lat: from.lat };
  const b = { lon: d2 + cm, lat: to.lat };
  if (Math.abs(d2 - d1) <= 180) return [[a, b]];

  const wrapped = d1 > 0 ? d2 + 360 : d2 - 360;
  const seamRel = d1 > 0 ? 180 : -180;
  const span = wrapped - d1;
  // +180 and -180 are one meridian (the division below would be 0/0); draw it at both edges to keep both endpoints.
  if (Math.abs(span) < 1e-9) {
    return [
      [a, { lon: a.lon, lat: b.lat }],
      [{ lon: b.lon, lat: a.lat }, b],
    ];
  }
  const lat = from.lat + ((seamRel - d1) / span) * (to.lat - from.lat);
  return [
    [a, { lon: seamRel + cm, lat }],
    [{ lon: -seamRel + cm, lat }, b],
  ];
}

export function splitAtlasConnector(
  view: AtlasViewGeometry,
  from: LonLat,
  to: LonLat,
  options: { greatCircle?: boolean } = {},
): AtlasConnectionPart[] {
  const path = linkPathLonLat(from, to, options.greatCircle === true);
  const runs: LonLat[][] = [];
  for (let i = 0; i < path.length - 1; i++) {
    runs.push(...splitAtlasLonLat(view, path[i]!, path[i + 1]!));
  }
  return mergeLonLatRuns(runs).map((lonLat) => ({
    lonLat,
    points: lonLat.map((p) => projectAtlasPoint(view, p.lon, p.lat)),
  }));
}

export function atlasEvidenceConnector(viewId: AtlasViewId, view: AtlasViewGeometry, from: LonLat, to: LonLat, kind: AtlasLink['kind']) {
  // A TLS timing gives no cable path. On the world map, use a schematic seam-to-seam connector
  // instead of an almost polar great circle that flattens against the top of Equal Earth.
  return splitAtlasConnector(view, from, to, { greatCircle: viewId !== 'world' || kind !== 'measurement' });
}

export function graticuleLines(
  view: AtlasViewGeometry,
  stepDeg = 1,
): Array<{ axis: 'lon' | 'lat'; lonLat: LonLat[] }> {
  if (view.projection !== 'equirectangular' || !view.window) return [];
  const { lonMin, lonMax, latMin, latMax } = view.window;
  const lines: Array<{ axis: 'lon' | 'lat'; lonLat: LonLat[] }> = [];
  for (let lon = Math.ceil(lonMin / stepDeg) * stepDeg; lon <= lonMax; lon += stepDeg) {
    lines.push({
      axis: 'lon',
      lonLat: [
        { lon, lat: latMin },
        { lon, lat: latMax },
      ],
    });
  }
  for (let lat = Math.ceil(latMin / stepDeg) * stepDeg; lat <= latMax; lat += stepDeg) {
    lines.push({
      axis: 'lat',
      lonLat: [
        { lon: lonMin, lat },
        { lon: lonMax, lat },
      ],
    });
  }
  return lines;
}

function unique<T extends { id: string }>(items: T[], what: string): Map<string, T> {
  const map = new Map<string, T>();
  for (const item of items) {
    if (map.has(item.id)) throw new Error(`atlas: duplicate ${what} id "${item.id}"`);
    map.set(item.id, item);
  }
  return map;
}

function countByKey(entries: Array<{ provider: string; region: string }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const e of entries) {
    const key = `${e.provider}:${e.region}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function joinDataset(
  dataset: PriceDataset,
  sites: AtlasSite[],
  counts: Map<string, number>,
  expected: Record<string, number>,
  totalRows: number,
): Map<string, number> {
  const bySite = new Map<string, number>();
  const seen = new Set<string>();
  for (const site of sites) {
    if (!site.priceDatasets?.includes(dataset)) continue;
    const key = `${site.datasetProvider}:${site.regionKey}`;
    const want = expected[key];
    if (want === undefined) throw new Error(`atlas: ${dataset} site "${site.id}" has unexpected region ${key}`);
    const got = counts.get(key) ?? 0;
    if (got !== want) throw new Error(`atlas: ${dataset} ${key} (site "${site.id}") has ${got} rows, expected ${want}`);
    seen.add(key);
    bySite.set(site.id, got);
  }
  for (const key of Object.keys(expected)) {
    if (!seen.has(key)) throw new Error(`atlas: ${dataset} region ${key} has no tagged site`);
  }
  const total = Object.values(expected).reduce((sum, n) => sum + n, 0);
  if (total !== totalRows) throw new Error(`atlas: ${dataset} has ${totalRows} rows, expected ${total}`);
  return bySite;
}

export function buildAtlasModel(
  data: AtlasData,
  geometry: AtlasGeometry,
  latency: LatencyInput,
  market: MarketInput,
  compute: ComputeInput,
): AtlasModel {
  const sourceById = unique(data.sources, 'source');
  const siteById = unique(data.sites, 'site');
  const linkById = unique(data.links, 'link');

  const needSource = (id: string, owner: string) => {
    if (!sourceById.has(id)) throw new Error(`atlas: "${owner}" references unknown source "${id}"`);
  };

  for (const site of data.sites) {
    if (!KINDS.includes(site.kind)) throw new Error(`atlas: site "${site.id}" has bad kind "${site.kind}"`);
    if (!PRECISIONS.includes(site.precision)) {
      throw new Error(`atlas: site "${site.id}" has bad precision "${site.precision}"`);
    }
    if (!(site.lat >= -90 && site.lat <= 90 && site.lon >= -180 && site.lon <= 180)) {
      throw new Error(`atlas: site "${site.id}" has out-of-range coordinates`);
    }
    for (const view of site.views) {
      if (!VIEW_IDS.includes(view)) throw new Error(`atlas: site "${site.id}" has bad view "${view}"`);
    }
    if (site.kind === 'cloud-region' && !(site.datasetProvider && site.regionKey)) {
      throw new Error(`atlas: cloud-region "${site.id}" needs datasetProvider and regionKey`);
    }
    site.claimSourceIds.forEach((id) => needSource(id, site.id));
    needSource(site.coordinateSourceId, site.id);
  }

  const endpointKeys = new Set<string>();
  const measurements: AtlasMeasurement[] = [];
  for (const link of data.links) {
    if (!siteById.has(link.from) || !siteById.has(link.to)) {
      throw new Error(`atlas: link "${link.id}" has an unknown endpoint site`);
    }
    link.sourceIds?.forEach((id) => needSource(id, link.id));
    if (link.kind !== 'measurement') continue;
    const key = link.endpointKey;
    if (!key) throw new Error(`atlas: measurement link "${link.id}" has no endpointKey`);
    if (endpointKeys.has(key)) throw new Error(`atlas: endpointKey "${key}" used by more than one link`);
    endpointKeys.add(key);
    const dest = siteById.get(link.to)!;
    const destKey = dest.datasetProvider && dest.regionKey ? `${dest.datasetProvider}:${dest.regionKey}` : null;
    if (destKey !== key) {
      throw new Error(
        `atlas: measurement link "${link.id}" endpointKey "${key}" does not match destination "${link.to}" ("${destKey}")`,
      );
    }
    const hits = latency.endpoints.filter((e) => `${e.provider}:${e.region}` === key);
    if (hits.length !== 1) throw new Error(`atlas: link "${link.id}" endpoint ${key} matches ${hits.length} latency rows`);
    const e = hits[0]!;
    measurements.push({
      linkId: link.id,
      endpointKey: key,
      host: e.host,
      medianMs: e.medianMs,
      p95Ms: e.p95Ms,
      samples: e.samples,
    });
  }

  const marketBySite = joinDataset('market', data.sites, countByKey(market.entries), EXPECTED_MARKET, market.entries.length);
  const calculatorBySite = joinDataset(
    'calculator',
    data.sites,
    countByKey(compute.entries),
    EXPECTED_CALCULATOR,
    compute.entries.length,
  );

  return {
    data,
    geometry,
    siteById,
    linkById,
    sourceById,
    measurements,
    measurementSnapshot: { measuredAt: latency.measuredAt, vantage: latency.vantage, method: latency.method },
    marketBySite,
    calculatorBySite,
  };
}
