import { describe, expect, it } from 'vitest';
import {
  cloudContenders,
  compareCloud,
  compareOptical,
  latestCienaNews,
  opticalContenders,
  verdict,
} from './arena';

describe('cloudContenders', () => {
  it('ranks benchmarked instances by multi-core, best run per instance', () => {
    const rows = cloudContenders();
    expect(rows.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1]!.multiCore).toBeGreaterThanOrEqual(rows[i]!.multiCore);
    }
    // m7i.2xlarge has two Geekbench runs; the higher multi-core one wins the slot.
    const aws8 = rows.find((r) => r.instance === 'm7i.2xlarge');
    expect(aws8?.multiCore).toBe(7869.8);
    expect(aws8?.pointsPerDollar).toBeGreaterThan(0);
  });

  it('omits instances with no sourced benchmark instead of estimating', () => {
    const rows = cloudContenders();
    expect(rows.some((r) => r.instance === 'e2-standard-2')).toBe(false);
  });
});

describe('compareCloud', () => {
  it('awards wins on scored rows and leaves size informational', () => {
    const rows = cloudContenders();
    const a = rows.find((r) => r.instance === 'm7i.2xlarge')!;
    const b = rows.find((r) => r.instance === 'c3d-highcpu-8')!;
    const cmp = compareCloud(a, b);
    const multi = cmp.find((r) => r.label === 'Geekbench 6 multi-core')!;
    expect(multi.a).toBe('7,869.8');
    expect(multi.winner).toBe('a');
    expect(cmp.find((r) => r.label === 'Size')!.winner).toBeNull();
    expect(verdict(`${a.provider} ${a.instance}`, `${b.provider} ${b.instance}`, cmp)).toMatch(/takes|Dead heat/);
  });

  it('calls out a same-contender pairing', () => {
    const rows = cloudContenders();
    const a = rows[0]!;
    expect(verdict(a.instance, a.instance, compareCloud(a, a))).toMatch(/different contenders/);
  });
});

describe('opticalContenders and compareOptical', () => {
  it('sorts by top rate and keeps unpublished reach as null', () => {
    const rows = opticalContenders();
    expect(rows.map((r) => r.id)).toEqual(['ciena', 'zte', 'cisco', 'nokia', 'infinera', 'huawei']);
    expect(rows.find((r) => r.id === 'huawei')!.maxReachKm).toBeNull();
    expect(rows.find((r) => r.id === 'ciena')!.reachAt800Km).toBe(2000);
  });

  it('scores no win where reach is unpublished on either side', () => {
    const rows = opticalContenders();
    const ciena = rows.find((r) => r.id === 'ciena')!;
    const huawei = rows.find((r) => r.id === 'huawei')!;
    const cmp = compareOptical(ciena, huawei);
    expect(cmp.find((r) => r.label.startsWith('Reach at'))!.winner).toBeNull();
    expect(cmp.find((r) => r.label === 'Top published rate')!.winner).toBe('a');
  });
});

describe('latestCienaNews', () => {
  it('returns newest-first Ciena items only', () => {
    const items = latestCienaNews(3);
    expect(items).toHaveLength(3);
    expect(items.every((i) => i.company === 'Ciena')).toBe(true);
    expect(items[0]!.date >= items[1]!.date).toBe(true);
  });
});
