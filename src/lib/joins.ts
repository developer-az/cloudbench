/**
 * Small pure helpers behind the network inventory lesson: services joined to the spans they cross.
 * This is not a SQL engine: it only does the joins and groupings the lesson shows.
 * Bandwidth is whole Gb/s. Nothing here changes its inputs.
 */

export type SpanKind = 'metro' | 'longhaul';
export type JoinKind = 'inner' | 'left';

export interface Service {
  id: number;
  name: string;
  rateG: number;
}

/** One row per span a service crosses. */
export interface Hop {
  id: number;
  serviceId: number;
  link: string;
  kind: SpanKind;
}

/** One row of services joined to hops. A LEFT join gives empty hop fields to a service with no path yet. */
export interface JoinedRow {
  serviceId: number;
  name: string;
  rateG: number;
  hopId: number | null;
  link: string | null;
  kind: SpanKind | null;
}

export interface HopCount {
  serviceId: number;
  hops: number;
}

/** One row of services joined to a per-service hop count. */
export interface CountedRow {
  serviceId: number;
  name: string;
  rateG: number;
  hops: number | null;
}

export type Report =
  | { mode: 'raw'; rows: JoinedRow[]; total: number }
  | { mode: 'counted'; rows: CountedRow[]; total: number };

export const WHERE_COUNT_ERROR = 'ERROR: aggregate functions are not allowed in WHERE';

export function innerJoin(services: readonly Service[], hops: readonly Hop[]): JoinedRow[] {
  const rows: JoinedRow[] = [];
  for (const service of services) {
    for (const hop of hops) {
      if (hop.serviceId !== service.id) continue;
      rows.push({
        serviceId: service.id,
        name: service.name,
        rateG: service.rateG,
        hopId: hop.id,
        link: hop.link,
        kind: hop.kind,
      });
    }
  }
  return rows;
}

export function leftJoin(services: readonly Service[], hops: readonly Hop[]): JoinedRow[] {
  const rows: JoinedRow[] = [];
  for (const service of services) {
    const matches = innerJoin([service], hops);
    if (matches.length > 0) rows.push(...matches);
    else {
      rows.push({
        serviceId: service.id,
        name: service.name,
        rateG: service.rateG,
        hopId: null,
        link: null,
        kind: null,
      });
    }
  }
  return rows;
}

/** How many times each service is repeated by an INNER join: the spans it crosses, 0 included. */
export function copiesPerService(
  services: readonly Service[],
  hops: readonly Hop[],
): { serviceId: number; copies: number }[] {
  return services.map((service) => ({
    serviceId: service.id,
    copies: hops.filter((hop) => hop.serviceId === service.id).length,
  }));
}

export function sumRate(rows: readonly { rateG: number }[]): number {
  return rows.reduce((sum, row) => sum + row.rateG, 0);
}

/** GROUP BY service_id with COUNT(*), after an optional WHERE on the hop rows. Empty groups do not exist. */
export function hopsPerService(
  hops: readonly Hop[],
  where?: (hop: Hop) => boolean,
): HopCount[] {
  const counts = new Map<number, number>();
  for (const hop of hops) {
    if (where && !where(hop)) continue;
    counts.set(hop.serviceId, (counts.get(hop.serviceId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([serviceId, count]) => ({ serviceId, hops: count }));
}

/** HAVING COUNT(*) > minHops. */
export function having(groups: readonly HopCount[], minHops: number): HopCount[] {
  return groups.filter((group) => group.hops > minHops);
}

/** Joins each service to its hop count, the "count first" fix. */
export function joinCounts(
  services: readonly Service[],
  counts: readonly HopCount[],
  kind: JoinKind,
): CountedRow[] {
  const rows: CountedRow[] = [];
  for (const service of services) {
    const match = counts.find((count) => count.serviceId === service.id);
    if (!match && kind === 'inner') continue;
    rows.push({
      serviceId: service.id,
      name: service.name,
      rateG: service.rateG,
      hops: match ? match.hops : null,
    });
  }
  return rows;
}

export function report(
  services: readonly Service[],
  hops: readonly Hop[],
  join: JoinKind,
  countFirst: boolean,
): Report {
  if (countFirst) {
    const rows = joinCounts(services, hopsPerService(hops), join);
    return { mode: 'counted', rows, total: sumRate(rows) };
  }
  const rows = join === 'left' ? leftJoin(services, hops) : innerJoin(services, hops);
  return { mode: 'raw', rows, total: sumRate(rows) };
}

/** Services that do not appear in a result, for the "dropped" line. */
export function droppedServices(services: readonly Service[], rows: readonly { serviceId: number }[]): Service[] {
  return services.filter((service) => !rows.some((row) => row.serviceId === service.id));
}

/** "Service S3 appears 3 times." for the current result. */
export function appearsText(name: string, count: number): string {
  if (count === 0) return `${name} is missing from this report.`;
  if (count === 1) return `${name} appears once.`;
  return `${name} appears ${count} times.`;
}

/** Gb/s as a person would say it: 1,600 Gb/s becomes 1.6 Tb/s. */
export function formatRate(rateG: number): string {
  if (rateG >= 1000) return `${Number((rateG / 1000).toFixed(2))} Tb/s`;
  return `${rateG} Gb/s`;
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
        'SELECT SUM(s.rate_g)',
        'FROM services s',
        `${join} (`,
        '  SELECT service_id, COUNT(*) AS hops',
        '  FROM hops',
        '  GROUP BY service_id',
        ') h ON h.service_id = s.id;',
      ].join('\n');
    }
    return ['SELECT SUM(s.rate_g)', 'FROM services s', `${join} hops h ON h.service_id = s.id;`].join('\n');
  }
  const lines = ['SELECT s.id, COUNT(*) AS hops', 'FROM services s INNER JOIN hops h ON h.service_id = s.id'];
  if (state.whereCount) lines.push('WHERE COUNT(*) > 1');
  else if (state.where) lines.push("WHERE h.kind = 'longhaul'");
  lines.push('GROUP BY s.id');
  if (!state.whereCount && state.having) lines.push('HAVING COUNT(*) > 1');
  lines[lines.length - 1] += ';';
  return lines.join('\n');
}
