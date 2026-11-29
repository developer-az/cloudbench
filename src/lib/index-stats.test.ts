import { describe, expect, it } from 'vitest';
import type { IndexEntry } from '../types';
import { filterIndex, perVcpu, summarise } from './index-stats';

const entry = (over: Partial<IndexEntry>): IndexEntry => ({
  provider: 'AWS',
  region: 'us-east-1',
  instance: 'm7i.large',
  vcpu: 2,
  memoryGb: 8,
  hourlyNanoUsd: 100_800_000,
  source: 'test',
  ...over,
});

const entries: IndexEntry[] = [
  entry({ instance: 't4g.nano', vcpu: 2, hourlyNanoUsd: 4_200_000 }),
  entry({ instance: 'm7i.large', vcpu: 2, hourlyNanoUsd: 100_800_000 }),
  entry({ instance: 'c7g.16xlarge', vcpu: 64, hourlyNanoUsd: 1_160_000_000 }),
  entry({ provider: 'Azure', instance: 'Standard_D2s_v5', vcpu: 2, hourlyNanoUsd: 96_000_000 }),
  entry({ provider: 'GCP', instance: 'e2-standard-2', vcpu: 2, hourlyNanoUsd: 67_011_420 }),
];

describe('index filtering', () => {
  it('searches instance, provider and region', () => {
    expect(filterIndex(entries, { query: 'c7g', provider: 'all', minVcpu: 0 }).map((e) => e.instance)).toEqual([
      'c7g.16xlarge',
    ]);
    expect(filterIndex(entries, { query: 'azure', provider: 'all', minVcpu: 0 })).toHaveLength(1);
    expect(filterIndex(entries, { query: 'us-east-1', provider: 'all', minVcpu: 0 })).toHaveLength(5);
  });

  it('filters by provider and by minimum vCPU', () => {
    expect(filterIndex(entries, { query: '', provider: 'AWS', minVcpu: 0 })).toHaveLength(3);
    expect(filterIndex(entries, { query: '', provider: 'all', minVcpu: 4 })).toHaveLength(1);
  });
});

describe('index statistics', () => {
  it('computes price per vCPU-hour', () => {
    expect(perVcpu(entry({ vcpu: 4, hourlyNanoUsd: 400_000_000 }))).toBe(100_000_000);
    expect(perVcpu(entry({ vcpu: 0 }))).toBe(0);
  });

  it('summarises the set: count, medians and the cheapest per vCPU', () => {
    const summary = summarise(entries);
    expect(summary.count).toBe(5);
    expect(summary.cheapest?.instance).toBe('t4g.nano');
    // per-vCPU hourly: 2.1, 50.4, 18.125, 48, 33.5 cents
    expect(summary.medianPerVcpuNanoUsd).toBeCloseTo(33_505_710, 0);
    // monthly median: 3.066, 73.584, 846.8, 70.08, 48.918
    expect(summary.medianMonthlyNanoUsd).toBe(70_080_000_000);
  });

  it('handles an empty result', () => {
    expect(summarise([])).toEqual({
      count: 0,
      medianPerVcpuNanoUsd: 0,
      medianMonthlyNanoUsd: 0,
      cheapest: null,
    });
  });
});
