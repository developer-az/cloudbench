import { describe, expect, it } from 'vitest';
import joinsRaw from '../data/learn-joins.json';
import type { LearnJoinsModule } from '../types';
import {
  appearsText,
  boxesPerOrder,
  copiesPerOrder,
  droppedOrders,
  having,
  innerJoin,
  joinCounts,
  leftJoin,
  queryText,
  report,
  sumTotal,
  type QueryState,
} from './joins';

const data = joinsRaw as LearnJoinsModule;
const { orders, shipments } = data;

const base: QueryState = {
  kind: 'total',
  join: 'inner',
  countFirst: false,
  where: false,
  having: false,
  whereCount: false,
};

const ids = (groups: { orderId: number }[]) => groups.map((group) => group.orderId);

describe('the report totals the lesson quotes', () => {
  it('adds up the orders alone to $75', () => {
    expect(orders.length).toBe(4);
    expect(sumTotal(orders)).toBe(75);
  });

  it('INNER join: 6 rows and $145', () => {
    const rows = innerJoin(orders, shipments);
    expect(rows.length).toBe(6);
    expect(sumTotal(rows)).toBe(145);
  });

  it('LEFT join: 7 rows and $155', () => {
    const rows = leftJoin(orders, shipments);
    expect(rows.length).toBe(7);
    expect(sumTotal(rows)).toBe(155);
  });

  it('count first, then LEFT join: 4 rows and $75', () => {
    const result = report(orders, shipments, 'left', true);
    expect(result.rows.length).toBe(4);
    expect(result.total).toBe(75);
  });

  it('count first, then INNER join: 3 rows and $65', () => {
    const result = report(orders, shipments, 'inner', true);
    expect(result.rows.length).toBe(3);
    expect(result.total).toBe(65);
  });

  it('report() with no fix matches the raw joins', () => {
    expect(report(orders, shipments, 'inner', false).total).toBe(145);
    expect(report(orders, shipments, 'left', false).total).toBe(155);
  });

  it('explains the INNER overcount exactly: 145 - 75 = 80 - 10', () => {
    // Ada counted twice (+20) and Cy three times (+60) is +80; Dee dropped is -10.
    expect(sumTotal(innerJoin(orders, shipments)) - sumTotal(orders)).toBe(80 - 10);
    // LEFT brings Dee back, so only the +80 remains.
    expect(sumTotal(leftJoin(orders, shipments)) - sumTotal(orders)).toBe(80);
  });
});

describe('copies and dropped orders', () => {
  it('counts 2, 1, 3, 0 copies', () => {
    expect(copiesPerOrder(orders, shipments).map((row) => row.copies)).toEqual([2, 1, 3, 0]);
  });

  it('leftJoin never returns fewer rows than orders has', () => {
    expect(leftJoin(orders, shipments).length).toBeGreaterThanOrEqual(orders.length);
    expect(leftJoin(orders, []).length).toBe(orders.length);
  });

  it('leaves empty shipment fields on the unmatched row', () => {
    const dee = leftJoin(orders, shipments).find((row) => row.customer === 'Dee')!;
    expect(dee.shipmentId).toBeNull();
    expect(dee.size).toBeNull();
  });

  it('names the order an INNER join drops, and none for LEFT', () => {
    expect(droppedOrders(orders, innerJoin(orders, shipments)).map((o) => o.customer)).toEqual(['Dee']);
    expect(droppedOrders(orders, leftJoin(orders, shipments))).toEqual([]);
  });

  it('says how often a customer appears', () => {
    expect(appearsText('Cy', 3)).toBe('Cy appears 3 times.');
    expect(appearsText('Ben', 1)).toBe('Ben appears once.');
    expect(appearsText('Dee', 0)).toBe('Dee is missing from this report.');
  });
});

describe('counting boxes first', () => {
  it('gives one row per order at most', () => {
    for (const kind of ['inner', 'left'] as const) {
      const rows = joinCounts(orders, boxesPerOrder(shipments), kind);
      expect(new Set(rows.map((row) => row.orderId)).size).toBe(rows.length);
    }
  });

  it('groups to 2, 1 and 3 boxes', () => {
    expect(boxesPerOrder(shipments)).toEqual([
      { orderId: 1, boxes: 2 },
      { orderId: 2, boxes: 1 },
      { orderId: 3, boxes: 3 },
    ]);
  });
});

describe('WHERE and HAVING', () => {
  it('HAVING alone returns orders 1 and 3', () => {
    expect(ids(having(boxesPerOrder(shipments), 1))).toEqual([1, 3]);
  });

  it('WHERE small boxes, then HAVING, returns order 3 only', () => {
    const small = boxesPerOrder(shipments, (shipment) => shipment.size === 'small');
    expect(ids(having(small, 1))).toEqual([3]);
  });

  it('the filtered groups change when WHERE changes, not only HAVING', () => {
    const small = boxesPerOrder(shipments, (shipment) => shipment.size === 'small');
    expect(small).toEqual([
      { orderId: 1, boxes: 1 },
      { orderId: 2, boxes: 1 },
      { orderId: 3, boxes: 2 },
    ]);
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

  it('adds the small-box WHERE only when ticked', () => {
    const groups: QueryState = { ...base, kind: 'groups' };
    expect(queryText({ ...groups, where: true })).toContain("WHERE s.size = 'small'");
    expect(queryText({ ...groups, where: false })).not.toContain('WHERE');
  });

  it('shows the WHERE COUNT(*) mistake instead of the other filters', () => {
    const text = queryText({ kind: 'groups', join: 'inner', countFirst: false, where: true, having: true, whereCount: true });
    expect(text).toContain('WHERE COUNT(*) > 1');
    expect(text).not.toContain('HAVING');
    expect(text).not.toContain('size');
  });

  it('always ends with one semicolon', () => {
    for (const state of [base, { ...base, kind: 'groups' as const, having: true }, { ...base, countFirst: true }]) {
      expect(queryText(state).match(/;/g)).toHaveLength(1);
      expect(queryText(state).endsWith(';')).toBe(true);
    }
  });
});

describe('the lesson copy agrees with the maths', () => {
  it('quotes the same totals the functions compute', () => {
    const plain = data.steps.map((step) => step.plain).join(' ');
    expect(plain).toContain(`$${sumTotal(orders)}`);
    expect(plain).toContain(`$${sumTotal(innerJoin(orders, shipments))}`);
  });
});

describe('inputs are not changed', () => {
  it('leaves orders and shipments as they were', () => {
    const before = JSON.stringify({ orders, shipments });
    innerJoin(orders, shipments);
    leftJoin(orders, shipments);
    copiesPerOrder(orders, shipments);
    having(boxesPerOrder(shipments, (s) => s.size === 'small'), 1);
    report(orders, shipments, 'left', true);
    droppedOrders(orders, []);
    expect(JSON.stringify({ orders, shipments })).toBe(before);
  });
});
