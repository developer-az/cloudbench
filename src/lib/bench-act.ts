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
          label: 'Connection time from Columbia, Maryland',
          value: liveMedian !== undefined ? `${liveMedian} ms` : 'no sample',
          basis: liveMedian !== undefined ? 'measured' : undefined,
        },
        ...(liveP95 !== undefined
          ? [{ label: '95% took less than (p95)', value: `${liveP95} ms`, basis: 'measured' as const }]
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

/** Whether a use case ranks a higher score as better. Distance, latency and cost rank low; throughput per dollar ranks high. */
export const HIGHER_IS_BETTER: Record<UseCase, boolean> = {
  'web-app': false,
  'game-server': false,
  'postgres-replica': false,
  'cpu-batch': true,
  'ai-parallel': true,
  'egress-video': false,
};

export interface BenchLeaderRow {
  key: string;
  option: RecommendationOption;
  /** 0..1 relative standing, the leader at 1 and the last option at 0.18 so every bar stays visible. */
  share: number;
  /** The gap to the leader in the use case's own unit, or "leader". */
  delta: string;
  isLeader: boolean;
}

function gapText(useCase: UseCase, gap: number): string {
  if (useCase === 'egress-video') return formatMonthly(gap);
  if (useCase === 'postgres-replica') return `${numberText(gap, 1)} ms`;
  if (useCase === 'web-app' || useCase === 'game-server') return `${numberText(gap, 1)} km`;
  return `${numberText(gap, 1)} pts`;
}

/**
 * Turns the ranked options into leaderboard rows: one comparable bar per option, scaled between the
 * leader and the last option, plus the signed gap to the leader. Ties with the leader read as "±0".
 */
export function leaderboardRows(useCase: UseCase, options: RecommendationOption[]): BenchLeaderRow[] {
  if (options.length === 0) return [];
  const higher = HIGHER_IS_BETTER[useCase];
  const scores = options.map((option) => option.score).filter((score) => Number.isFinite(score));
  if (scores.length === 0) return [];
  const leader = higher ? Math.max(...scores) : Math.min(...scores);
  const last = higher ? Math.min(...scores) : Math.max(...scores);
  const span = Math.abs(last - leader);

  return options.map((option) => {
    // Distance from the leader (0 at the top, 1 at the last), then inverted so the leader fills the bar.
    const standing = span > 0 ? Math.abs(option.score - leader) / span : 0;
    const share = 0.18 + Math.min(1, Math.max(0, 1 - standing)) * 0.82;
    const gap = Math.abs(option.score - leader);
    const delta =
      gap === 0
        ? option.rank === 1
          ? 'leader'
          : '±0'
        : `${higher ? '−' : '+'}${gapText(useCase, gap)}`;
    return {
      key: `${option.provider}-${option.regionId ?? option.instanceId ?? option.rank}`,
      option,
      share,
      delta,
      isLeader: option.rank === 1,
    };
  });
}
