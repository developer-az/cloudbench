import { describe, expect, it } from 'vitest';
import { CLOUD_BENCH, USE_CASE_IDS } from './cloud-bench';
import { actChapterLabel, EXHIBIT_ACTS } from '../exhibit/router';
import {
  BENCH_DEFAULTS,
  USE_CASE_LABELS,
  cityOptions,
  collectNotes,
  normalizeEgressGb,
  optionFigure,
  optionSources,
  optionTarget,
  providerRegions,
  reasonPoints,
  runRecommendation,
} from './bench-act';

describe('bench-act helpers', () => {
  it('labels every use case and orders cities and provider regions from the data', () => {
    for (const id of USE_CASE_IDS) {
      expect(USE_CASE_LABELS[id].length).toBeGreaterThan(0);
    }
    const cities = cityOptions();
    expect(cities).toHaveLength(CLOUD_BENCH.cities.length);
    expect(cities.some((city) => city.id === 'columbia-md')).toBe(true);
    expect(cities.map((city) => city.name)).toEqual(
      [...cities.map((city) => city.name)].sort((a, b) => a.localeCompare(b)),
    );
    const groups = providerRegions();
    expect(groups.map((group) => group.provider)).toEqual(['AWS', 'Azure', 'GCP']);
    expect(groups.map((group) => group.regions.length)).toEqual([14, 16, 16]);
  });

  it('runs sensible default recommendations for every use case', () => {
    const web = runRecommendation(BENCH_DEFAULTS);
    expect(web.useCase).toBe('web-app');
    expect(web.options).toHaveLength(3);
    expect(web.options[0].provider).toBe('AWS');
    expect(web.options[0].distanceKm).toBeDefined();

    const game = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'game-server' });
    expect(game.options).toHaveLength(5);

    const replica = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'postgres-replica' });
    expect(replica.options[0].region).toBe('us-east-2');
    expect(replica.options[0].rttMs).toBeDefined();

    const batch = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'cpu-batch' });
    expect(batch.options).toHaveLength(5);
    expect(batch.options[0].instance).toBe('c3d-highcpu-8');

    const egress = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'egress-video' });
    expect(egress.options).toHaveLength(3);
    expect(egress.options[0].provider).toBe('Azure');
  });

  it('handles a GCP replica source with an empty state and data gaps', () => {
    const gcp = CLOUD_BENCH.regions.find((region) => region.provider === 'GCP')!;
    const result = runRecommendation({
      ...BENCH_DEFAULTS,
      useCase: 'postgres-replica',
      fromRegionId: gcp.id,
    });
    expect(result.options).toHaveLength(0);
    expect(result.winner).toBeNull();
    expect(result.gaps.length).toBeGreaterThan(0);
  });

  it('normalizes egress input and updates egress costs', () => {
    expect(normalizeEgressGb(Number.NaN)).toBe(0);
    expect(normalizeEgressGb(-50)).toBe(0);
    expect(normalizeEgressGb(12_345.6)).toBe(12_346);
    expect(normalizeEgressGb(9_999_999)).toBe(1_000_000);

    const small = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'egress-video', egressGb: 500 });
    const large = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'egress-video', egressGb: 50_000 });
    expect((large.options[0].monthlyNanoUsd ?? 0)).toBeGreaterThan(small.options[0].monthlyNanoUsd ?? 0);
  });

  it('builds a primary figure and basis tags for each use case', () => {
    const web = runRecommendation(BENCH_DEFAULTS).options[0];
    const webView = optionFigure('web-app', web);
    expect(webView.unit).toBe('km');
    expect(webView.primaryBasis).toBe('estimated');
    expect(webView.secondary.some((item) => item.basis === 'measured')).toBe(true);
    expect(optionTarget(web).name).toBe('us-east-1');

    const replica = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'postgres-replica' }).options[0];
    const replicaView = optionFigure('postgres-replica', replica);
    expect(replicaView.unit).toBe('ms P50');
    expect(replicaView.primaryBasis).toBe('measured');
    expect(replicaView.primary).toBe(String(replica.rttMs));
    expect(optionTarget(replica).name).toBe('us-east-2');

    const compute = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'cpu-batch' }).options[0];
    const computeView = optionFigure('cpu-batch', compute);
    expect(computeView.unit).toBe('points / $');
    expect(computeView.primaryBasis).toBe('derived');
    expect(optionTarget(compute).detail).toBe('8 vCPU · 16 GB');

    const egress = runRecommendation({ ...BENCH_DEFAULTS, useCase: 'egress-video' }).options[0];
    const egressView = optionFigure('egress-video', egress);
    expect(egressView.primary.startsWith('$')).toBe(true);
    expect(egressView.unit).toBe('/mo');
    expect(egressView.secondary.some((item) => item.label === 'Egress')).toBe(true);
  });

  it('splits recommender reasons, resolves https sources and dedupes notes', () => {
    const result = runRecommendation(BENCH_DEFAULTS);
    const option = result.options[0];
    const points = reasonPoints(option.reason);
    expect(points).toHaveLength(2);
    expect(points[0]).toContain('N. Virginia (Ashburn)');
    expect(points.every((point) => point.length > 0 && !/[.;]$/.test(point))).toBe(true);
    const replicaPoints = reasonPoints(
      runRecommendation({ ...BENCH_DEFAULTS, useCase: 'postgres-replica' }).options[0].reason,
    );
    expect(replicaPoints[0]).toContain('CloudPing.co AWS');
    expect(replicaPoints.length).toBeGreaterThanOrEqual(3);
    const sources = optionSources(option);
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.every((source) => /^https:\/\//.test(source.url))).toBe(true);
    const notes = collectNotes(result);
    expect(notes.gaps.length).toBeGreaterThan(0);
    expect(new Set(notes.gaps).size).toBe(notes.gaps.length);
    expect(new Set(notes.caveats).size).toBe(notes.caveats.length);
  });

  it('derives chapter numbers from the act list', () => {
    expect(EXHIBIT_ACTS.find((item) => item.id === 'exhibit-bench')?.label).toBe('Bench');
    expect(actChapterLabel('exhibit-bench')).toBe('03 / Bench');
    expect(actChapterLabel('exhibit-model')).toBe('04 / Model');
    expect(actChapterLabel('exhibit-field')).toBe('05 / Field');
    expect(actChapterLabel('exhibit-story')).toBe('08 / Story');
    expect(actChapterLabel('exhibit-method')).toBe('09 / Method');
  });
});
