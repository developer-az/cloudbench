import type { Provider } from '../types';
import {
  CLOUD_BENCH,
  PROVIDERS,
  formatUsdNano,
  getInstance,
  getSource,
  recommend,
} from './cloud-bench';
import type {
  BenchCity,
  BenchSource,
  CloudRegion,
  Recommendation,
  RecommendationOption,
  UseCase,
} from './cloud-bench';
import { formatMonthly } from './money';

/** Short pill labels for the six recommender use cases. */
export const USE_CASE_LABELS: Record<UseCase, string> = {
  'web-app': 'Web app',
  'game-server': 'Game server',
  'postgres-replica': 'Postgres replica',
  'cpu-batch': 'CPU batch',
  'ai-parallel': 'AI / parallel',
  'egress-video': 'Egress video',
};

export const BENCH_DEFAULTS = {
  useCase: 'web-app' as UseCase,
  cityId: 'columbia-md',
  fromRegionId: 'aws-us-east-1',
  egressGb: 10_000,
};

export const EGRESS_SLIDER_MAX = 100_000;
export const EGRESS_INPUT_MAX = 1_000_000;

export interface BenchState {
  useCase: UseCase;
  cityId: string;
  fromRegionId: string;
  egressGb: number;
}

export type BenchBasis = 'measured' | 'estimated' | 'published' | 'derived';

export const BASIS_LABELS: Record<BenchBasis, string> = {
  measured: 'measured',
  estimated: 'estimated',
  published: 'list price',
  derived: 'derived',
};

export interface BenchFigure {
  label: string;
  value: string;
  basis?: BenchBasis;
}

export interface BenchOptionView {
  primary: string;
  unit: string;
  primaryBasis?: BenchBasis;
  secondary: BenchFigure[];
}

export function normalizeEgressGb(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(EGRESS_INPUT_MAX, Math.max(0, Math.round(value)));
}

export function cityOptions(data = CLOUD_BENCH): BenchCity[] {
  return [...data.cities].sort((a, b) => a.name.localeCompare(b.name));
}

export function regionsByProviderSorted(
  provider: Provider,
  data = CLOUD_BENCH,
): CloudRegion[] {
  return data.regions
    .filter((region) => region.provider === provider)
    .sort(
      (a, b) =>
        a.label.localeCompare(b.label) ||
        a.region.localeCompare(b.region),
    );
}

export function providerRegions(data = CLOUD_BENCH): Array<{ provider: Provider; regions: CloudRegion[] }> {
  return PROVIDERS.map((provider) => ({
    provider,
    regions: regionsByProviderSorted(provider, data),
  }));
}

export function runRecommendation(state: BenchState): Recommendation {
  const egressGb = normalizeEgressGb(state.egressGb);
  switch (state.useCase) {
    case 'web-app':
    case 'game-server':
      return recommend({ useCase: state.useCase, cityId: state.cityId, limit: 5 });
    case 'postgres-replica':
      return recommend({
        useCase: state.useCase,
        fromRegionId: state.fromRegionId,
        storageGb: 100,
        limit: 5,
      });
    case 'egress-video':
      return recommend({ useCase: state.useCase, egressGb, limit: 3 });
    case 'cpu-batch':
    case 'ai-parallel':
      return recommend({ useCase: state.useCase, limit: 5 });
  }
}

function numberText(value: number, digits = 1): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

function metricNumber(option: RecommendationOption, key: string): number | undefined {
  const value = option.metrics[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function optionFigure(useCase: UseCase, option: RecommendationOption): BenchOptionView {
  if (useCase === 'web-app' || useCase === 'game-server') {
    const liveMedian =
      option.liveMedianMs ?? metricNumber(option, 'liveMedianMs');
    const liveP95 = option.liveP95Ms ?? metricNumber(option, 'liveP95Ms');
    return {
      primary: (option.distanceKm ?? option.score).toFixed(1),
      unit: 'km',
      primaryBasis: 'estimated',
      secondary: [
        {
          label: 'Live median',
          value: liveMedian !== undefined ? `${liveMedian} ms` : 'no sample',
          basis: liveMedian !== undefined ? 'measured' : undefined,
        },
        ...(liveP95 !== undefined
          ? [{ label: 'p95', value: `${liveP95} ms`, basis: 'measured' as const }]
          : []),
      ],
    };
  }

  if (useCase === 'postgres-replica') {
    const rtt = option.rttMs ?? option.score;
    const reverse = option.reverseRttMs ?? metricNumber(option, 'reverseRttMs');
    const monthly = option.monthlyNanoUsd ?? metricNumber(option, 'managedPostgresMonthlyNanoUsd');
    const from = typeof option.metrics.fromRegion === 'string' ? option.metrics.fromRegion : undefined;
    const to = typeof option.metrics.toRegion === 'string' ? option.metrics.toRegion : option.region;
    return {
      primary: numberText(rtt, 1),
      unit: 'ms P50',
      primaryBasis: 'measured',
      secondary: [
        ...(from && to ? [{ label: 'Route', value: `${from} → ${to}` }] : []),
        ...(reverse !== undefined
          ? [{ label: 'Reverse', value: `${numberText(reverse, 1)} ms`, basis: 'measured' as const }]
          : []),
        ...(monthly !== undefined
          ? [{ label: 'Postgres', value: `${formatMonthly(monthly)}/mo`, basis: 'published' as const }]
          : []),
      ],
    };
  }

  if (useCase === 'cpu-batch' || useCase === 'ai-parallel') {
    const multi = metricNumber(option, 'multiCore');
    const single = metricNumber(option, 'singleCore');
    const monthly = option.monthlyNanoUsd ?? metricNumber(option, 'monthlyNanoUsd');
    return {
      primary: numberText(option.score, 1),
      unit: 'points / $',
      primaryBasis: 'derived',
      secondary: [
        ...(multi !== undefined
          ? [{ label: 'Multi-core', value: numberText(multi, 1), basis: 'measured' as const }]
          : []),
        ...(single !== undefined
          ? [{ label: 'Single-core', value: numberText(single, 1), basis: 'measured' as const }]
          : []),
        ...(monthly !== undefined
          ? [{ label: 'Monthly', value: `${formatMonthly(monthly)}/mo`, basis: 'published' as const }]
          : []),
        ...(option.hourlyNanoUsd !== undefined
          ? [{ label: 'Hourly', value: `${formatUsdNano(option.hourlyNanoUsd)}/hr`, basis: 'published' as const }]
          : []),
      ],
    };
  }

  const total = option.monthlyNanoUsd ?? metricNumber(option, 'totalNanoUsd') ?? option.score;
  const compute = option.computeMonthlyNanoUsd ?? metricNumber(option, 'computeNanoUsd');
  const egress = option.egressMonthlyNanoUsd ?? metricNumber(option, 'egressNanoUsd');
  const network = metricNumber(option, 'networkMaxGbps');
  return {
    primary: formatMonthly(total),
    unit: '/mo',
    primaryBasis: 'derived',
    secondary: [
      ...(egress !== undefined
        ? [{ label: 'Egress', value: `${formatMonthly(egress)}/mo`, basis: 'published' as const }]
        : []),
      ...(compute !== undefined
        ? [{ label: 'Compute', value: `${formatMonthly(compute)}/mo`, basis: 'published' as const }]
        : []),
      ...(network !== undefined
        ? [{ label: 'Network', value: `up to ${network} Gbps`, basis: 'published' as const }]
        : []),
    ],
  };
}

export function optionTarget(option: RecommendationOption): { name: string; detail: string } {
  if (option.instance) {
    const instance = option.instanceId ? getInstance(option.instanceId) : undefined;
    const detail = instance
      ? `${instance.vcpu} vCPU · ${instance.memoryGb} GB`
      : option.regionLabel ?? '';
    return { name: option.instance, detail };
  }
  return {
    name: option.region ?? option.regionId ?? option.provider,
    detail: option.regionLabel ?? '',
  };
}

/** Splits a recommender reason into short bullet sentences. */
export function reasonPoints(reason: string): string[] {
  if (!reason.trim()) return [];
  return reason
    // A period after a lone capital is an initial ("N. Virginia"), not a sentence end.
    .split(/(?:(?<![A-Z])\.\s+|;\s+)/)
    .map((part) => part.trim().replace(/[.;]+$/, ''))
    .filter(Boolean);
}

export function optionSources(option: RecommendationOption): BenchSource[] {
  return option.sourceIds
    .map((id) => getSource(id))
    .filter((source): source is BenchSource => Boolean(source));
}

export function collectNotes(result: Recommendation): { gaps: string[]; caveats: string[] } {
  const caveats = [
    ...new Set([...result.caveats, ...result.options.flatMap((option) => option.caveats)]),
  ];
  return { gaps: [...new Set(result.gaps)], caveats };
}
