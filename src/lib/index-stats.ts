import type { IndexEntry, Provider } from '../types';

export interface IndexFilter {
  query: string;
  provider: 'all' | Provider;
  minVcpu: number;
}

export interface IndexSummary {
  count: number;
  medianPerVcpuNanoUsd: number;
  medianMonthlyNanoUsd: number;
  cheapest: IndexEntry | null;
}

/** Price per vCPU-hour: the only fair way to compare a nano instance with a 96-core one. */
export function perVcpu(entry: IndexEntry): number {
  return entry.vcpu > 0 ? entry.hourlyNanoUsd / entry.vcpu : 0;
}

export function filterIndex(entries: IndexEntry[], filter: IndexFilter): IndexEntry[] {
  const needle = filter.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filter.provider !== 'all' && entry.provider !== filter.provider) return false;
    if (entry.vcpu < filter.minVcpu) return false;
    if (!needle) return true;
    return (
      entry.instance.toLowerCase().includes(needle) ||
      entry.provider.toLowerCase().includes(needle) ||
      entry.region.toLowerCase().includes(needle)
    );
  });
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export function summarise(entries: IndexEntry[]): IndexSummary {
  if (entries.length === 0) {
    return { count: 0, medianPerVcpuNanoUsd: 0, medianMonthlyNanoUsd: 0, cheapest: null };
  }
  const cheapest = entries.reduce((best, entry) =>
    perVcpu(entry) < perVcpu(best) ? entry : best,
  );
  return {
    count: entries.length,
    medianPerVcpuNanoUsd: median(entries.map(perVcpu)),
    medianMonthlyNanoUsd: median(entries.map((e) => e.hourlyNanoUsd * 730)),
    cheapest,
  };
}
