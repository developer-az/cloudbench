import { describe, expect, it } from 'vitest';
import benchRaw from '../data/cloud-benchmarks.json';
import billRaw from '../data/bill.json';
import computeRaw from '../data/compute.json';
import indexRaw from '../data/index.json';
import type { BillExtras, ComputeSnapshot, IndexSnapshot } from '../types';
import {
  CLOUD_BENCH,
  DATA_GAPS,
  USE_CASES,
  USE_CASE_IDS,
  dataGaps,
  findRegion,
  formatUsdNano,
  getInstance,
  getRegion,
  getRegionById,
  haversineKm,
  latencyRowsFrom,
  lookupBenchmark,
  lookupBenchmarks,
  lookupCity,
  lookupLatency,
  lookupLive,
  managedPostgresMonthlyNanoUsd,
  nearestRegions,
  recommend,
  regionsByProvider,
  type CloudBenchData,
  type Recommendation,
  type RecommendationInput,
  type UseCase,
} from './cloud-bench';
import { egressCost } from './estimate';
import { formatMonthly } from './money';

const bill = billRaw as unknown as BillExtras;
const compute = computeRaw as unknown as ComputeSnapshot;
const index = indexRaw as unknown as IndexSnapshot;
const sourceIds = new Set(Object.keys(CLOUD_BENCH.sources));

function assertFiniteNumbers(value: unknown, path = 'result'): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value), `${path} is not finite (${value})`).toBe(true);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, position) => assertFiniteNumbers(item, `${path}[${position}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      assertFiniteNumbers(item, `${path}.${key}`);
    }
  }
}

function expectSourcesExist(result: Recommendation): void {
  for (const option of result.options) {
    expect(option.sourceIds.length, `${option.provider} cites a source`).toBeGreaterThan(0);
    for (const id of option.sourceIds) {
      expect(sourceIds.has(id), `${option.provider} cites unknown source ${id}`).toBe(true);
    }
  }
  for (const id of result.sourceIds) {
    expect(sourceIds.has(id), `result cites unknown source ${id}`).toBe(true);
  }
}

function expectCleanResult(result: Recommendation): void {
  assertFiniteNumbers(result);
  expectSourcesExist(result);
  expect(result.title.length).toBeGreaterThan(0);
  expect(result.summary.length).toBeGreaterThan(0);
  expect(result.summary).not.toMatch(/NaN|undefined|Infinity/);
  result.options.forEach((option, position) => {
    expect(option.rank).toBe(position + 1);
    expect(option.reason).not.toMatch(/NaN|undefined|Infinity/);
    expect(option.sourceIds.length).toBeGreaterThan(0);
    for (const caveat of option.caveats) expect(caveat.length).toBeGreaterThan(0);
  });
  expect(result.winner).toEqual(result.options[0] ?? null);
}

describe('cloud-benchmarks.json integrity', () => {
  it('has the expected dataset sizes and unique identifiers', () => {
    expect(Object.keys(CLOUD_BENCH.sources)).toHaveLength(28);
    expect(CLOUD_BENCH.regions).toHaveLength(46);
    expect(CLOUD_BENCH.cities).toHaveLength(32);
    expect(CLOUD_BENCH.latency).toHaveLength(42);
    expect(CLOUD_BENCH.instances).toHaveLength(11);
    expect(CLOUD_BENCH.benchmarks).toHaveLength(6);
    expect(CLOUD_BENCH.egress).toHaveLength(3);
    expect(CLOUD_BENCH.managedPostgres).toHaveLength(3);
    expect(CLOUD_BENCH.live.endpoints).toHaveLength(17);

    expect(new Set(CLOUD_BENCH.regions.map((r) => r.id)).size).toBe(46);
    expect(new Set(CLOUD_BENCH.cities.map((c) => c.id)).size).toBe(32);
    expect(new Set(CLOUD_BENCH.latency.map((r) => r.id)).size).toBe(42);
    expect(new Set(CLOUD_BENCH.instances.map((i) => i.id)).size).toBe(11);
    expect(new Set(CLOUD_BENCH.benchmarks.map((b) => b.id)).size).toBe(6);
    expect(new Set(CLOUD_BENCH.live.endpoints.map((e) => e.regionId)).size).toBe(17);
  });

  it('wraps every cited source id in the top-level sources map', () => {
    const knownBases = new Set([
      'measured',
      'published-spec',
      'published-price',
      'published-meta',
      'derived',
    ]);
    for (const [key, source] of Object.entries(CLOUD_BENCH.sources)) {
      expect(source.id, key).toBe(key);
      expect(source.url, key).toMatch(/^https:\/\//);
      expect(source.method.length, key).toBeGreaterThan(0);
      expect(source.retrievedAt, key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(knownBases.has(source.basis), key).toBe(true);
      if (source.dateSourceId) {
        expect(sourceIds.has(source.dateSourceId), `${key} dateSourceId`).toBe(true);
      }
    }

    for (const region of CLOUD_BENCH.regions) {
      expect(sourceIds.has(region.sourceId), region.id).toBe(true);
      expect(sourceIds.has(region.coordSourceId), region.id).toBe(true);
      expect(region.lat).toBeGreaterThanOrEqual(-90);
      expect(region.lat).toBeLessThanOrEqual(90);
      expect(region.lon).toBeGreaterThanOrEqual(-180);
      expect(region.lon).toBeLessThanOrEqual(180);
      expect(['AWS', 'Azure', 'GCP']).toContain(region.provider);
    }
    expect(regionsByProvider('AWS')).toHaveLength(14);
    expect(regionsByProvider('Azure')).toHaveLength(16);
    expect(regionsByProvider('GCP')).toHaveLength(16);

    for (const city of CLOUD_BENCH.cities) {
      expect(sourceIds.has(city.sourceId), city.id).toBe(true);
    }

    for (const row of CLOUD_BENCH.latency) {
      expect(sourceIds.has(row.sourceId), row.id).toBe(true);
      expect(row.sourceUrl, row.id).toBe(CLOUD_BENCH.sources[row.sourceId]!.url);
      expect(row.dataDate, row.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row.retrievedAt, row.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row.method.length, row.id).toBeGreaterThan(0);
      expect(row.basis, row.id).toBe('measured');
      expect(Number.isFinite(row.rttMs) && row.rttMs > 0, row.id).toBe(true);

      const from = getRegionById(row.fromRegionId);
      const to = getRegionById(row.toRegionId);
      expect(from?.provider, row.id).toBe(row.provider);
      expect(to?.provider, row.id).toBe(row.provider);
      expect(from?.region, row.id).toBe(row.fromRegion);
      expect(to?.region, row.id).toBe(row.toRegion);
    }
    expect(CLOUD_BENCH.latency.filter((row) => row.provider === 'AWS')).toHaveLength(20);
    expect(CLOUD_BENCH.latency.filter((row) => row.provider === 'Azure')).toHaveLength(22);
    expect(CLOUD_BENCH.latency.filter((row) => row.provider === 'GCP')).toHaveLength(0);

    for (const instance of CLOUD_BENCH.instances) {
      expect(sourceIds.has(instance.priceSourceId), instance.id).toBe(true);
      expect(sourceIds.has(instance.providerPriceSourceId), instance.id).toBe(true);
      expect(sourceIds.has(instance.specs.sourceId), instance.id).toBe(true);
      expect(instance.specs.basis, instance.id).toBe('published-spec');
      expect(instance.specs.sourceUrl, instance.id).toBe(
        CLOUD_BENCH.sources[instance.specs.sourceId]!.url,
      );
      expect(instance.specs.networkGbps.max, instance.id).toBeGreaterThan(0);
      expect(instance.specs.networkGbps.note.length, instance.id).toBeGreaterThan(0);
    }

    for (const benchmark of CLOUD_BENCH.benchmarks) {
      expect(sourceIds.has(benchmark.sourceId), benchmark.id).toBe(true);
      expect(benchmark.sourceUrl, benchmark.id).toBe(
        CLOUD_BENCH.sources[benchmark.sourceId]!.url,
      );
      expect(benchmark.suite, benchmark.id).toBe('Geekbench 6');
      expect(benchmark.basis, benchmark.id).toBe('measured');
      expect(getInstance(benchmark.instanceId), benchmark.id).toBeDefined();
    }

    for (const row of CLOUD_BENCH.egress) {
      expect(sourceIds.has(row.sourceId), row.provider).toBe(true);
      expect(sourceIds.has(row.providerSourceId), row.provider).toBe(true);
      expect(row.sourceUrl).toBe(CLOUD_BENCH.sources[row.sourceId]!.url);
    }
    for (const row of CLOUD_BENCH.managedPostgres) {
      expect(sourceIds.has(row.sourceId), row.provider).toBe(true);
      expect(sourceIds.has(row.providerSourceId), row.provider).toBe(true);
    }

    expect(sourceIds.has(CLOUD_BENCH.live.sourceId)).toBe(true);
    for (const endpoint of CLOUD_BENCH.live.endpoints) {
      const region = getRegionById(endpoint.regionId);
      expect(region, endpoint.regionId).toBeDefined();
      expect(region!.provider).toBe(endpoint.provider);
      expect(region!.region).toBe(endpoint.region);
      expect(endpoint.port).toBe(443);
      expect(endpoint.samples).toBe(endpoint.values.length);
      expect(endpoint.samples).toBe(CLOUD_BENCH.live.samplesPerEndpoint);
      expect(endpoint.medianMs).toBeGreaterThan(0);
      expect(endpoint.p95Ms).toBeGreaterThanOrEqual(endpoint.medianMs);
      expect(endpoint.basis).toBe('measured');
      expect(endpoint.sourceId).toBe(CLOUD_BENCH.live.sourceId);
      expect(endpoint.sourceUrl).toBe(CLOUD_BENCH.sources[CLOUD_BENCH.live.sourceId]!.url);
      expect(endpoint.dataDate).toBe(CLOUD_BENCH.live.dataDate);
      expect(endpoint.retrievedAt).toBe(CLOUD_BENCH.retrievedAt);
      expect(endpoint.method?.length).toBeGreaterThan(0);
    }

    assertFiniteNumbers(CLOUD_BENCH, 'data');
  });

  it('keeps instance prices consistent with the repository price snapshots', () => {
    for (const entry of compute.entries) {
      const instance = CLOUD_BENCH.instances.find(
        (row) => row.provider === entry.provider && row.instance === entry.instance,
      );
      expect(instance, `${entry.provider} ${entry.instance}`).toBeDefined();
      expect(instance!.hourlyNanoUsd).toBe(entry.hourlyNanoUsd);
      expect(instance!.vcpu).toBe(entry.vcpu);
      expect(instance!.memoryGb).toBe(entry.memoryGb);
      expect(instance!.region).toBe(entry.region);
      expect(instance!.priceSourceId).toBe('repo-compute-json');
    }

    for (const [provider, name] of [
      ['Azure', 'Standard_D8as_v5'],
      ['GCP', 'c3d-highcpu-8'],
    ] as const) {
      const entry = index.entries.find(
        (row) => row.provider === provider && row.instance === name,
      )!;
      const instance = CLOUD_BENCH.instances.find(
        (row) => row.provider === provider && row.instance === name,
      )!;
      expect(instance.hourlyNanoUsd).toBe(entry.hourlyNanoUsd);
      expect(instance.vcpu).toBe(entry.vcpu);
      expect(instance.memoryGb).toBe(entry.memoryGb);
      expect(instance.region).toBe(entry.region);
      expect(instance.priceSourceId).toBe('repo-index-json');
    }
  });

  it('keeps egress and managed PostgreSQL tables identical to bill.json', () => {
    for (const row of CLOUD_BENCH.egress) {
      const sourceRow = bill.egress.find((entry) => entry.provider === row.provider)!;
      expect(row, row.provider).toBeDefined();
      expect(row.unit).toBe(sourceRow.unit);
      expect(row.freeUnits).toBe(sourceRow.freeUnits);
      expect(row.tiers).toEqual(sourceRow.tiers);
      expect(row.providerSourceUrl).toBe(sourceRow.source);
    }

    for (const row of CLOUD_BENCH.managedPostgres) {
      const sourceRow = bill.postgres.find((entry) => entry.provider === row.provider)!;
      expect(row, row.provider).toBeDefined();
      expect(row.sku).toBe(sourceRow.sku);
      expect(row.hourlyNanoUsd).toBe(sourceRow.hourlyNanoUsd);
      expect(row.storagePerGbMonthNanoUsd).toBe(sourceRow.storagePerGbMonthNanoUsd);
      expect(row.providerSourceUrl).toBe(sourceRow.source);
    }
  });

  it('omits benchmark fields where no real per-instance Geekbench 6 result was found', () => {
    for (const id of ['azure-standard-d8s-v5', 'azure-standard-d2s-v5', 'gcp-e2-standard-8']) {
      expect(lookupBenchmarks(id), id).toEqual([]);
    }
  });

  it('documents data gaps for every supported use case', () => {
    expect(DATA_GAPS).toEqual(dataGaps());
    expect(new Set(DATA_GAPS.map((gap) => gap.id)).size).toBe(DATA_GAPS.length);
    expect(USE_CASES.map((item) => item.id)).toEqual([...USE_CASE_IDS]);
    for (const id of USE_CASE_IDS) {
      expect(DATA_GAPS.some((gap) => gap.useCases.includes(id)), id).toBe(true);
    }
    for (const gap of DATA_GAPS) {
      for (const id of gap.useCases) expect(USE_CASE_IDS).toContain(id);
    }
  });
});

describe('city, region and distance lookups', () => {
  it('looks up cities by id or name, case-insensitively', () => {
    const byId = lookupCity('columbia-md');
    const byName = lookupCity('Columbia, MD');
    expect(byId).toBeDefined();
    expect(byName).toEqual(byId);
    expect(lookupCity('  LONDON  ')).toBe(lookupCity('london'));
    expect(lookupCity('Atlantis')).toBeUndefined();
    expect(lookupCity('')).toBeUndefined();
  });

  it('finds regions by id, provider/code, code, and label', () => {
    const aws = getRegion('AWS', 'us-east-1');
    expect(aws?.id).toBe('aws-us-east-1');
    expect(getRegion('Azure', 'eastus')?.label).toBe('East US (Virginia)');
    expect(getRegion('GCP', 'us-east4')?.label).toBe('N. Virginia (Ashburn)');
    expect(getRegion('AWS', 'eastus')).toBeUndefined();

    expect(getRegionById('gcp-us-central1')?.provider).toBe('GCP');
    expect(findRegion('aws-us-east-1')).toEqual(aws);
    expect(findRegion('AWS:us-east-1')).toEqual(aws);
    expect(findRegion('aws us-east-1')).toEqual(aws);
    expect(findRegion('us-east-1')).toEqual(aws);
    expect(findRegion('eastus')?.id).toBe('azure-eastus');
    expect(findRegion('West Europe (Amsterdam)')?.id).toBe('azure-westeurope');
    expect(findRegion('not-a-region')).toBeUndefined();
    expect(findRegion('')).toBeUndefined();
  });

  it('computes symmetric haversine distances and nearest regions', () => {
    const columbia = lookupCity('columbia-md')!;
    const ashburn = lookupCity('ashburn')!;
    const london = lookupCity('london')!;

    expect(haversineKm(columbia, columbia)).toBe(0);
    for (const region of CLOUD_BENCH.regions) {
      expect(haversineKm(columbia, region), region.id).toBeCloseTo(
        haversineKm(region, columbia),
        9,
      );
    }
    expect(haversineKm(ashburn, getRegionById('gcp-us-east4')!)).toBeCloseTo(0, 6);
    expect(Number.isNaN(haversineKm({ lat: Number.NaN, lon: 0 }, ashburn))).toBe(true);

    const nearest = nearestRegions(columbia);
    expect(nearest).toHaveLength(46);
    expect(nearest[0]!.region.id).toBe('aws-us-east-1');
    expect(nearest[0]!.distanceKm).toBe(54.4);
    expect(nearest[1]!.region.id).toBe('gcp-us-east4');
    expect(nearest[1]!.distanceKm).toBe(57.2);
    for (let i = 1; i < nearest.length; i += 1) {
      expect(nearest[i]!.distanceKm).toBeGreaterThanOrEqual(nearest[i - 1]!.distanceKm);
    }

    expect(nearestRegions(columbia, { limit: 3 })).toHaveLength(3);
    expect(nearestRegions(columbia, { limit: 0 })).toEqual([]);
    expect(nearestRegions(columbia, { provider: 'Azure' }).every((r) => r.region.provider === 'Azure')).toBe(true);
    expect(nearestRegions({ lat: Number.NaN, lon: 0 })).toEqual([]);

    expect(nearestRegions(london, { limit: 3 }).map((r) => r.region.id)).toEqual([
      'aws-eu-west-2',
      'azure-uksouth',
      'gcp-europe-west2',
    ]);

    const withLive = nearestRegions(columbia, { provider: 'AWS', limit: 1 })[0]!;
    expect(withLive.live).toEqual(lookupLive('AWS', 'us-east-1'));
    expect(withLive.live?.medianMs).toBe(41.6);
    expect(nearestRegions(columbia, { provider: 'AWS', limit: 1, includeLive: false })[0]!.live).toBeUndefined();
  });
});

describe('benchmark and latency lookups', () => {
  it('looks up instances and their Geekbench 6 results', () => {
    expect(getInstance('aws-m7i-2xlarge')?.instance).toBe('m7i.2xlarge');
    expect(getInstance('AWS:m7i.2xlarge')?.id).toBe('aws-m7i-2xlarge');
    expect(getInstance('aws m7i.2xlarge')?.id).toBe('aws-m7i-2xlarge');
    expect(getInstance('m7i.2xlarge')?.provider).toBe('AWS');
    expect(getInstance('m7i.9xlarge')).toBeUndefined();

    const aws = lookupBenchmarks('aws-m7i-2xlarge');
    expect(aws.map((b) => b.id).sort()).toEqual([
      'cm-gb6-aws-m7i-2xlarge',
      'gb6-browser-aws-m7i-2xlarge',
    ]);
    expect(lookupBenchmarks('AWS:m7i.2xlarge')).toEqual(aws);
    expect(lookupBenchmarks('azure-standard-d8as-v5')).toHaveLength(1);
    expect(lookupBenchmarks('does-not-exist')).toEqual([]);
    expect(lookupBenchmark('cm-gb6-azure-d8as-v5')?.multiCore).toBe(6501);
    expect(lookupBenchmark('missing')).toBeUndefined();
  });

  it('looks up directional measured latency rows', () => {
    const forward = lookupLatency('aws-us-east-1', 'aws-us-east-2');
    expect(forward?.rttMs).toBe(13.4);
    expect(forward?.fromRegionId).toBe('aws-us-east-1');
    expect(forward?.toRegionId).toBe('aws-us-east-2');
    expect(lookupLatency('AWS:us-east-2', 'AWS:us-east-1')?.rttMs).toBe(13.5);
    expect(lookupLatency('azure-eastus', 'azure-eastus2')?.rttMs).toBe(8);
    expect(lookupLatency('aws-us-east-1', 'azure-eastus')).toBeUndefined();
    expect(lookupLatency('gcp-us-east4', 'gcp-us-central1')).toBeUndefined();
    expect(lookupLatency('nope', 'aws-us-east-2')).toBeUndefined();

    const rows = latencyRowsFrom('AWS:us-east-1');
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.fromRegionId === 'aws-us-east-1')).toBe(true);
    expect(latencyRowsFrom('gcp-us-east4')).toEqual([]);
  });

  it('formats exact nano-USD figures', () => {
    expect(formatUsdNano(100800000)).toBe('$0.1008');
    expect(formatUsdNano(67011420)).toBe('$0.06701142');
    expect(formatUsdNano(90000000)).toBe('$0.09');
    expect(formatUsdNano(344000000)).toBe('$0.344');
    expect(formatUsdNano(0)).toBe('$0');
    expect(formatUsdNano(Number.NaN)).toBe('$0');
  });
});

describe('use-case recommender', () => {
  it('recommends the nearest provider region for a web app near a city', () => {
    const result = recommend({ useCase: 'web-app', cityId: 'columbia-md' });
    expectCleanResult(result);
    expect(result.options).toHaveLength(3);
    expect(new Set(result.options.map((o) => o.provider))).toEqual(new Set(['AWS', 'Azure', 'GCP']));
    expect(result.winner?.regionId).toBe('aws-us-east-1');
    expect(result.winner?.distanceKm).toBe(54.4);
    expect(result.winner?.liveMedianMs).toBe(41.6);
    expect(result.winner?.liveP95Ms).toBe(73.6);
    expect(result.winner?.reason).toContain('54.4 km');
    expect(result.winner?.reason).toContain('41.6 ms median');
    expect(result.winner?.reason).toContain('73.6 ms p95');
    expect(result.winner?.reason).toContain('8 samples');
    expect(result.winner?.reason).toContain(CLOUD_BENCH.live.vantage.label);
    expect(result.summary).toContain('54.4 km');
    expect(result.summary).toContain('41.6 ms');

    const distances = result.options.map((o) => o.distanceKm!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(result.options.map((o) => o.regionId)).toEqual([
      'aws-us-east-1',
      'gcp-us-east4',
      'azure-eastus',
    ]);
    expect(result.gaps.some((gap) => /RTT dataset/.test(gap))).toBe(true);

    const byName = recommend({ useCase: 'web-app', cityId: 'Columbia, MD' });
    expect(byName).toEqual(result);

    const byCoords = recommend({
      useCase: 'web-app',
      lat: lookupCity('columbia-md')!.lat,
      lon: lookupCity('columbia-md')!.lon,
    });
    expectCleanResult(byCoords);
    expect(byCoords.winner?.regionId).toBe('aws-us-east-1');
    expect(byCoords.input.place).toBe('39.2, -76.86');

    const london = recommend({ useCase: 'web-app', cityId: 'london' });
    expectCleanResult(london);
    expect(london.options.map((o) => o.regionId)).toEqual([
      'aws-eu-west-2',
      'azure-uksouth',
      'gcp-europe-west2',
    ]);
    expect(london.options.every((o) => o.distanceKm === 0)).toBe(true);
    expect(london.winner?.liveMedianMs).toBeUndefined();
  });

  it('recommends the closest regions for a game server', () => {
    const result = recommend({ useCase: 'game-server', cityId: 'london' });
    expectCleanResult(result);
    expect(result.options).toHaveLength(5);
    expect(result.winner?.regionId).toBe('aws-eu-west-2');
    const distances = result.options.map((o) => o.distanceKm!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));

    for (const option of result.options) {
      expect(option.reason).toContain(`${option.distanceKm!.toFixed(1)} km`);
      const live = lookupLive(option.provider, option.region!);
      if (live) {
        expect(option.liveMedianMs).toBe(live.medianMs);
        expect(option.liveP95Ms).toBe(live.p95Ms);
        expect(option.reason).toContain(`${live.medianMs} ms median`);
        expect(option.reason).toContain(`${live.p95Ms} ms p95`);
      } else {
        expect(option.liveMedianMs).toBeUndefined();
        expect(option.reason).toContain('No live handshake sample');
      }
    }

    const gcpLive = result.options.find((o) => o.regionId === 'gcp-europe-west1');
    expect(gcpLive?.liveMedianMs).toBe(50.7);

    const limited = recommend({ useCase: 'game-server', cityId: 'london', limit: 2 });
    expectCleanResult(limited);
    expect(limited.options.map((o) => o.regionId)).toEqual(['aws-eu-west-2', 'azure-uksouth']);
  });

  it('recommends a replica destination with measured latency and managed PostgreSQL cost', () => {
    const result = recommend({ useCase: 'postgres-replica' });
    expectCleanResult(result);
    expect(result.options).toHaveLength(5);
    expect(result.winner?.regionId).toBe('aws-us-east-2');
    expect(result.winner?.rttMs).toBe(13.4);
    expect(result.winner?.reverseRttMs).toBe(13.5);
    expect(result.winner?.monthlyNanoUsd).toBe(168000000 * 730 + 115000000 * 100);
    expect(result.winner?.monthlyNanoUsd).toBe(134_140_000_000);
    expect(result.winner?.reason).toContain('13.4 ms directional P50');
    expect(result.winner?.reason).toContain('13.5 ms');
    expect(result.winner?.reason).toContain('$0.168/hr × 730 h');
    expect(result.winner?.reason).toContain('$0.115/GB-month × 100 GB');
    expect(result.winner?.reason).toContain(`${formatMonthly(134_140_000_000)}/mo`);
    expect(result.winner?.reason).toContain(
      CLOUD_BENCH.sources['cloudping-co-api']!.label,
    );
    expect(result.winner?.reason).toContain('2026-12-14');
    expect(result.gaps.some((gap) => /cross-cloud/i.test(gap))).toBe(true);
    expect(result.gaps.some((gap) => /GCP inter-region/.test(gap))).toBe(true);

    const rtts = result.options.map((o) => o.rttMs!);
    expect(rtts).toEqual([...rtts].sort((a, b) => a - b));

    for (const option of result.options) {
      const row = lookupLatency('aws-us-east-1', option.regionId!);
      expect(row, option.regionId).toBeDefined();
      expect(option.reason).toContain(`${row!.rttMs} ms directional P50`);
      expect(option.monthlyNanoUsd).toBe(
        managedPostgresMonthlyNanoUsd(
          CLOUD_BENCH.managedPostgres.find((p) => p.provider === 'AWS')!,
          { hoursPerMonth: 730, storageGb: 100 },
        ),
      );
    }

    const azure = recommend({ useCase: 'postgres-replica', fromRegionId: 'azure-eastus' });
    expectCleanResult(azure);
    expect(azure.winner?.regionId).toBe('azure-eastus2');
    expect(azure.winner?.rttMs).toBe(8);
    expect(azure.winner?.reason).toContain('8 ms directional P50');
    expect(azure.winner?.reason).toContain('9 ms'); // reverse eastus2 -> eastus
    expect(azure.winner?.reason).toContain('2026-07-30');
    expect(azure.winner?.monthlyNanoUsd).toBe(178000000 * 730 + 115000000 * 100);
    expect(azure.winner?.monthlyNanoUsd).toBe(141_440_000_000);
    expect(azure.winner?.reason).toContain('$141.44/mo');
    expect(azure.winner?.reason).toContain(
      CLOUD_BENCH.sources['azure-network-latency']!.label,
    );

    const gcp = recommend({ useCase: 'postgres-replica', fromRegionId: 'gcp-us-east4' });
    expectCleanResult(gcp);
    expect(gcp.options).toEqual([]);
    expect(gcp.winner).toBeNull();
    expect(gcp.gaps.some((gap) => /GCP inter-region RTT/.test(gap))).toBe(true);
    expect(gcp.gaps.some((gap) => /omitted rather than estimated/.test(gap))).toBe(true);

    const fixed = recommend({
      useCase: 'postgres-replica',
      fromRegionId: 'aws-us-east-1',
      toRegionId: 'aws-eu-west-1',
    });
    expectCleanResult(fixed);
    expect(fixed.options).toHaveLength(1);
    expect(fixed.winner?.rttMs).toBe(68.5);
    expect(fixed.winner?.reverseRttMs).toBe(68.5);
    expect(fixed.winner?.reason).toContain('68.5 ms directional P50');

    const crossCloud = recommend({
      useCase: 'postgres-replica',
      fromRegionId: 'aws-us-east-1',
      toRegionId: 'azure-eastus',
    });
    expectCleanResult(crossCloud);
    expect(crossCloud.options).toEqual([]);
    expect(crossCloud.gaps.some((gap) => /cross-cloud region-to-region latency was not fetched/.test(gap))).toBe(true);

    const unmeasured = recommend({
      useCase: 'postgres-replica',
      fromRegionId: 'azure-westus2',
      toRegionId: 'azure-westus3',
    });
    expectCleanResult(unmeasured);
    expect(unmeasured.options).toEqual([]);
    expect(unmeasured.gaps.some((gap) => /not in the fetched dataset/.test(gap))).toBe(true);

    const unknown = recommend({
      useCase: 'postgres-replica',
      fromRegionId: 'not-a-region',
    });
    expectCleanResult(unknown);
    expect(unknown.options).toEqual([]);
    expect(unknown.gaps[0]).toContain('not-a-region');
  });

  it('ranks CPU batch work by measured Geekbench 6 multi-core points per dollar', () => {
    const result = recommend({ useCase: 'cpu-batch' });
    expectCleanResult(result);
    expect(result.options).toHaveLength(5);
    expect(result.winner?.instanceId).toBe('gcp-c3d-highcpu-8');
    expect(result.winner?.score).toBe(24365.3);
    expect(result.winner?.reason).toContain('7305.9 Geekbench 6 multi-core points');
    expect(result.winner?.reason).toContain('1913.5 single-core points');
    expect(result.winner?.reason).toContain('$0.299848/hr');
    expect(result.winner?.reason).toContain('24365.3 points per dollar');
    expect(result.winner?.reason).toContain('cm-gb6-gcp-c3d-highcpu-8');
    expect(result.summary).toContain('7305.9');

    const ids = result.options.map((o) => o.instanceId);
    expect(ids).not.toContain('azure-standard-d8s-v5');
    expect(ids).not.toContain('gcp-e2-standard-8');
    expect(new Set(ids)).toEqual(
      new Set([
        'aws-m7i-large',
        'aws-m7i-xlarge',
        'aws-m7i-2xlarge',
        'azure-standard-d8as-v5',
        'gcp-c3d-highcpu-8',
      ]),
    );

    const scores = result.options.map((o) => o.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));

    for (const option of result.options) {
      const instance = getInstance(option.instanceId!)!;
      const benchmark = lookupBenchmark(option.benchmarkId!)!;
      expect(option.reason).toContain(`${benchmark.multiCore} Geekbench 6 multi-core points`);
      expect(option.reason).toContain(`${benchmark.singleCore} single-core points`);
      expect(option.reason).toContain(`${formatUsdNano(instance.hourlyNanoUsd)}/hr`);
      expect(option.reason).toContain(`${benchmark.id} from`);
      expect(option.reason).toContain(benchmark.dataDate);
      expect(option.metrics.multiCore).toBe(benchmark.multiCore);
      expect(option.metrics.singleCore).toBe(benchmark.singleCore);
      expect(option.score).toBe(
        Math.round((benchmark.multiCore / (instance.hourlyNanoUsd / 1e9)) * 10) / 10,
      );
    }

    const expected = CLOUD_BENCH.instances
      .map((instance) => {
        const benchmarks = CLOUD_BENCH.benchmarks.filter((b) => b.instanceId === instance.id);
        if (benchmarks.length === 0) return null;
        const best = benchmarks.reduce((a, b) => (b.multiCore > a.multiCore ? b : a));
        return {
          id: instance.id,
          rawScore: best.multiCore / (instance.hourlyNanoUsd / 1e9),
        };
      })
      .filter((row): row is { id: string; rawScore: number } => row !== null)
      .sort((a, b) => b.rawScore - a.rawScore || a.id.localeCompare(b.id));
    expect(result.options.map((o) => o.instanceId)).toEqual(expected.map((row) => row.id));
    expect(result.options[0]!.score).toBe(Math.round(expected[0]!.rawScore * 10) / 10);

    const winner = result.options[0]!;
    expect(winner.caveats.some((caveat) => /16 GB RAM/.test(caveat))).toBe(true);
    expect(result.gaps.some((gap) => /Geekbench 6 result/.test(gap))).toBe(true);
    expect(result.gaps.some((gap) => /2023-12-19/.test(gap))).toBe(true);
  });

  it('uses CPU multi-core points per dollar as an explicit AI/parallel proxy and reports missing GPU data', () => {
    const result = recommend({ useCase: 'ai-parallel' });
    expectCleanResult(result);
    expect(result.options).toHaveLength(5);
    expect(result.winner?.instanceId).toBe('gcp-c3d-highcpu-8');
    expect(result.gaps.some((gap) => /No GPU instance prices or GPU benchmarks/.test(gap))).toBe(true);
    expect(result.caveats.some((caveat) => /not as a GPU training recommendation/.test(caveat))).toBe(true);
    expect(result.winner?.reason).toContain('7305.9 Geekbench 6 multi-core points');
    expect(result.winner?.reason).toContain('$0.299848/hr');

    const limited = recommend({ useCase: 'ai-parallel', limit: 2 });
    expectCleanResult(limited);
    expect(limited.options).toHaveLength(2);
    expect(limited.winner?.instanceId).toBe(result.winner?.instanceId);
  });

  it('recommends the cheapest provider for egress-heavy services using bill.json tiers', () => {
    const result = recommend({ useCase: 'egress-video', egressGb: 10000 });
    expectCleanResult(result);
    expect(result.options).toHaveLength(3);
    expect(result.winner?.provider).toBe('Azure');
    expect(result.winner?.instanceId).toBe('azure-standard-d2s-v5');
    expect(result.winner?.egressMonthlyNanoUsd).toBe(792_000_000_000);
    expect(result.winner?.computeMonthlyNanoUsd).toBe(70_080_000_000);
    expect(result.winner?.monthlyNanoUsd).toBe(862_080_000_000);
    expect(result.winner?.score).toBe(862_080_000_000);
    expect(result.winner?.reason).toContain('10000 GB egress costs $792.00');
    expect(result.winner?.reason).toContain('100 GB free');
    expect(result.winner?.reason).toContain('$0.08/GB up to 10100');
    expect(result.winner?.reason).toContain('$0.04/GB above');
    expect(result.winner?.reason).toContain('$0.096/hr × 730 h');
    expect(result.winner?.reason).toContain('total $862.08/mo');
    expect(result.winner?.metrics.networkMaxGbps).toBe(12.5);

    const expected = bill.egress
      .map((row) => {
        const instance = CLOUD_BENCH.instances
          .filter((item) => item.provider === row.provider)
          .sort((a, b) => a.vcpu - b.vcpu || a.hourlyNanoUsd - b.hourlyNanoUsd)[0]!;
        const egressNanoUsd = egressCost(row, 10000);
        const computeNanoUsd = Math.round(instance.hourlyNanoUsd * 730);
        return {
          provider: row.provider,
          instanceId: instance.id,
          egressNanoUsd,
          computeNanoUsd,
          monthlyNanoUsd: egressNanoUsd + computeNanoUsd,
        };
      })
      .sort((a, b) => a.monthlyNanoUsd - b.monthlyNanoUsd);

    expect(result.options.map((o) => o.provider)).toEqual(expected.map((row) => row.provider));
    for (const option of result.options) {
      const match = expected.find((row) => row.provider === option.provider)!;
      const egress = CLOUD_BENCH.egress.find((row) => row.provider === option.provider)!;
      expect(option.instanceId).toBe(match.instanceId);
      expect(option.egressMonthlyNanoUsd).toBe(match.egressNanoUsd);
      expect(option.computeMonthlyNanoUsd).toBe(match.computeNanoUsd);
      expect(option.monthlyNanoUsd).toBe(match.monthlyNanoUsd);
      expect(option.reason).toContain(`${egress.freeUnits} ${egress.unit} free`);
      for (const tier of egress.tiers) {
        expect(option.reason).toContain(formatUsdNano(tier.perUnitNanoUsd));
      }
    }

    const zero = recommend({ useCase: 'egress-video', egressGb: 0 });
    expectCleanResult(zero);
    expect(zero.options.every((o) => o.egressMonthlyNanoUsd === 0)).toBe(true);
    expect(zero.winner?.provider).toBe('GCP');
    expect(zero.winner?.instanceId).toBe('gcp-e2-standard-2');
    expect(zero.winner?.monthlyNanoUsd).toBe(67011420 * 730);

    const high = recommend({ useCase: 'egress-video', egressGb: 50000 });
    expectCleanResult(high);
    expect(high.winner?.provider).toBe('Azure');
    expect(high.winner?.monthlyNanoUsd).toBe(3_593_000_000_000 + 70_080_000_000);
    expect(high.options.find((o) => o.provider === 'AWS')?.egressMonthlyNanoUsd).toBe(
      4_292_200_000_000,
    );
  });

  it('is deterministic and reproducible from JSON across repeated calls', () => {
    const cases: RecommendationInput[] = USE_CASE_IDS.map((useCase) => ({ useCase }));
    const cloned = JSON.parse(JSON.stringify(benchRaw)) as unknown as CloudBenchData;
    for (const input of cases) {
      const first = recommend(input);
      const second = recommend(input);
      expect(second, input.useCase).toEqual(first);
      expect(recommend(input, cloned), input.useCase).toEqual(first);
      expectCleanResult(first);
      expect(first.useCase).toBe(input.useCase);
      expect(first.gaps.length, input.useCase).toBeGreaterThan(0);
      expect(first.caveats.length, input.useCase).toBeGreaterThan(0);
      expect(first.sourceIds.length, input.useCase).toBeGreaterThan(0);
    }
  });

  it('never leaks NaN, Infinity, undefined or unknown source ids for edge inputs', () => {
    const inputs: RecommendationInput[] = [
      { useCase: 'web-app' },
      { useCase: 'web-app', cityId: 'unknown-city' },
      { useCase: 'web-app', cityId: '' },
      { useCase: 'web-app', lat: Number.NaN, lon: 4 },
      { useCase: 'web-app', lat: 40 },
      { useCase: 'web-app', limit: 0 },
      { useCase: 'web-app', limit: -2 },
      { useCase: 'web-app', limit: Number.NaN },
      { useCase: 'game-server', cityId: 'Columbia, MD', limit: 1000 },
      { useCase: 'game-server', limit: 0 },
      { useCase: 'game-server', lat: 200, lon: Number.POSITIVE_INFINITY },
      { useCase: 'postgres-replica' },
      { useCase: 'postgres-replica', fromRegionId: 'gcp-us-east4' },
      { useCase: 'postgres-replica', fromRegionId: 'aws-us-east-1', toRegionId: 'azure-eastus' },
      { useCase: 'postgres-replica', fromRegionId: 'nope' },
      { useCase: 'postgres-replica', fromRegionId: 'aws-us-east-1', toRegionId: 'nope' },
      { useCase: 'postgres-replica', hoursPerMonth: Number.NaN, storageGb: -5 },
      { useCase: 'postgres-replica', hoursPerMonth: 0, storageGb: 0 },
      { useCase: 'postgres-replica', limit: 0 },
      { useCase: 'cpu-batch', hoursPerMonth: Number.POSITIVE_INFINITY },
      { useCase: 'cpu-batch', limit: 0 },
      { useCase: 'cpu-batch', limit: 2 },
      { useCase: 'ai-parallel', limit: 2 },
      { useCase: 'egress-video' },
      { useCase: 'egress-video', egressGb: 0 },
      { useCase: 'egress-video', egressGb: -100 },
      { useCase: 'egress-video', egressGb: Number.NaN },
      { useCase: 'egress-video', egressGb: 1e15 },
      { useCase: 'egress-video', egressGb: Number.POSITIVE_INFINITY },
      { useCase: 'egress-video', hoursPerMonth: 0 },
      { useCase: 'egress-video', hoursPerMonth: -4 },
      { useCase: 'egress-video', limit: 0 },
      { useCase: 'egress-video', limit: 1 },
    ];

    for (const input of inputs) {
      const result = recommend(input);
      expectCleanResult(result);
      expect(result.options.length).toBeLessThanOrEqual(
        input.limit !== undefined && Number.isFinite(input.limit) && input.limit >= 0
          ? Math.floor(input.limit)
          : 1000,
      );
    }

    const unknown = recommend({ useCase: 'does-not-exist' as UseCase });
    assertFiniteNumbers(unknown);
    expect(unknown.options).toEqual([]);
    expect(unknown.winner).toBeNull();
    expect(unknown.gaps[0]).toContain('does-not-exist');
  });

  it('clamps invalid egress and hour inputs to documented defaults', () => {
    const defaultResult = recommend({ useCase: 'egress-video' });
    expect(recommend({ useCase: 'egress-video', egressGb: Number.NaN })).toEqual(defaultResult);
    expect(recommend({ useCase: 'egress-video', egressGb: Number.POSITIVE_INFINITY })).toEqual(
      defaultResult,
    );
    expect(recommend({ useCase: 'egress-video', egressGb: -50 })).not.toEqual(defaultResult);
    expect(recommend({ useCase: 'egress-video', egressGb: -50 }).input.egressGb).toBe(0);

    const defaultCpu = recommend({ useCase: 'cpu-batch' });
    expect(recommend({ useCase: 'cpu-batch', hoursPerMonth: Number.NaN })).toEqual(defaultCpu);
    expect(recommend({ useCase: 'cpu-batch', hoursPerMonth: Number.POSITIVE_INFINITY })).toEqual(
      defaultCpu,
    );
    expect(recommend({ useCase: 'cpu-batch', hoursPerMonth: -10 }).input.hoursPerMonth).toBe(0);

    const clamped = recommend({ useCase: 'egress-video', egressGb: 1e15 });
    expectCleanResult(clamped);
    expect(clamped.input.egressGb).toBe(1_000_000_000);
  });
});
