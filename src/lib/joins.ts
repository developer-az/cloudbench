/**
 * Small pure helpers behind the inventory lesson: Ciena equipment joined to the wavelengths lit on it.
 * This is not a SQL engine: it only does the joins and groupings the lesson shows.
 * Capacity is whole Gb/s. Nothing here changes its inputs.
 */

export type Band = 'C' | 'L';
export type JoinKind = 'inner' | 'left';

/** One box in the inventory. The model names and capacities are Ciena's published figures. */
export interface Equipment {
  id: number;
  /** The made-up site the box sits in, as a map id such as MIL. */
  site: string;
  name: string;
  /** The published maximum capacity of the model, in Gb/s. */
  capacityG: number;
}

/** One row per wavelength lit on a box. */
export interface Wavelength {
  id: number;
  equipmentId: number;
  band: Band;
}

/** One row of equipment joined to wavelengths. A LEFT join gives empty wavelength fields to a box with none lit. */
export interface JoinedRow {
  equipmentId: number;
  name: string;
  capacityG: number;
  wavelengthId: number | null;
  band: Band | null;
}

export interface WavelengthCount {
  equipmentId: number;
  wavelengths: number;
}

/** One row of equipment joined to a per-box wavelength count. */
export interface CountedRow {
  equipmentId: number;
  name: string;
  capacityG: number;
  wavelengths: number | null;
}

export type Report =
  | { mode: 'raw'; rows: JoinedRow[]; total: number }
  | { mode: 'counted'; rows: CountedRow[]; total: number };

export const WHERE_COUNT_ERROR = 'ERROR: aggregate functions are not allowed in WHERE';

export function innerJoin(equipment: readonly Equipment[], wavelengths: readonly Wavelength[]): JoinedRow[] {
  const rows: JoinedRow[] = [];
  for (const box of equipment) {
    for (const wave of wavelengths) {
      if (wave.equipmentId !== box.id) continue;
      rows.push({
        equipmentId: box.id,
        name: box.name,
        capacityG: box.capacityG,
        wavelengthId: wave.id,
        band: wave.band,
      });
    }
  }
  return rows;
}

export function leftJoin(equipment: readonly Equipment[], wavelengths: readonly Wavelength[]): JoinedRow[] {
  const rows: JoinedRow[] = [];
  for (const box of equipment) {
    const matches = innerJoin([box], wavelengths);
    if (matches.length > 0) rows.push(...matches);
    else {
      rows.push({
        equipmentId: box.id,
        name: box.name,
        capacityG: box.capacityG,
        wavelengthId: null,
        band: null,
      });
    }
  }
  return rows;
}

/** How many times each box is repeated by an INNER join: the wavelengths lit on it, 0 included. */
export function copiesPerEquipment(
  equipment: readonly Equipment[],
  wavelengths: readonly Wavelength[],
): { equipmentId: number; copies: number }[] {
  return equipment.map((box) => ({
    equipmentId: box.id,
    copies: wavelengths.filter((wave) => wave.equipmentId === box.id).length,
  }));
}

export function sumCapacity(rows: readonly { capacityG: number }[]): number {
  return rows.reduce((sum, row) => sum + row.capacityG, 0);
}

/** GROUP BY equipment_id with COUNT(*), after an optional WHERE on the wavelength rows. Empty groups do not exist. */
export function wavelengthsPerEquipment(
  wavelengths: readonly Wavelength[],
  where?: (wave: Wavelength) => boolean,
): WavelengthCount[] {
  const counts = new Map<number, number>();
  for (const wave of wavelengths) {
    if (where && !where(wave)) continue;
    counts.set(wave.equipmentId, (counts.get(wave.equipmentId) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a - b)
    .map(([equipmentId, count]) => ({ equipmentId, wavelengths: count }));
}

/** HAVING COUNT(*) > min. */
export function having(groups: readonly WavelengthCount[], min: number): WavelengthCount[] {
  return groups.filter((group) => group.wavelengths > min);
}

/** Joins each box to its wavelength count, the "count first" fix. */
export function joinCounts(
  equipment: readonly Equipment[],
  counts: readonly WavelengthCount[],
  kind: JoinKind,
): CountedRow[] {
  const rows: CountedRow[] = [];
  for (const box of equipment) {
    const match = counts.find((count) => count.equipmentId === box.id);
    if (!match && kind === 'inner') continue;
    rows.push({
      equipmentId: box.id,
      name: box.name,
      capacityG: box.capacityG,
      wavelengths: match ? match.wavelengths : null,
    });
  }
  return rows;
}

export function report(
  equipment: readonly Equipment[],
  wavelengths: readonly Wavelength[],
  join: JoinKind,
  countFirst: boolean,
): Report {
  if (countFirst) {
    const rows = joinCounts(equipment, wavelengthsPerEquipment(wavelengths), join);
    return { mode: 'counted', rows, total: sumCapacity(rows) };
  }
  const rows = join === 'left' ? leftJoin(equipment, wavelengths) : innerJoin(equipment, wavelengths);
  return { mode: 'raw', rows, total: sumCapacity(rows) };
}

/** Boxes that do not appear in a result, for the "dropped" line. */
export function droppedEquipment(equipment: readonly Equipment[], rows: readonly { equipmentId: number }[]): Equipment[] {
  return equipment.filter((box) => !rows.some((row) => row.equipmentId === box.id));
}

/** "Millbrook · Waveserver 5 appears 3 times." for the current result. */
export function appearsText(name: string, count: number): string {
  if (count === 0) return `${name} is missing from this report.`;
  if (count === 1) return `${name} appears once.`;
  return `${name} appears ${count} times.`;
}

/** Gb/s as a person would say it: 12,800 Gb/s becomes 12.8 Tb/s. */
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
        'SELECT SUM(e.capacity_g)',
        'FROM equipment e',
        `${join} (`,
        '  SELECT equipment_id, COUNT(*) AS lit',
        '  FROM wavelengths',
        '  GROUP BY equipment_id',
        ') w ON w.equipment_id = e.id;',
      ].join('\n');
    }
    return ['SELECT SUM(e.capacity_g)', 'FROM equipment e', `${join} wavelengths w ON w.equipment_id = e.id;`].join('\n');
  }
  const lines = ['SELECT e.id, COUNT(*) AS lit', 'FROM equipment e INNER JOIN wavelengths w ON w.equipment_id = e.id'];
  if (state.whereCount) lines.push('WHERE COUNT(*) > 1');
  else if (state.where) lines.push("WHERE w.band = 'C'");
  lines.push('GROUP BY e.id');
  if (!state.whereCount && state.having) lines.push('HAVING COUNT(*) > 1');
  lines[lines.length - 1] += ';';
  return lines.join('\n');
}
