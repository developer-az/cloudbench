import { describe, expect, it } from 'vitest';
import {
  cloudContenders,
  compareCloud,
  compareOptical,
  latestCienaNews,
  opticalContenders,
  opticalContendersFor,
  opticalRateComparisons,
  opticalReach,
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
  it('only offers platforms with reach evidence for the chosen basis', () => {
    expect(opticalContendersFor('model').map(({ id }) => id)).toEqual(['ciena', 'infinera', 'nokia']);
    expect(opticalContendersFor('terrestrial').map(({ id }) => id)).toEqual(['ciena', 'cisco']);
  });

  it('sorts by listed rate without using unrelated reach to break ties', () => {
    const rows = opticalContenders();
    expect(rows.map((r) => r.id)).toEqual(['ciena', 'zte', 'cisco', 'huawei', 'infinera', 'nokia']);
  });

  it('scores only a matching modeled rate, and does not compare Ciena 1.6T with Nokia 1.2T', () => {
    const rows = opticalContenders();
    const ciena = rows.find((r) => r.id === 'ciena')!;
    const nokia = rows.find((r) => r.id === 'nokia')!;
    const cmp = compareOptical(ciena, nokia, 'model');
    expect(cmp.find((r) => r.label === 'Reach at 1.6 Tb/s')).toMatchObject({ a: '100 km', b: 'Not modeled', winner: null });
    expect(cmp.find((r) => r.label === 'Reach at 800 Gb/s')).toMatchObject({ a: '2,000 km', b: '2,019 km', winner: 'b' });
    expect(cmp.find((r) => r.label === 'Top listed rate')?.winner).toBeNull();
  });

  it('excludes subsea and model figures in the terrestrial lens, marking missing trials without a winner', () => {
    const [ciena, cisco, nokia] = ['ciena', 'cisco', 'nokia'].map((id) => opticalContenders().find((item) => item.id === id)!);
    const points = opticalReach('terrestrial');
    expect(points.every((point) => point.basis === 'trial' && point.medium === 'terrestrial')).toBe(true);
    expect(points.some((point) => point.km === 16_608)).toBe(false);
    const cmp = compareOptical(ciena!, cisco!, 'terrestrial');
    expect(cmp.find((r) => r.label === 'Reach at 800 Gb/s')).toMatchObject({ a: '2,104 km', b: '1,387 km', winner: null });
    expect(compareOptical(ciena!, nokia!, 'terrestrial').find((r) => r.label === 'Reach at 800 Gb/s')?.b).toBe('Not reported here');
  });

  it('reports a 19 km model advantage, an exact tie, and no winner for a self comparison', () => {
    const rows = opticalContenders();
    const ciena = rows.find((r) => r.id === 'ciena')!;
    const nokia = rows.find((r) => r.id === 'nokia')!;
    const byRate = opticalRateComparisons(ciena, nokia, 'model');
    expect(byRate.find(({ rate }) => rate === 800)).toMatchObject({
      av: [{ km: 2000 }], bv: [{ km: 2019 }], winner: 'b',
    });
    expect(byRate.find(({ rate }) => rate === 400)).toMatchObject({
      av: [{ km: 4000 }], bv: [{ km: 4000 }], winner: 'tie',
    });
    expect(opticalRateComparisons(ciena, ciena, 'model').every(({ winner }) => winner === null)).toBe(true);
  });

  it('keeps both Nokia platform IDs and compares their separate modeled reach tables', () => {
    const rows = opticalContenders();
    const nokia = rows.find((r) => r.id === 'nokia')!;
    const infinera = rows.find((r) => r.id === 'infinera')!;
    expect(nokia.platform).toBe('PSE-6s · 1830 PSS');
    expect(infinera.platform).toBe('ICE7 · GX G42');
    expect(compareOptical(nokia, infinera, 'model').find((r) => r.label === 'Reach at 800 Gb/s')).toMatchObject({
      a: '2,019 km', b: '3,000 km', winner: 'b',
    });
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
