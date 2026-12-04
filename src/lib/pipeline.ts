/**
 * A teaching model of ingest -> validate -> transform -> load. Money is integer cents.
 * Nothing here changes its inputs.
 */

export interface SourceFile {
  name: string;
  header: string[];
  lines: string[][];
}

export interface RawRow {
  file: string;
  /** Line in the file, counting the header as line 1. */
  line: number;
  cells: Record<string, string>;
}

export interface Sale {
  id: number;
  item: string;
  qty: number;
  priceCents: number;
  file: string;
  line: number;
}

export type RowCheck = 'not-null' | 'range' | 'unique';
export type CheckId = 'schema' | RowCheck;

export interface Rejection {
  file: string;
  line: number;
  check: CheckId;
  reason: string;
}

export interface ReportLine {
  item: string;
  qty: number;
  revenueCents: number;
  from: { file: string; line: number }[];
}

export type Enabled = Record<RowCheck, boolean>;
export type LoadMode = 'append' | 'by-id';

export const ALL_CHECKS: Enabled = { 'not-null': true, range: true, unique: true };

/** Maps a column name found in a file to the name the pipeline expects. */
export type ColumnMap = Record<string, string>;

export function ingest(file: SourceFile, mapping: ColumnMap = {}): RawRow[] {
  const names = file.header.map((name) => mapping[name] ?? name);
  return file.lines.map((cells, index) => ({
    file: file.name,
    line: index + 2,
    cells: Object.fromEntries(names.map((name, column) => [name, cells[column] ?? ''])),
  }));
}

/** Compares the header with the expected columns. Names both the expected and the found column. */
export function checkSchema(file: SourceFile, expected: readonly string[], mapping: ColumnMap = {}): Rejection | null {
  for (let column = 0; column < expected.length; column++) {
    const found = file.header[column] ?? '(nothing)';
    const seen = mapping[found] ?? found;
    if (seen !== expected[column]) {
      return {
        file: file.name,
        line: 1,
        check: 'schema',
        reason: `expected column ${expected[column]}, found ${found}`,
      };
    }
  }
  return null;
}

/** The row, read as numbers. A blank or missing cell reads as 0, which is how a bad row sneaks by. */
function toSale(row: RawRow): Sale {
  const number = (text: string | undefined) => (text && text.trim() !== '' ? Number(text) : 0);
  return {
    id: number(row.cells.id),
    item: row.cells.item ?? '',
    qty: number(row.cells.qty),
    priceCents: number(row.cells.price_cents),
    file: row.file,
    line: row.line,
  };
}

const REQUIRED = ['id', 'item', 'qty', 'price_cents'] as const;

export function validate(
  rows: readonly RawRow[],
  enabled: Enabled = ALL_CHECKS,
): { passed: Sale[]; rejected: Rejection[] } {
  const passed: Sale[] = [];
  const rejected: Rejection[] = [];
  const firstLine = new Map<number, number>();
  for (const row of rows) {
    const reject = (check: CheckId, reason: string) => rejected.push({ file: row.file, line: row.line, check, reason });
    const blank = REQUIRED.find((name) => (row.cells[name] ?? '').trim() === '');
    if (enabled['not-null'] && blank) {
      reject('not-null', `${blank} is blank`);
      continue;
    }
    const sale = toSale(row);
    // Zero passes on purpose: a blank read as 0 is the not-null lesson, so only not-null may stop it.
    if (enabled.range && (sale.qty < 0 || sale.priceCents < 0)) {
      reject('range', sale.qty < 0 ? `qty is ${sale.qty}; it cannot be negative` : `price_cents is ${sale.priceCents}; it cannot be negative`);
      continue;
    }
    const earlier = firstLine.get(sale.id);
    if (enabled.unique && earlier !== undefined) {
      reject('unique', `id ${sale.id} already appeared on line ${earlier}`);
      continue;
    }
    if (earlier === undefined) firstLine.set(sale.id, row.line);
    passed.push(sale);
  }
  return { passed, rejected };
}

/** One line per item, with the source rows that add up to it. */
export function transform(sales: readonly Sale[]): ReportLine[] {
  const lines = new Map<string, ReportLine>();
  for (const sale of sales) {
    const line = lines.get(sale.item) ?? { item: sale.item, qty: 0, revenueCents: 0, from: [] };
    line.qty += sale.qty;
    line.revenueCents += sale.qty * sale.priceCents;
    line.from.push({ file: sale.file, line: sale.line });
    lines.set(sale.item, line);
  }
  return [...lines.values()].sort((a, b) => a.item.localeCompare(b.item));
}

export function revenueCents(sales: readonly Sale[]): number {
  return sales.reduce((sum, sale) => sum + sale.qty * sale.priceCents, 0);
}

/** Appending repeats rows on a re-run. Loading by id replaces the row that has the same id. */
export function load(warehouse: readonly Sale[], sales: readonly Sale[], mode: LoadMode): Sale[] {
  if (mode === 'append') return [...warehouse, ...sales];
  const next = [...warehouse];
  for (const sale of sales) {
    const at = next.findIndex((row) => row.id === sale.id);
    if (at === -1) next.push(sale);
    else next[at] = sale;
  }
  return next;
}

export interface RunOptions {
  expected: readonly string[];
  enabled?: Enabled;
  /** When false the header is not compared and missing columns just read as blank. */
  schemaCheck?: boolean;
  mapping?: ColumnMap;
  mode?: LoadMode;
  warehouse?: readonly Sale[];
}

export interface RunResult {
  /** Files that stopped at the header check. */
  stopped: Rejection[];
  rows: RawRow[];
  passed: Sale[];
  rejected: Rejection[];
  report: ReportLine[];
  warehouse: Sale[];
}

export function runPipeline(files: readonly SourceFile[], options: RunOptions): RunResult {
  const enabled = options.enabled ?? ALL_CHECKS;
  const stopped: Rejection[] = [];
  const rows: RawRow[] = [];
  const passed: Sale[] = [];
  const rejected: Rejection[] = [];
  for (const file of files) {
    const failure = options.schemaCheck === false ? null : checkSchema(file, options.expected, options.mapping);
    if (failure) {
      stopped.push(failure);
      continue;
    }
    const fileRows = ingest(file, options.mapping);
    const result = validate(fileRows, enabled);
    rows.push(...fileRows);
    passed.push(...result.passed);
    rejected.push(...result.rejected);
  }
  return {
    stopped,
    rows,
    passed,
    rejected,
    report: transform(passed),
    warehouse: load(options.warehouse ?? [], passed, options.mode ?? 'by-id'),
  };
}

/** "lines 2 and 3 of sales-2026-01-05.csv" for a trace. */
export function describeSources(from: readonly { file: string; line: number }[]): string {
  const files = [...new Set(from.map((entry) => entry.file))];
  return files
    .map((file) => {
      const lines = from.filter((entry) => entry.file === file).map((entry) => entry.line);
      const list = lines.length < 2 ? `${lines[0]}` : `${lines.slice(0, -1).join(', ')} and ${lines[lines.length - 1]}`;
      return `${lines.length === 1 ? 'line' : 'lines'} ${list} of ${file}`;
    })
    .join('; ');
}
