/**
 * Small pure helpers behind the "Why a number on a report is wrong" lesson.
 * This is not a SQL engine: it only does the joins and groupings the lesson shows.
 * Money is whole dollars. Nothing here changes its inputs.
 */

export type BoxSize = 'small' | 'large';
export type JoinKind = 'inner' | 'left';

export interface Order {
  id: number;
  customer: string;
  total: number;
}

export interface Shipment {
  id: number;
  orderId: number;
  size: BoxSize;
}

/** One row of orders joined to shipments. A LEFT join gives empty shipment fields to unmatched orders. */
export interface JoinedRow {
  orderId: number;
  customer: string;
  total: number;
  shipmentId: number | null;
  size: BoxSize | null;
}

export interface BoxCount {
  orderId: number;
  boxes: number;
}

/** One row of orders joined to a per-order box count. */
export interface CountedRow {
  orderId: number;
  customer: string;
  total: number;
  boxes: number | null;
}

export type Report =
  | { mode: 'raw'; rows: JoinedRow[]; total: number }
  | { mode: 'counted'; rows: CountedRow[]; total: number };

export const WHERE_COUNT_ERROR = 'ERROR: aggregate functions are not allowed in WHERE';

export function innerJoin(orders: readonly Order[], shipments: readonly Shipment[]): JoinedRow[] {
  const rows: JoinedRow[] = [];
  for (const order of orders) {
    for (const shipment of shipments) {
      if (shipment.orderId !== order.id) continue;
      rows.push({
        orderId: order.id,
        customer: order.customer,
        total: order.total,
        shipmentId: shipment.id,
        size: shipment.size,
      });
    }
  }
  return rows;
}

export function leftJoin(orders: readonly Order[], shipments: readonly Shipment[]): JoinedRow[] {
  const rows: JoinedRow[] = [];
  for (const order of orders) {
    const matches = innerJoin([order], shipments);
    if (matches.length > 0) rows.push(...matches);
    else {
      rows.push({
        orderId: order.id,
        customer: order.customer,
        total: order.total,
        shipmentId: null,
        size: null,
      });
    }
  }
  return rows;
}

/** How many times each order is repeated by an INNER join: its number of shipments, 0 included. */
export function copiesPerOrder(
  orders: readonly Order[],
  shipments: readonly Shipment[],
): { orderId: number; copies: number }[] {
  return orders.map((order) => ({
    orderId: order.id,
    copies: shipments.filter((shipment) => shipment.orderId === order.id).length,
  }));
}

export function sumTotal(rows: readonly { total: number }[]): number {
  return rows.reduce((sum, row) => sum + row.total, 0);
}

/** GROUP BY order_id with COUNT(*), after an optional WHERE on the shipment rows. Empty groups do not exist. */
export function boxesPerOrder(
  shipments: readonly Shipment[],
  where?: (shipment: Shipment) => boolean,
): BoxCount[] {
  const counts = new Map<number, number>();
  for (const shipment of shipments) {
    if (where && !where(shipment)) continue;
    counts.set(shipment.orderId, (counts.get(shipment.orderId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([orderId, boxes]) => ({ orderId, boxes }));
}

/** HAVING COUNT(*) > minBoxes. */
export function having(groups: readonly BoxCount[], minBoxes: number): BoxCount[] {
  return groups.filter((group) => group.boxes > minBoxes);
}

/** Joins each order to its box count, the "count first" fix. */
export function joinCounts(
  orders: readonly Order[],
  counts: readonly BoxCount[],
  kind: JoinKind,
): CountedRow[] {
  const rows: CountedRow[] = [];
  for (const order of orders) {
    const match = counts.find((count) => count.orderId === order.id);
    if (!match && kind === 'inner') continue;
    rows.push({
      orderId: order.id,
      customer: order.customer,
      total: order.total,
      boxes: match ? match.boxes : null,
    });
  }
  return rows;
}

export function report(
  orders: readonly Order[],
  shipments: readonly Shipment[],
  join: JoinKind,
  countFirst: boolean,
): Report {
  if (countFirst) {
    const rows = joinCounts(orders, boxesPerOrder(shipments), join);
    return { mode: 'counted', rows, total: sumTotal(rows) };
  }
  const rows = join === 'left' ? leftJoin(orders, shipments) : innerJoin(orders, shipments);
  return { mode: 'raw', rows, total: sumTotal(rows) };
}

/** Orders that do not appear in a result, for the "dropped" line. */
export function droppedOrders(orders: readonly Order[], rows: readonly { orderId: number }[]): Order[] {
  return orders.filter((order) => !rows.some((row) => row.orderId === order.id));
}

/** "Cy appears 3 times." for the current result. */
export function appearsText(customer: string, count: number): string {
  if (count === 0) return `${customer} is missing from this report.`;
  if (count === 1) return `${customer} appears once.`;
  return `${customer} appears ${count} times.`;
}

export interface QueryState {
  kind: 'total' | 'groups';
  join: JoinKind;
  countFirst: boolean;
  where: boolean;
  having: boolean;
  /** Shows the mistake of putting the count in WHERE. Replaces the other filters. */
  whereCount: boolean;
}

/** The SQL for the lesson's current controls. The grouping query always uses INNER JOIN. */
export function queryText(state: QueryState): string {
  if (state.kind === 'total') {
    const join = state.join === 'left' ? 'LEFT JOIN' : 'INNER JOIN';
    if (state.countFirst) {
      return [
        'SELECT SUM(o.total)',
        'FROM orders o',
        `${join} (`,
        '  SELECT order_id, COUNT(*) AS boxes',
        '  FROM shipments',
        '  GROUP BY order_id',
        ') s ON s.order_id = o.id;',
      ].join('\n');
    }
    return ['SELECT SUM(o.total)', 'FROM orders o', `${join} shipments s ON s.order_id = o.id;`].join('\n');
  }
  const lines = ['SELECT o.id, COUNT(*) AS boxes', 'FROM orders o INNER JOIN shipments s ON s.order_id = o.id'];
  if (state.whereCount) lines.push('WHERE COUNT(*) > 1');
  else if (state.where) lines.push("WHERE s.size = 'small'");
  lines.push('GROUP BY o.id');
  if (!state.whereCount && state.having) lines.push('HAVING COUNT(*) > 1');
  lines[lines.length - 1] += ';';
  return lines.join('\n');
}
