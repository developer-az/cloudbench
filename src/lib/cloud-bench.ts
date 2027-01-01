import type { ByteUnit, EgressTier, Provider } from '../types';
import rawData from '../data/cloud-benchmarks.json';
import { egressCost } from './estimate';
import { formatMonthly } from './money';

export type DataBasis =
  | 'measured'
  | 'published-spec'
  | 'published-price'
  | 'published-meta'
  | 'derived';

export interface BenchSource {
  id: string;
  label: string;
  url: string;
  publisher?: string;
  basis: DataBasis;
  retrievedAt: string;
  dataDate?: string;
  method: string;
  dateSourceId?: string;
}

export interface CloudRegion {
  id: string;
  provider: Provider;
  region: string;
  label: string;
  city: string;
  area: string;
  lat: number;
  lon: number;
  sourceId: string;
  coordSourceId: string;
}

export interface BenchCity {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  sourceId: string;
}

export interface LatencyRow {
  id: string;
  provider: Provider;
  fromRegion: string;
  toRegion: string;
  fromRegionId: string;
  toRegionId: string;
  rttMs: number;
  sourceId: string;
  sourceUrl: string;
  dataDate: string;
  retrievedAt: string;
  method: string;
  basis: DataBasis;
}

export interface NetworkSpec {
  baseline?: number;
  max: number;
  note: string;
}

export interface DiskSpec {
  baselineMbps?: number;
  maxMbps?: number;
  baselineMBps?: number;
  maxMBps?: number;
  baselineIops?: number;
  maxIops?: number;
  iops?: number;
  mbps?: number;
  burstIops?: number;
  burstMbps?: number;
  note?: string;
}

export interface InstanceSpecs {
  basis: DataBasis;
  sourceId: string;
  sourceUrl: string;
  retrievedAt: string;
  processor?: string;
  networkGbps: NetworkSpec;
  ebs?: DiskSpec;
  notes?: string;
}

export interface BenchInstance {
  id: string;
  provider: Provider;
  region: string;
  instance: string;
  vcpu: number;
  memoryGb: number;
  hourlyNanoUsd: number;
  priceSourceId: string;
  priceSourceUrl: string;
  priceSourceRetrievedAt: string;
  providerPriceSourceId: string;
  specs: InstanceSpecs;
}

export interface Benchmark {
  id: string;
  instanceId: string;
  provider: Provider;
  instance: string;
  suite: string;
  singleCore: number;
  multiCore: number;
  stdSingle?: number;
  stdMulti?: number;
  sampleCount?: number;
  basis: DataBasis;
  sourceId: string;
  sourceUrl: string;
  dataDate: string;
  retrievedAt: string;
  method: string;
  note?: string;
}

export interface EgressBenchRow {
  provider: Provider;
  unit: ByteUnit;
  freeUnits: number;
  tiers: EgressTier[];
  sourceId: string;
  sourceUrl: string;
  retrievedAt: string;
  method: string;
  providerSourceId: string;
  providerSourceUrl: string;
}

export interface ManagedPostgresBenchRow {
  provider: Provider;
  sku: string;
  hourlyNanoUsd: number;
  storagePerGbMonthNanoUsd: number;
  sourceId: string;
  sourceUrl: string;
  retrievedAt: string;
  method: string;
  providerSourceId: string;
  providerSourceUrl: string;
}

export interface LiveEndpointBench {
  regionId: string;
  provider: Provider;
  region: string;
  host: string;
  port: number;
  samples: number;
  medianMs: number;
  p95Ms: number;
  minMs: number;
  maxMs: number;
  values: number[];
  basis?: DataBasis;
  sourceId?: string;
  sourceUrl?: string;
  dataDate?: string;
  retrievedAt?: string;
  method?: string;
}

export interface LiveSnapshot {
  measuredAt: string;
  vantage: {
    kind: string;
    label: string;
    location: string;
    note: string;
  };
  method: string;
  samplesPerEndpoint: number;
  sourceId: string;
  sourceUrl: string;
  dataDate: string;
  retrievedAt: string;
  endpoints: LiveEndpointBench[];
}

export interface CloudBenchData {
  schemaVersion: number;
  title: string;
  retrievedAt: string;
  methodology: string;
  sources: Record<string, BenchSource>;
  regions: CloudRegion[];
  cities: BenchCity[];
  latency: LatencyRow[];
  instances: BenchInstance[];
  benchmarks: Benchmark[];
  egress: EgressBenchRow[];
  managedPostgres: ManagedPostgresBenchRow[];
  live: LiveSnapshot;
}

export const CLOUD_BENCH: CloudBenchData = rawData as unknown as CloudBenchData;

export const PROVIDERS: readonly Provider[] = ['AWS', 'Azure', 'GCP'];

function providerRank(provider: Provider): number {
  const index = PROVIDERS.indexOf(provider);
  return index === -1 ? PROVIDERS.length : index;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function normalizeQuery(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function roundTo(value: number, digits: number): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return rounded === 0 ? 0 : rounded;
}

function nonNegative(value: number | undefined, fallback: number, max = 1_000_000_000): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(0, value));
}

function normalizeLimit(limit: number | undefined, fallback: number): number {
  if (limit === undefined || !Number.isFinite(limit)) return Math.max(0, Math.floor(fallback));
  return Math.min(1000, Math.max(0, Math.floor(limit)));
}

/** Exact nano-USD to a plain decimal dollar string, without float rounding. */
export function formatUsdNano(nano: number): string {
  if (!Number.isFinite(nano)) return '$0';
  const sign = nano < 0 ? '-' : '';
  const abs = Math.round(Math.abs(nano));
  const whole = Math.floor(abs / 1e9);
  const frac = String(abs % 1e9)
    .padStart(9, '0')
    .replace(/0+$/, '');
  return `${sign}$${whole}${frac ? `.${frac}` : ''}`;
}

// ---------- City, region and source lookups ----------

export function lookupCity(query: string, data: CloudBenchData = CLOUD_BENCH): BenchCity | undefined {
  const q = normalizeQuery(query);
  if (!q) return undefined;
  return data.cities.find(
    (city) => normalizeQuery(city.id) === q || normalizeQuery(city.name) === q,
  );
}

export function getRegionById(id: string, data: CloudBenchData = CLOUD_BENCH): CloudRegion | undefined {
  const q = normalizeQuery(id);
  if (!q) return undefined;
  return data.regions.find((region) => region.id.toLowerCase() === q);
}

export function getRegion(
  provider: Provider,
  region: string,
  data: CloudBenchData = CLOUD_BENCH,
): CloudRegion | undefined {
  const code = normalizeQuery(region);
  if (!code) return undefined;
  return data.regions.find(
    (row) => row.provider === provider && row.region.toLowerCase() === code,
  );
}

/**
 * Accepts a full region id ("aws-us-east-1"), "AWS:us-east-1", "AWS us-east-1", a unique
 * provider region code ("us-east-1", "eastus", "europe-west1"), or a unique display label.
 */
export function findRegion(query: string, data: CloudBenchData = CLOUD_BENCH): CloudRegion | undefined {
  const q = normalizeQuery(query);
  if (!q) return undefined;

  const byId = getRegionById(q, data);
  if (byId) return byId;

  const colon = q.indexOf(':');
  if (colon > 0) {
    const providerRaw = q.slice(0, colon).trim();
    const code = q.slice(colon + 1).trim();
    const provider = PROVIDERS.find((p) => p.toLowerCase() === providerRaw);
    return provider ? getRegion(provider, code, data) : undefined;
  }

  const parts = q.split(' ');
  if (parts.length === 2 && parts[0] && parts[1]) {
    const provider = PROVIDERS.find((p) => p.toLowerCase() === parts[0]);
    if (provider) return getRegion(provider, parts[1], data);
  }

  const byCode = data.regions.filter((row) => row.region.toLowerCase() === q);
  if (byCode.length === 1) return byCode[0];

  const byLabel = data.regions.filter((row) => normalizeQuery(row.label) === q);
  if (byLabel.length === 1) return byLabel[0];

  return undefined;
}

export function regionsByProvider(
  provider: Provider,
  data: CloudBenchData = CLOUD_BENCH,
): CloudRegion[] {
  return data.regions.filter((region) => region.provider === provider);
}

export function getSource(id: string, data: CloudBenchData = CLOUD_BENCH): BenchSource | undefined {
  return data.sources[id];
}

export function lookupLive(
  provider: Provider,
  region: string,
  data: CloudBenchData = CLOUD_BENCH,
): LiveEndpointBench | undefined {
  const code = normalizeQuery(region);
  return data.live.endpoints.find(
    (endpoint) => endpoint.provider === provider && endpoint.region.toLowerCase() === code,
  );
}

// ---------- Distance and nearest regions ----------

export interface GeoPoint {
  lat: number;
  lon: number;
}

export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  if (![a.lat, a.lon, b.lat, b.lon].every((value) => Number.isFinite(value))) return Number.NaN;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

export interface RegionDistance {
  region: CloudRegion;
  distanceKm: number;
  live?: LiveEndpointBench;
}

export interface NearestRegionsOptions {
  provider?: Provider;
  limit?: number;
  includeLive?: boolean;
  data?: CloudBenchData;
}

export function nearestRegions(
  point: GeoPoint,
  options: NearestRegionsOptions = {},
): RegionDistance[] {
  const data = options.data ?? CLOUD_BENCH;
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lon)) return [];

  const scored: { region: CloudRegion; rawKm: number; live?: LiveEndpointBench }[] = [];
  for (const region of data.regions) {
    if (options.provider && region.provider !== options.provider) continue;
    const rawKm = haversineKm(point, region);
    if (!Number.isFinite(rawKm)) continue;
    const live = options.includeLive === false ? undefined : lookupLive(region.provider, region.region, data);
    scored.push(live ? { region, rawKm, live } : { region, rawKm });
  }

  scored.sort(
    (a, b) =>
      a.rawKm - b.rawKm ||
      providerRank(a.region.provider) - providerRank(b.region.provider) ||
      compareStrings(a.region.region, b.region.region),
  );

  const limit = normalizeLimit(options.limit, scored.length);
  return scored.slice(0, limit).map(({ region, rawKm, live }) => {
    const row: RegionDistance = { region, distanceKm: roundTo(rawKm, 1) };
    if (live) row.live = live;
    return row;
  });
}

// ---------- Instance, benchmark and latency lookups ----------

export function getInstance(
  query: string,
  data: CloudBenchData = CLOUD_BENCH,
): BenchInstance | undefined {
  const q = normalizeQuery(query);
  if (!q) return undefined;

  const byId = data.instances.find((instance) => instance.id.toLowerCase() === q);
  if (byId) return byId;

  const colon = q.indexOf(':');
  if (colon > 0) {
    const providerRaw = q.slice(0, colon).trim();
    const name = q.slice(colon + 1).trim();
    const provider = PROVIDERS.find((p) => p.toLowerCase() === providerRaw);
    return provider
      ? data.instances.find(
          (instance) => instance.provider === provider && instance.instance.toLowerCase() === name,
        )
      : undefined;
  }

  const parts = q.split(' ');
  if (parts.length === 2 && parts[0] && parts[1]) {
    const provider = PROVIDERS.find((p) => p.toLowerCase() === parts[0]);
    if (provider) {
      return data.instances.find(
        (instance) => instance.provider === provider && instance.instance.toLowerCase() === parts[1],
      );
    }
  }

  const byName = data.instances.filter((instance) => instance.instance.toLowerCase() === q);
  return byName.length === 1 ? byName[0] : undefined;
}

export function lookupBenchmark(
  id: string,
  data: CloudBenchData = CLOUD_BENCH,
): Benchmark | undefined {
  const q = normalizeQuery(id);
  return data.benchmarks.find((benchmark) => benchmark.id.toLowerCase() === q);
}

export function lookupBenchmarks(
  instanceQuery: string,
  data: CloudBenchData = CLOUD_BENCH,
): Benchmark[] {
  const instance = getInstance(instanceQuery, data);
  if (instance) return data.benchmarks.filter((benchmark) => benchmark.instanceId === instance.id);
  const q = normalizeQuery(instanceQuery);
  return data.benchmarks.filter((benchmark) => benchmark.instanceId.toLowerCase() === q);
}

export function latencyRowsFrom(
  regionQuery: string,
  data: CloudBenchData = CLOUD_BENCH,
): LatencyRow[] {
  const region = findRegion(regionQuery, data);
  if (!region) return [];
  return data.latency.filter((row) => row.fromRegionId === region.id);
}

export function lookupLatency(
  fromQuery: string,
  toQuery: string,
  data: CloudBenchData = CLOUD_BENCH,
): LatencyRow | undefined {
  const from = findRegion(fromQuery, data);
  const to = findRegion(toQuery, data);
  if (!from || !to) return undefined;
  return data.latency.find((row) => row.fromRegionId === from.id && row.toRegionId === to.id);
}

export function managedPostgresMonthlyNanoUsd(
  row: ManagedPostgresBenchRow,
  usage: { hoursPerMonth: number; storageGb: number },
): number {
  const hours = nonNegative(usage.hoursPerMonth, 730, 1_000_000);
  const storageGb = nonNegative(usage.storageGb, 100);
  const total = row.hourlyNanoUsd * hours + row.storagePerGbMonthNanoUsd * storageGb;
  return Number.isFinite(total) ? Math.round(total) : 0;
}

// ---------- Data gaps ----------

export const USE_CASE_IDS = [
  'web-app',
  'game-server',
  'postgres-replica',
  'cpu-batch',
  'ai-parallel',
  'egress-video',
] as const;

export type UseCase = (typeof USE_CASE_IDS)[number];

export const USE_CASES: { id: UseCase; title: string; question: string }[] = [
  {
    id: 'web-app',
    title: 'Web app near a city',
    question: 'Which provider region is nearest to a city, with a single-vantage live handshake for context?',
  },
  {
    id: 'game-server',
    title: 'Game server near players',
    question: 'Which regions have the shortest straight-line distance to a city?',
  },
  {
    id: 'postgres-replica',
    title: 'PostgreSQL replica in another region',
    question: 'Which measured replica destination has the lowest directional latency from a source region?',
  },
  {
    id: 'cpu-batch',
    title: 'CPU batch work',
    question: 'Which benchmarked instance gives the most measured Geekbench 6 multi-core throughput per dollar?',
  },
  {
    id: 'ai-parallel',
    title: 'AI / parallel compute (CPU proxy)',
    question: 'Without GPU data, which benchmarked instance gives the most parallel CPU throughput per dollar?',
  },
  {
    id: 'egress-video',
    title: 'Video / API egress-heavy service',
    question: 'Which provider is cheapest for monthly internet egress plus a small instance?',
  },
];

export interface DataGap {
  id: string;
  text: string;
  useCases: UseCase[];
}

export function dataGaps(data: CloudBenchData = CLOUD_BENCH): DataGap[] {
  return [
    {
      id: 'gcp-inter-region-latency-missing',
      useCases: ['postgres-replica'],
      text: 'No public GCP inter-region RTT matrix was fetched; GCP replica destinations are omitted rather than estimated.',
    },
    {
      id: 'cross-cloud-latency-missing',
      useCases: ['postgres-replica'],
      text: 'No cross-cloud (AWS/Azure/GCP) region-to-region RTT data was fetched; cross-provider replica latency is not ranked.',
    },
    {
      id: 'city-cloud-rtt-missing',
      useCases: ['web-app', 'game-server'],
      text: 'No city-to-cloud RTT dataset was found; placement ranks approximate straight-line distance and reports a single-vantage TLS handshake where available, not a city-to-cloud round-trip time.',
    },
    {
      id: 'benchmark-coverage-missing',
      useCases: ['cpu-batch', 'ai-parallel'],
      text: 'Azure Dsv5-series and GCP E2 instances have prices and published specs but no verified per-instance Geekbench 6 result, so their benchmark fields are omitted rather than estimated.',
    },
    {
      id: 'gpu-data-missing',
      useCases: ['ai-parallel'],
      text: 'No GPU instance prices or GPU benchmarks were fetched; the AI/parallel-compute recommendation ranks measured Geekbench 6 CPU multi-core throughput per dollar as a proxy only, not GPU training performance.',
    },
    {
      id: 'disk-measurements-missing',
      useCases: ['postgres-replica', 'cpu-batch', 'ai-parallel'],
      text: 'No independent measured disk IOPS/MB/s benchmark was fetched; instance disk figures are provider-published limits, and GCP per-instance disk limits are omitted because Google publishes per-disk-type limits.',
    },
    {
      id: 'benchmark-age-and-memory',
      useCases: ['cpu-batch', 'ai-parallel'],
      text: 'The cross-provider Cloud Mercato Geekbench 6 study was published 2023-12-19 and does not state test dates or regions; its GCP c3d-highcpu-8 has 16 GB RAM versus 32 GB on the AWS m7i.2xlarge and Azure Standard_D8as_v5.',
    },
    {
      id: 'price-scope-single-region',
      useCases: ['postgres-replica', 'cpu-batch', 'ai-parallel', 'egress-video'],
      text: 'Prices are one-region US list prices per provider (AWS us-east-1, Azure eastus, GCP us-east1/us-central1), on-demand Linux, excluding discounts, storage unless stated, requests, replication transfer and support; other regions may differ.',
    },
    {
      id: 'egress-scope',
      useCases: ['egress-video'],
      text: 'Egress costs use the repository bill.json internet egress tiers (one US region per provider) and exclude storage, requests, compute beyond the smallest listed instance, discounts and support; no measured throughput test was run.',
    },
    {
      id: 'live-single-vantage',
      useCases: ['web-app', 'game-server'],
      text: `The live handshake snapshot is measured from one vantage point (${data.live.vantage.label}); regional provider hostnames may terminate TLS at an edge/anycast point, so it is not a global or region-to-region latency benchmark.`,
    },
    {
      id: 'coordinates-approximate',
      useCases: ['web-app', 'game-server'],
      text: 'Cloud region coordinates are approximate metro/data-center points for straight-line proximity ranking only, not provider campus addresses; treat distances as approximate.',
    },
  ];
}

export const DATA_GAPS: DataGap[] = dataGaps(CLOUD_BENCH);

// ---------- Recommender ----------

export interface RecommendationInput {
  useCase: UseCase;
  /** City id ("columbia-md") or city name ("Columbia, MD"). Defaults to columbia-md for placement cases. */
  cityId?: string;
  /** Optional custom coordinates; when either lat or lon is given both must be finite numbers. */
  lat?: number;
  lon?: number;
  /** Source region for postgres-replica (id, "AWS:us-east-1", or unique code). Defaults to aws-us-east-1. */
  fromRegionId?: string;
  /** Optional fixed destination region for postgres-replica; omit to rank all measured destinations. */
  toRegionId?: string;
  /** Monthly internet egress in decimal GB for egress-video. Defaults to 10000. */
  egressGb?: number;
  /** Provisioned storage in GB for postgres-replica managed PostgreSQL. Defaults to 100. */
  storageGb?: number;
  /** Hours per month for monthly cost figures. Defaults to 730. */
  hoursPerMonth?: number;
  /** Maximum number of options returned. */
  limit?: number;
}

export interface RecommendationOption {
  rank: number;
  provider: Provider;
  score: number;
  scoreUnit: string;
  regionId?: string;
  region?: string;
  regionLabel?: string;
  instanceId?: string;
  instance?: string;
  benchmarkId?: string;
  distanceKm?: number;
  liveMedianMs?: number;
  liveP95Ms?: number;
  rttMs?: number;
  reverseRttMs?: number;
  hourlyNanoUsd?: number;
  computeMonthlyNanoUsd?: number;
  egressMonthlyNanoUsd?: number;
  monthlyNanoUsd?: number;
  metrics: Record<string, number | string | null>;
  reason: string;
  caveats: string[];
  sourceIds: string[];
}

export interface RecommendationContext {
  cityId?: string;
  place?: string;
  lat?: number;
  lon?: number;
  fromRegionId?: string;
  toRegionId?: string;
  egressGb?: number;
  storageGb?: number;
  hoursPerMonth?: number;
  limit?: number;
}

export interface Recommendation {
  useCase: UseCase;
  title: string;
  summary: string;
  input: RecommendationContext;
  winner: RecommendationOption | null;
  options: RecommendationOption[];
  gaps: string[];
  caveats: string[];
  sourceIds: string[];
}

type OptionDraft = Omit<RecommendationOption, 'rank'>;

interface BuiltRecommendation {
  title: string;
  summary: string;
  options: OptionDraft[];
  gaps: string[];
  caveats: string[];
  context: RecommendationContext;
}

interface ResolvedPlace {
  label: string;
  lat: number;
  lon: number;
  cityId?: string;
}

function resolvePlace(
  input: RecommendationInput,
  data: CloudBenchData,
): { place?: ResolvedPlace; error?: string } {
  const hasLat = input.lat !== undefined;
  const hasLon = input.lon !== undefined;
  if (hasLat || hasLon) {
    if (
      typeof input.lat === 'number' &&
      typeof input.lon === 'number' &&
      Number.isFinite(input.lat) &&
      Number.isFinite(input.lon)
    ) {
      return {
        place: {
          label: `${roundTo(input.lat, 2)}, ${roundTo(input.lon, 2)}`,
          lat: input.lat,
          lon: input.lon,
        },
      };
    }
    return { error: 'Latitude/longitude must both be finite numbers; no placement recommended.' };
  }

  const query = input.cityId ?? 'columbia-md';
  const city = lookupCity(query, data);
  if (!city) {
    return {
      error: `City "${query}" is not in the city catalog (${data.cities.length} cities). Pass a known city id/name or lat/lon coordinates.`,
    };
  }
  return {
    place: { label: city.name, lat: city.lat, lon: city.lon, cityId: city.id },
  };
}

function buildPlaceRecommendation(
  useCase: 'web-app' | 'game-server',
  input: RecommendationInput,
  data: CloudBenchData,
): BuiltRecommendation {
  const isWeb = useCase === 'web-app';
  const title = isWeb ? 'Web app near a city' : 'Game server near players';
  const { place, error } = resolvePlace(input, data);

  if (!place) {
    const limit = normalizeLimit(input.limit, isWeb ? PROVIDERS.length : 5);
    return {
      title,
      summary: error ?? 'No place resolved; no placement recommended.',
      options: [],
      gaps: [error ?? 'No place resolved.'],
      caveats: [],
      context: {
        ...(input.cityId !== undefined ? { cityId: input.cityId } : {}),
        ...(typeof input.lat === 'number' && Number.isFinite(input.lat) ? { lat: input.lat } : {}),
        ...(typeof input.lon === 'number' && Number.isFinite(input.lon) ? { lon: input.lon } : {}),
        limit,
      },
    };
  }

  const context: RecommendationContext = {
    ...(place.cityId ? { cityId: place.cityId } : {}),
    place: place.label,
    lat: place.lat,
    lon: place.lon,
  };

  if (isWeb) {
    const limit = normalizeLimit(input.limit, PROVIDERS.length);
    context.limit = limit;
    const drafts: OptionDraft[] = [];

    for (const provider of PROVIDERS) {
      const nearest = nearestRegions(place, { provider, limit: 1, data })[0];
      if (!nearest) continue;
      const { region, distanceKm, live } = nearest;
      const reasonParts = [
        `${region.provider} ${region.region} (${region.label}) is the nearest ${provider} region to ${place.label}: ${distanceKm.toFixed(1)} km straight-line on approximate coordinates.`,
      ];
      if (live) {
        reasonParts.push(
          `Live TLS handshake from the ${data.live.vantage.label}: ${live.medianMs} ms median, ${live.p95Ms} ms p95 over ${live.samples} samples (single vantage, not a city-to-cloud RTT).`,
        );
      } else {
        reasonParts.push('No live handshake sample for this region in the single-vantage snapshot.');
      }
      const caveats = [
        'Distance is straight-line between approximate metro points, not measured network latency.',
      ];
      if (live) {
        caveats.push(
          'Live handshake is from one vantage point; provider regional hostnames may terminate TLS at an edge/anycast point.',
        );
      }
      drafts.push({
        provider: region.provider,
        score: distanceKm,
        scoreUnit: 'km straight-line',
        regionId: region.id,
        region: region.region,
        regionLabel: region.label,
        distanceKm,
        ...(live ? { liveMedianMs: live.medianMs, liveP95Ms: live.p95Ms } : {}),
        metrics: {
          distanceKm,
          ...(live
            ? { liveMedianMs: live.medianMs, liveP95Ms: live.p95Ms, liveSamples: live.samples }
            : {}),
        },
        reason: reasonParts.join(' '),
        caveats,
        sourceIds: unique([
          region.sourceId,
          region.coordSourceId,
          ...(live ? [data.live.sourceId] : []),
        ]),
      });
    }

    const options = drafts
      .sort(
        (a, b) =>
          a.score - b.score ||
          providerRank(a.provider) - providerRank(b.provider) ||
          compareStrings(a.regionId ?? '', b.regionId ?? ''),
      )
      .slice(0, limit);

    const winner = options[0];
    const summary = winner
      ? `${winner.provider} ${winner.region} (${winner.regionLabel}) is nearest to ${place.label}: ${winner.score.toFixed(1)} km straight-line${winner.liveMedianMs !== undefined ? `; live TLS handshake median ${winner.liveMedianMs} ms from one vantage point (${data.live.vantage.label.split(' — ')[0]})` : ''}.`
      : `No region option returned for ${place.label}.`;

    return {
      title,
      summary,
      options,
      gaps: [],
      caveats: [
        'One nearest region per provider; ranking uses approximate straight-line distance and a single-vantage live handshake snapshot for context only.',
      ],
      context,
    };
  }

  const limit = normalizeLimit(input.limit, 5);
  context.limit = limit;
  const nearest = nearestRegions(place, { limit, data });
  const drafts: OptionDraft[] = nearest.map(({ region, distanceKm, live }) => {
    const reasonParts = [
      `${region.provider} ${region.region} (${region.label}) is ${distanceKm.toFixed(1)} km straight-line from ${place.label} on approximate coordinates.`,
    ];
    if (live) {
      reasonParts.push(
        `Live TLS handshake from the ${data.live.vantage.label}: ${live.medianMs} ms median, ${live.p95Ms} ms p95 over ${live.samples} samples.`,
      );
    } else {
      reasonParts.push('No live handshake sample for this region in the single-vantage snapshot.');
    }
    const caveats = [
      'Distance is straight-line between approximate metro points, not measured network latency.',
    ];
    if (live) {
      caveats.push(
        'Live handshake is from one vantage point; provider regional hostnames may terminate TLS at an edge/anycast point.',
      );
    }
    return {
      provider: region.provider,
      score: distanceKm,
      scoreUnit: 'km straight-line',
      regionId: region.id,
      region: region.region,
      regionLabel: region.label,
      distanceKm,
      ...(live ? { liveMedianMs: live.medianMs, liveP95Ms: live.p95Ms } : {}),
      metrics: {
        distanceKm,
        ...(live
          ? { liveMedianMs: live.medianMs, liveP95Ms: live.p95Ms, liveSamples: live.samples }
          : {}),
      },
      reason: reasonParts.join(' '),
      caveats,
      sourceIds: unique([
        region.sourceId,
        region.coordSourceId,
        ...(live ? [data.live.sourceId] : []),
      ]),
    };
  });

  const winner = drafts[0];
  const summary = winner
    ? `${winner.provider} ${winner.region} (${winner.regionLabel}) is closest to ${place.label}: ${winner.score.toFixed(1)} km straight-line${winner.liveMedianMs !== undefined ? `; live TLS handshake median ${winner.liveMedianMs} ms / p95 ${winner.liveP95Ms} ms from one vantage point (${data.live.vantage.label.split(' — ')[0]})` : ''}.`
    : `No regions within limit returned for ${place.label}.`;

  return {
    title,
    summary,
    options: drafts,
    gaps: [],
    caveats: [
      'Regions are ranked by approximate straight-line distance; check p95 live handshake where available for jitter context. Missing regions in the live snapshot are not estimated.',
    ],
    context,
  };
}

function buildPostgresRecommendation(
  input: RecommendationInput,
  data: CloudBenchData,
): BuiltRecommendation {
  const title = 'PostgreSQL replica in another region';
  const fromQuery = input.fromRegionId ?? 'aws-us-east-1';
  const hours = nonNegative(input.hoursPerMonth, 730, 1_000_000);
  const storageGb = nonNegative(input.storageGb, 100);
  const limit = normalizeLimit(input.limit, 5);
  const context: RecommendationContext = {
    fromRegionId: fromQuery,
    ...(input.toRegionId !== undefined ? { toRegionId: input.toRegionId } : {}),
    hoursPerMonth: hours,
    storageGb,
    limit,
  };

  const sourceRegion = findRegion(fromQuery, data);
  if (!sourceRegion) {
    return {
      title,
      summary: `Source region "${fromQuery}" was not found in the region catalog.`,
      options: [],
      gaps: [`Source region "${fromQuery}" was not found in the region catalog.`],
      caveats: [],
      context,
    };
  }
  context.fromRegionId = sourceRegion.id;

  const gaps: string[] = [];
  let rows: LatencyRow[] = [];

  if (input.toRegionId !== undefined) {
    const dest = findRegion(input.toRegionId, data);
    if (!dest) {
      gaps.push(`Destination region "${input.toRegionId}" was not found in the region catalog.`);
    } else {
      context.toRegionId = dest.id;
      const row = data.latency.find(
        (item) => item.fromRegionId === sourceRegion.id && item.toRegionId === dest.id,
      );
      if (row) {
        rows = [row];
      } else {
        const why =
          dest.provider !== sourceRegion.provider
            ? 'cross-cloud region-to-region latency was not fetched'
            : sourceRegion.provider === 'GCP'
              ? 'no public GCP inter-region RTT data was fetched'
              : 'this pair was not in the fetched dataset';
        gaps.push(
          `No measured latency row from ${sourceRegion.id} to ${dest.id}: ${why}. Destination omitted rather than estimated.`,
        );
      }
    }
  } else {
    rows = data.latency.filter(
      (row) => row.fromRegionId === sourceRegion.id && row.toRegionId !== sourceRegion.id,
    );
    if (rows.length === 0) {
      const why =
        sourceRegion.provider === 'GCP'
          ? 'No public GCP inter-region RTT matrix was fetched'
          : `No measured latency rows leave ${sourceRegion.id} in the dataset`;
      gaps.push(`${why}; no replica destination is recommended rather than guessing.`);
    }
  }

  rows.sort((a, b) => a.rttMs - b.rttMs || compareStrings(a.toRegionId, b.toRegionId));

  const drafts: OptionDraft[] = [];
  for (const row of rows.slice(0, limit)) {
    const dest = getRegionById(row.toRegionId, data);
    if (!dest) continue;
    if (!Number.isFinite(row.rttMs) || row.rttMs <= 0) continue;

    const latencySource = data.sources[row.sourceId];
    const postgres = data.managedPostgres.find((price) => price.provider === row.provider);
    const reverse = data.latency.find(
      (item) => item.fromRegionId === row.toRegionId && item.toRegionId === row.fromRegionId,
    );

    const reasonParts = [
      `${row.provider} ${row.toRegion} (${dest.label}) is ${row.rttMs} ms directional P50 from ${row.fromRegion} to ${row.toRegion} per ${latencySource ? latencySource.label : row.sourceId} (data date ${row.dataDate}).`,
    ];
    if (reverse) {
      reasonParts.push(
        `Reverse direction ${row.toRegion} to ${row.fromRegion} is ${reverse.rttMs} ms.`,
      );
    }

    const sourceIds = [row.sourceId, dest.sourceId, dest.coordSourceId];
    const caveats = [
      `Directional ${row.fromRegion} → ${row.toRegion} latency; ${row.method}`,
      'Cross-region replication transfer/egress fees are not included because those prices were not fetched.',
    ];
    const metrics: Record<string, number | string | null> = {
      rttMs: row.rttMs,
      fromRegion: row.fromRegion,
      toRegion: row.toRegion,
      dataDate: row.dataDate,
    };
    if (reverse) metrics.reverseRttMs = reverse.rttMs;

    let monthlyNanoUsd: number | undefined;
    if (postgres) {
      monthlyNanoUsd = managedPostgresMonthlyNanoUsd(postgres, {
        hoursPerMonth: hours,
        storageGb,
      });
      reasonParts.push(
        `Managed PostgreSQL ${postgres.sku}: ${formatUsdNano(postgres.hourlyNanoUsd)}/hr × ${hours} h + ${formatUsdNano(postgres.storagePerGbMonthNanoUsd)}/GB-month × ${storageGb} GB = ${formatMonthly(monthlyNanoUsd)}/mo.`,
      );
      sourceIds.push(postgres.sourceId, postgres.providerSourceId);
      caveats.push(
        'Managed PostgreSQL price is one-region US on-demand list price (compute hours + storage); backups, replication transfer and support are excluded.',
      );
      metrics.managedPostgresMonthlyNanoUsd = monthlyNanoUsd;
    } else {
      caveats.push('No managed PostgreSQL price was found for this provider.');
    }

    drafts.push({
      provider: row.provider,
      score: row.rttMs,
      scoreUnit: 'ms P50 (directional)',
      regionId: dest.id,
      region: dest.region,
      regionLabel: dest.label,
      rttMs: row.rttMs,
      ...(reverse ? { reverseRttMs: reverse.rttMs } : {}),
      ...(monthlyNanoUsd !== undefined ? { monthlyNanoUsd } : {}),
      metrics,
      reason: reasonParts.join(' '),
      caveats,
      sourceIds: unique(sourceIds),
    });
  }

  const winner = drafts[0];
  const summary = winner
    ? `${winner.provider} ${winner.region} (${winner.regionLabel}) is the lowest measured directional latency from ${sourceRegion.region}: ${winner.rttMs} ms P50${winner.monthlyNanoUsd !== undefined ? `; managed PostgreSQL ${formatMonthly(winner.monthlyNanoUsd)}/mo` : ''}.`
    : `No measured replica destination returned for ${sourceRegion.provider} ${sourceRegion.region}.`;

  return {
    title,
    summary,
    options: drafts,
    gaps,
    caveats: [
      'Ranking uses only measured same-provider inter-region latency rows in the dataset; missing routes are omitted, not estimated.',
    ],
    context,
  };
}

function buildComputeRecommendation(
  useCase: 'cpu-batch' | 'ai-parallel',
  input: RecommendationInput,
  data: CloudBenchData,
): BuiltRecommendation {
  const isBatch = useCase === 'cpu-batch';
  const title = isBatch ? 'CPU batch work' : 'AI / parallel compute (CPU proxy; GPU data missing)';
  const hours = nonNegative(input.hoursPerMonth, 730, 1_000_000);
  const limit = normalizeLimit(input.limit, 10);
  const context: RecommendationContext = { hoursPerMonth: hours, limit };
  const scored: { draft: OptionDraft; rawScore: number }[] = [];

  for (const instance of data.instances) {
    const hourlyUsd = instance.hourlyNanoUsd / 1e9;
    if (!Number.isFinite(hourlyUsd) || hourlyUsd <= 0) continue;

    const benchmarks = data.benchmarks.filter(
      (benchmark) =>
        benchmark.instanceId === instance.id &&
        benchmark.suite === 'Geekbench 6' &&
        Number.isFinite(benchmark.multiCore) &&
        benchmark.multiCore > 0 &&
        Number.isFinite(benchmark.singleCore),
    );
    if (benchmarks.length === 0) continue;

    const bench = [...benchmarks].sort(
      (a, b) =>
        b.multiCore - a.multiCore ||
        b.singleCore - a.singleCore ||
        compareStrings(a.id, b.id),
    )[0]!;

    const rawScore = bench.multiCore / hourlyUsd;
    if (!Number.isFinite(rawScore)) continue;
    const score = roundTo(rawScore, 1);
    const monthly = Math.round(instance.hourlyNanoUsd * hours);
    const benchSource = data.sources[bench.sourceId];
    const isStudy = bench.sourceId === 'cloudmercato-ovh-bench-gb6';

    const caveats: string[] = [];
    if (isStudy) {
      caveats.push(
        `Cloud Mercato Geekbench 6 mean of repeated runs published ${bench.dataDate}${bench.stdMulti !== undefined ? ` (multi-core std ${bench.stdMulti})` : ''}; exact test dates and regions are not stated.`,
      );
      if (instance.memoryGb < 32) {
        caveats.push(
          `${instance.provider} ${instance.instance} has ${instance.memoryGb} GB RAM versus 32 GB on the AWS m7i.2xlarge and Azure Standard_D8as_v5 in the same study.`,
        );
      }
    } else {
      caveats.push(
        `Single public Geekbench Browser submission (${bench.dataDate}), not a median of repeated runs; ${bench.sampleCount ?? 1} sample.`,
      );
      if (bench.note) caveats.push(bench.note);
    }
    caveats.push(
      `Price is on-demand Linux list price for one region (${instance.region}); excludes storage, egress, discounts and support.`,
    );

    const reason = `${instance.provider} ${instance.instance} (${instance.vcpu} vCPU, ${instance.memoryGb} GB): ${bench.multiCore} Geekbench 6 multi-core points and ${bench.singleCore} single-core points at ${formatUsdNano(instance.hourlyNanoUsd)}/hr = ${score} points per dollar; benchmark ${bench.id} from ${benchSource ? benchSource.label : bench.sourceId} (data date ${bench.dataDate}); ${formatMonthly(monthly)}/mo at ${hours} h.`;

    const draft: OptionDraft = {
      provider: instance.provider,
      score,
      scoreUnit: 'Geekbench 6 multi-core points per USD/hr',
      instanceId: instance.id,
      instance: instance.instance,
      benchmarkId: bench.id,
      hourlyNanoUsd: instance.hourlyNanoUsd,
      monthlyNanoUsd: monthly,
      metrics: {
        multiCore: bench.multiCore,
        singleCore: bench.singleCore,
        pointsPerDollar: score,
        vcpu: instance.vcpu,
        memoryGb: instance.memoryGb,
        monthlyNanoUsd: monthly,
      },
      reason,
      caveats,
      sourceIds: unique([
        bench.sourceId,
        instance.priceSourceId,
        instance.providerPriceSourceId,
        instance.specs.sourceId,
      ]),
    };
    scored.push({ draft, rawScore });
  }

  scored.sort(
    (a, b) =>
      b.rawScore - a.rawScore ||
      providerRank(a.draft.provider) - providerRank(b.draft.provider) ||
      compareStrings(a.draft.instanceId ?? '', b.draft.instanceId ?? ''),
  );
  const options = scored.slice(0, limit).map((entry) => entry.draft);
  const winner = options[0];
  const summary = winner
    ? `${winner.provider} ${winner.instance}: ${winner.metrics.multiCore} Geekbench 6 multi-core points at ${formatUsdNano(winner.hourlyNanoUsd ?? 0)}/hr = ${winner.score} points per dollar (${winner.benchmarkId}).`
    : 'No benchmarked instance returned.';

  return {
    title,
    summary,
    options,
    gaps: [],
    caveats: [
      isBatch
        ? 'Ranking is measured Geekbench 6 CPU multi-core throughput per dollar at list price; workload-specific I/O, memory bandwidth and startup time are not measured.'
        : 'No GPU price or GPU benchmark was fetched; this ranks measured Geekbench 6 CPU multi-core throughput per dollar only as a parallel-compute proxy, not as a GPU training recommendation.',
    ],
    context,
  };
}

function buildEgressRecommendation(
  input: RecommendationInput,
  data: CloudBenchData,
): BuiltRecommendation {
  const title = 'Video / API egress-heavy service';
  const egressGb = nonNegative(input.egressGb, 10000);
  const hours = nonNegative(input.hoursPerMonth, 730, 1_000_000);
  const limit = normalizeLimit(input.limit, PROVIDERS.length);
  const context: RecommendationContext = { egressGb, hoursPerMonth: hours, limit };
  const drafts: OptionDraft[] = [];

  for (const provider of PROVIDERS) {
    const egress = data.egress.find((row) => row.provider === provider);
    if (!egress) continue;

    const instances = data.instances
      .filter((instance) => instance.provider === provider)
      .sort(
        (a, b) =>
          a.vcpu - b.vcpu ||
          a.hourlyNanoUsd - b.hourlyNanoUsd ||
          compareStrings(a.id, b.id),
      );
    const instance = instances[0];
    if (!instance || !Number.isFinite(instance.hourlyNanoUsd)) continue;

    const egressNano = egressCost(
      {
        provider: egress.provider,
        freeUnits: egress.freeUnits,
        unit: egress.unit,
        tiers: egress.tiers,
        source: egress.providerSourceUrl,
      },
      egressGb,
    );
    const computeNano = Math.round(instance.hourlyNanoUsd * hours);
    if (!Number.isFinite(egressNano) || !Number.isFinite(computeNano)) continue;
    const totalNano = egressNano + computeNano;
    if (!Number.isFinite(totalNano)) continue;

    const tierText = egress.tiers
      .map(
        (tier) =>
          `${formatUsdNano(tier.perUnitNanoUsd)}/${egress.unit}${tier.upTo === null ? ' above' : ` up to ${tier.upTo}`}`,
      )
      .join(', ');
    const network = instance.specs.networkGbps;
    const networkText =
      network.baseline !== undefined
        ? `${network.baseline} Gbps baseline / ${network.max} Gbps burst (published spec)`
        : `up to ${network.max} Gbps published maximum`;
    const reason = `${provider}: ${egressGb} GB egress costs ${formatMonthly(egressNano)} after ${egress.freeUnits} ${egress.unit} free (published tiers: ${tierText}); representative smallest listed instance ${instance.instance} (${instance.vcpu} vCPU, ${instance.memoryGb} GB, ${networkText}) costs ${formatUsdNano(instance.hourlyNanoUsd)}/hr × ${hours} h = ${formatMonthly(computeNano)}/mo; total ${formatMonthly(totalNano)}/mo.`;

    const caveats = [
      'Egress cost walks the repository bill.json cumulative tier table via src/lib/estimate.ts; GCP bills in GiB and uses a 1 GiB free allowance.',
      'Excludes storage, requests, discounts and support; representative compute is the smallest listed vCPU instance per provider.',
    ];
    if (egressGb === 0) {
      caveats.push('Zero egress means every provider has $0.00 egress cost; ranking reflects compute list price only.');
    }

    drafts.push({
      provider,
      score: totalNano,
      scoreUnit: 'nano-USD per month (compute + egress)',
      instanceId: instance.id,
      instance: instance.instance,
      hourlyNanoUsd: instance.hourlyNanoUsd,
      computeMonthlyNanoUsd: computeNano,
      egressMonthlyNanoUsd: egressNano,
      monthlyNanoUsd: totalNano,
      metrics: {
        egressGb,
        egressNanoUsd: egressNano,
        computeNanoUsd: computeNano,
        totalNanoUsd: totalNano,
        networkMaxGbps: network.max,
        ...(network.baseline !== undefined ? { networkBaselineGbps: network.baseline } : {}),
      },
      reason,
      caveats,
      sourceIds: unique([
        egress.sourceId,
        egress.providerSourceId,
        instance.priceSourceId,
        instance.providerPriceSourceId,
        instance.specs.sourceId,
      ]),
    });
  }

  drafts.sort(
    (a, b) =>
      a.score - b.score ||
      (a.egressMonthlyNanoUsd ?? 0) - (b.egressMonthlyNanoUsd ?? 0) ||
      providerRank(a.provider) - providerRank(b.provider),
  );
  const options = drafts.slice(0, limit);
  const winner = options[0];
  const summary = winner
    ? `${winner.provider} is cheapest for ${egressGb} GB egress: ${formatMonthly(winner.monthlyNanoUsd ?? 0)}/mo total = ${formatMonthly(winner.egressMonthlyNanoUsd ?? 0)} egress + ${formatMonthly(winner.computeMonthlyNanoUsd ?? 0)} compute (${winner.instance}, ${winner.hourlyNanoUsd !== undefined ? `${formatUsdNano(winner.hourlyNanoUsd)}/hr` : ''}).`
    : 'No egress option returned.';

  return {
    title,
    summary,
    options,
    gaps: [],
    caveats: [
      'Ranking compares the representative smallest listed instance plus internet egress at one-region list prices; it is not a measured throughput or CDN comparison.',
    ],
    context,
  };
}

export function recommend(
  input: RecommendationInput,
  data: CloudBenchData = CLOUD_BENCH,
): Recommendation {
  if (!(USE_CASE_IDS as readonly string[]).includes(input.useCase)) {
    const label = String(input.useCase);
    const summary = `Unknown use case "${label}".`;
    return {
      useCase: input.useCase,
      title: 'Unknown use case',
      summary,
      input: {},
      winner: null,
      options: [],
      gaps: [`Unknown use case "${label}". Supported: ${USE_CASE_IDS.join(', ')}.`],
      caveats: [],
      sourceIds: [],
    };
  }

  let built: BuiltRecommendation;
  switch (input.useCase) {
    case 'web-app':
    case 'game-server':
      built = buildPlaceRecommendation(input.useCase, input, data);
      break;
    case 'postgres-replica':
      built = buildPostgresRecommendation(input, data);
      break;
    case 'cpu-batch':
    case 'ai-parallel':
      built = buildComputeRecommendation(input.useCase, input, data);
      break;
    case 'egress-video':
      built = buildEgressRecommendation(input, data);
      break;
  }

  const options: RecommendationOption[] = built.options.map((draft, index) => ({
    ...draft,
    rank: index + 1,
  }));
  const gaps = unique([
    ...built.gaps,
    ...dataGaps(data)
      .filter((gap) => gap.useCases.includes(input.useCase))
      .map((gap) => gap.text),
  ]);
  const caveats = unique(built.caveats);
  const sourceIds = unique(options.flatMap((option) => option.sourceIds));

  return {
    useCase: input.useCase,
    title: built.title,
    summary: built.summary,
    input: built.context,
    winner: options[0] ?? null,
    options,
    gaps,
    caveats,
    sourceIds,
  };
}
