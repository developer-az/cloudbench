import { describe, expect, it } from 'vitest';
import joinsRaw from '../data/learn-joins.json';
import type { LearnJoinsModule } from '../types';
import {
  appearsText,
  copiesPerService,
  droppedServices,
  formatRate,
  having,
  hopsPerService,
  innerJoin,
  joinCounts,
  leftJoin,
  queryText,
  report,
  sumRate,
  type QueryState,
} from './joins';

const data = joinsRaw as LearnJoinsModule;
const { services, hops } = data;

const base: QueryState = {
  kind: 'total',
  join: 'inner',
  countFirst: false,
  where: false,
  having: false,
  whereCount: false,
};

const ids = (groups: { serviceId: number }[]) => groups.map((group) => group.serviceId);

describe('the report totals the lesson quotes', () => {
  it('adds up the services alone to 2,900 Gb/s', () => {
    expect(services.length).toBe(4);
    expect(sumRate(services)).toBe(2900);
  });

  it('INNER join: 6 rows and 4,400 Gb/s', () => {
    const rows = innerJoin(services, hops);
    expect(rows.length).toBe(6);
    expect(sumRate(rows)).toBe(4400);
  });

  it('LEFT join: 7 rows and 4,500 Gb/s', () => {
    const rows = leftJoin(services, hops);
    expect(rows.length).toBe(7);
    expect(sumRate(rows)).toBe(4500);
  });

  it('count first, then LEFT join: 4 rows and 2,900 Gb/s', () => {
    const result = report(services, hops, 'left', true);
    expect(result.rows.length).toBe(4);
    expect(result.total).toBe(2900);
  });

  it('count first, then INNER join: 3 rows and 2,800 Gb/s', () => {
    const result = report(services, hops, 'inner', true);
    expect(result.rows.length).toBe(3);
    expect(result.total).toBe(2800);
  });

  it('report() with no fix matches the raw joins', () => {
    expect(report(services, hops, 'inner', false).total).toBe(4400);
    expect(report(services, hops, 'left', false).total).toBe(4500);
  });

  it('explains the INNER overcount exactly: 4,400 - 2,900 = 1,600 - 100', () => {
    // S2 is counted twice (+800) and S3 three times (+800), so +1,600; S4 is dropped (-100).
    expect(sumRate(innerJoin(services, hops)) - sumRate(services)).toBe(1600 - 100);
    expect(sumRate(leftJoin(services, hops)) - sumRate(services)).toBe(1600);
  });
});

describe('copies and dropped services', () => {
  it('counts 1, 2, 3, 0 copies', () => {
    expect(copiesPerService(services, hops).map((row) => row.copies)).toEqual([1, 2, 3, 0]);
  });

  it('leftJoin never returns fewer rows than services has', () => {
    expect(leftJoin(services, hops).length).toBeGreaterThanOrEqual(services.length);
    expect(leftJoin(services, []).length).toBe(services.length);
  });

  it('leaves empty hop fields on the unmatched row', () => {
    const pending = leftJoin(services, hops).find((row) => row.serviceId === 4)!;
    expect(pending.hopId).toBeNull();
    expect(pending.link).toBeNull();
    expect(pending.kind).toBeNull();
  });

  it('names the service an INNER join drops, and none for LEFT', () => {
    expect(droppedServices(services, innerJoin(services, hops)).map((s) => s.id)).toEqual([4]);
    expect(droppedServices(services, leftJoin(services, hops))).toEqual([]);
  });

  it('says how often a service appears', () => {
    expect(appearsText('Service S3', 3)).toBe('Service S3 appears 3 times.');
    expect(appearsText('Service S1', 1)).toBe('Service S1 appears once.');
    expect(appearsText('Service S4', 0)).toBe('Service S4 is missing from this report.');
  });

  it('says rates the way people do', () => {
    expect(formatRate(1600)).toBe('1.6 Tb/s');
    expect(formatRate(4400)).toBe('4.4 Tb/s');
    expect(formatRate(800)).toBe('800 Gb/s');
  });
});

describe('counting hops first', () => {
  it('gives one row per service at most', () => {
    for (const kind of ['inner', 'left'] as const) {
      const rows = joinCounts(services, hopsPerService(hops), kind);
      expect(new Set(rows.map((row) => row.serviceId)).size).toBe(rows.length);
    }
  });

  it('groups to 1, 2 and 3 hops', () => {
    expect(hopsPerService(hops)).toEqual([
      { serviceId: 1, hops: 1 },
      { serviceId: 2, hops: 2 },
      { serviceId: 3, hops: 3 },
    ]);
  });
});

describe('WHERE and HAVING', () => {
  it('HAVING alone returns services 2 and 3', () => {
    expect(ids(having(hopsPerService(hops), 1))).toEqual([2, 3]);
  });

  it('WHERE long-haul spans, then HAVING, returns service 3 only', () => {
    const longhaul = hopsPerService(hops, (hop) => hop.kind === 'longhaul');
    expect(ids(having(longhaul, 1))).toEqual([3]);
  });

  it('the filtered groups change when WHERE changes, not only HAVING', () => {
    const longhaul = hopsPerService(hops, (hop) => hop.kind === 'longhaul');
    expect(longhaul).toEqual([
      { serviceId: 2, hops: 1 },
      { serviceId: 3, hops: 2 },
    ]);
  });
});

describe('the data matches the topology', () => {
  it('every hop belongs to a service that exists', () => {
    for (const hop of hops) expect(services.some((s) => s.id === hop.serviceId)).toBe(true);
  });

  it('a link has one kind wherever it appears', () => {
    const kinds = new Map<string, string>();
    for (const hop of hops) {
      expect(kinds.get(hop.link) ?? hop.kind, hop.link).toBe(hop.kind);
      kinds.set(hop.link, hop.kind);
    }
  });
});

describe('queryText', () => {
  it('contains LEFT JOIN exactly when the switch says LEFT', () => {
    for (const countFirst of [false, true]) {
      expect(queryText({ ...base, join: 'left', countFirst })).toContain('LEFT JOIN');
      expect(queryText({ ...base, join: 'inner', countFirst })).not.toContain('LEFT JOIN');
      expect(queryText({ ...base, join: 'inner', countFirst })).toContain('INNER JOIN');
    }
  });

  it('contains HAVING exactly when that box is ticked', () => {
    const groups: QueryState = { ...base, kind: 'groups' };
    expect(queryText({ ...groups, having: true })).toContain('HAVING COUNT(*) > 1');
    expect(queryText({ ...groups, having: false })).not.toContain('HAVING');
    expect(queryText({ ...base, having: true })).not.toContain('HAVING');
  });

  it('adds the long-haul WHERE only when ticked', () => {
    const groups: QueryState = { ...base, kind: 'groups' };
    expect(queryText({ ...groups, where: true })).toContain("WHERE h.kind = 'longhaul'");
    expect(queryText({ ...groups, where: false })).not.toContain('WHERE');
  });

  it('shows the WHERE COUNT(*) mistake instead of the other filters', () => {
    const text = queryText({ kind: 'groups', join: 'inner', countFirst: false, where: true, having: true, whereCount: true });
    expect(text).toContain('WHERE COUNT(*) > 1');
    expect(text).not.toContain('HAVING');
    expect(text).not.toContain('longhaul');
  });

  it('always ends with one semicolon', () => {
    for (const state of [base, { ...base, kind: 'groups' as const, having: true }, { ...base, countFirst: true }]) {
      expect(queryText(state).match(/;/g)).toHaveLength(1);
      expect(queryText(state).endsWith(';')).toBe(true);
    }
  });
});

describe('inputs are not changed', () => {
  it('leaves services and hops as they were', () => {
    const before = JSON.stringify({ services, hops });
    innerJoin(services, hops);
    leftJoin(services, hops);
    copiesPerService(services, hops);
    having(hopsPerService(hops, (h) => h.kind === 'longhaul'), 1);
    report(services, hops, 'left', true);
    droppedServices(services, []);
    expect(JSON.stringify({ services, hops })).toBe(before);
  });
});
