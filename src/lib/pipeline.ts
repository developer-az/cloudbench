/**
 * A teaching model of ingest -> validate -> transform -> load for optical performance readings
 * (received power and OSNR, per line port). Nothing here changes its inputs.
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

export interface Reading {
  id: number;
  ne: string;
  port: string;
  rxDbm: number;
  osnrDb: number;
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

export interface ChannelLine {
  channel: string;
  samples: number;
  minOsnrDb: number;
  maxRxDbm: number;
  /** Lowest OSNR minus the OSNR the channel needs. Below zero means the channel is failing. */
  marginDb: number;
  from: { file: string; line: number }[];
}

export type Enabled = Record<RowCheck, boolean>;
export type LoadMode = 'append' | 'by-id';

export const ALL_CHECKS: Enabled = { 'not-null': true, range: true, unique: true };

/** Received power that a line port could plausibly report, in dBm. */
export const RX_RANGE = { min: -40, max: 10 } as const;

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
function toReading(row: RawRow): Reading {
  const number = (text: string | undefined) => (text && text.trim() !== '' ? Number(text) : 0);
  return {
    id: number(row.cells.id),
    ne: row.cells.ne ?? '',
    port: row.cells.port ?? '',
    rxDbm: number(row.cells.rx_dbm),
    osnrDb: number(row.cells.osnr_db),
    file: row.file,
    line: row.line,
  };
}

const REQUIRED = ['id', 'ne', 'port', 'rx_dbm', 'osnr_db'] as const;

export function validate(
  rows: readonly RawRow[],
  enabled: Enabled = ALL_CHECKS,
): { passed: Reading[]; rejected: Rejection[] } {
  const passed: Reading[] = [];
  const rejected: Rejection[] = [];
  const firstLine = new Map<number, number>();
  for (const row of rows) {
    const reject = (check: CheckId, reason: string) => rejected.push({ file: row.file, line: row.line, check, reason });
    const blank = REQUIRED.find((name) => (row.cells[name] ?? '').trim() === '');
    if (enabled['not-null'] && blank) {
      reject('not-null', `${blank} is blank`);
      continue;
    }
    const reading = toReading(row);
    // Zero passes on purpose: a blank read as 0 is the not-null lesson, so only not-null may stop it.
    if (enabled.range && (reading.rxDbm < RX_RANGE.min || reading.rxDbm > RX_RANGE.max)) {
      reject('range', `rx_dbm is ${reading.rxDbm}; a line port reports between ${RX_RANGE.min} and ${RX_RANGE.max} dBm`);
      continue;
    }
    if (enabled.range && reading.osnrDb < 0) {
      reject('range', `osnr_db is ${reading.osnrDb}; it cannot be negative`);
      continue;
    }
    const earlier = firstLine.get(reading.id);
    if (enabled.unique && earlier !== undefined) {
      reject('unique', `id ${reading.id} already appeared on line ${earlier}`);
      continue;
    }
    if (earlier === undefined) firstLine.set(reading.id, row.line);
    passed.push(reading);
  }
  return { passed, rejected };
}

/** One line per channel, with the source rows that make it up. */
export function transform(readings: readonly Reading[], requiredOsnrDb: number): ChannelLine[] {
  const lines = new Map<string, ChannelLine>();
  for (const reading of readings) {
    const channel = `${reading.ne} ${reading.port}`;
    const line = lines.get(channel) ?? {
      channel,
      samples: 0,
      minOsnrDb: Number.POSITIVE_INFINITY,
      maxRxDbm: Number.NEGATIVE_INFINITY,
      marginDb: 0,
      from: [],
    };
    line.samples += 1;
    line.minOsnrDb = Math.min(line.minOsnrDb, reading.osnrDb);
    line.maxRxDbm = Math.max(line.maxRxDbm, reading.rxDbm);
    line.marginDb = line.minOsnrDb - requiredOsnrDb;
    line.from.push({ file: reading.file, line: reading.line });
    lines.set(channel, line);
  }
  return [...lines.values()].sort((a, b) => a.channel.localeCompare(b.channel));
}

/** Appending repeats rows on a re-run. Loading by id replaces the row that has the same id. */
export function load(warehouse: readonly Reading[], readings: readonly Reading[], mode: LoadMode): Reading[] {
  if (mode === 'append') return [...warehouse, ...readings];
  const next = [...warehouse];
  for (const reading of readings) {
    const at = next.findIndex((row) => row.id === reading.id);
    if (at === -1) next.push(reading);
    else next[at] = reading;
  }
  return next;
}

export interface RunOptions {
  expected: readonly string[];
  requiredOsnrDb: number;
  enabled?: Enabled;
  /** When false the header is not compared and missing columns just read as blank. */
  schemaCheck?: boolean;
  mapping?: ColumnMap;
  mode?: LoadMode;
  warehouse?: readonly Reading[];
}

export interface RunResult {
  /** Files that stopped at the header check. */
  stopped: Rejection[];
  rows: RawRow[];
  passed: Reading[];
  rejected: Rejection[];
  report: ChannelLine[];
  warehouse: Reading[];
}

export function runPipeline(files: readonly SourceFile[], options: RunOptions): RunResult {
  const enabled = options.enabled ?? ALL_CHECKS;
  const stopped: Rejection[] = [];
  const rows: RawRow[] = [];
  const passed: Reading[] = [];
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
    report: transform(passed, options.requiredOsnrDb),
    warehouse: load(options.warehouse ?? [], passed, options.mode ?? 'by-id'),
  };
}

/** "lines 2 and 3 of pm-2026-01-05.csv" for a trace. */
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
