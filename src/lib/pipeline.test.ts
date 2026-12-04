import { describe, expect, it } from 'vitest';
import data from '../data/learn-pipeline.json';
import type { LearnPipelineModule } from '../types';
import {
  ALL_CHECKS,
  checkSchema,
  describeSources,
  ingest,
  load,
  runPipeline,
  transform,
  validate,
  type Enabled,
} from './pipeline';

const module = data as LearnPipelineModule;
const [day1, day2] = module.files as [(typeof module.files)[0], (typeof module.files)[0]];
const { expected, requiredOsnrDb } = module;
const opts = { expected, requiredOsnrDb };
const except = (check: keyof Enabled): Enabled => ({ ...ALL_CHECKS, [check]: false });
const rowsOf = (enabled: Enabled) => validate(ingest(day1), enabled);
const channel = (enabled: Enabled, name: string) => transform(rowsOf(enabled).passed, requiredOsnrDb).find((c) => c.channel === name)!;

describe('row checks on the first file', () => {
  it('passes 4 rows with every check on, and reports two healthy channels', () => {
    const { passed, rejected } = rowsOf(ALL_CHECKS);
    expect(passed.length).toBe(4);
    expect(rejected.length).toBe(3);
    const report = transform(passed, requiredOsnrDb);
    expect(report.map((l) => [l.channel, l.samples, l.minOsnrDb, l.maxRxDbm, l.marginDb])).toEqual([
      ['ASH-1 1-1-1', 2, 23, -12, 5],
      ['COL-1 1-1-1', 2, 20, -14, 2],
    ]);
  });

  it('shows what each missing check lets through', () => {
    const cases: [keyof Enabled, number, number, number][] = [
      ['unique', 5, 23, -14],
      ['range', 5, 23, 45],
      ['not-null', 5, 0, -14],
    ];
    for (const [check, rows, ashMinOsnr, colMaxRx] of cases) {
      const e = except(check);
      expect([check, rowsOf(e).passed.length, channel(e, 'ASH-1 1-1-1').minOsnrDb, channel(e, 'COL-1 1-1-1').maxRxDbm]).toEqual([
        check, rows, ashMinOsnr, colMaxRx,
      ]);
    }
  });

  it('a blank OSNR read as 0 makes a healthy channel look 18 dB below what it needs', () => {
    expect(channel(except('not-null'), 'ASH-1 1-1-1').marginDb).toBe(-18);
  });

  it('with no checks at all passes all 7 rows', () => {
    const none = { 'not-null': false, range: false, unique: false };
    expect(rowsOf(none).passed.length).toBe(7);
    expect(channel(none, 'COL-1 1-1-1').maxRxDbm).toBe(45);
  });

  it('rejects each planted row by the named check and no other', () => {
    expect(rowsOf(ALL_CHECKS).rejected.map((r) => [r.line, r.check])).toEqual([
      [5, 'not-null'],
      [6, 'range'],
      [7, 'unique'],
    ]);
  });

  it('gives each rejection a file, a line and a readable reason', () => {
    const { rejected } = rowsOf(ALL_CHECKS);
    for (const r of rejected) {
      expect(r.file).toBe('pm-2026-01-05.csv');
      expect(r.reason.length).toBeGreaterThan(8);
    }
    expect(rejected[0]!.reason).toBe('osnr_db is blank');
    expect(rejected[1]!.reason).toBe('rx_dbm is 45; a line port reports between -40 and 10 dBm');
    expect(rejected[2]!.reason).toBe('id 2 already appeared on line 3');
  });

  it('accounts for every row read', () => {
    for (const check of [undefined, 'unique', 'range', 'not-null'] as const) {
      const rows = ingest(day1);
      const { passed, rejected } = validate(rows, check ? except(check) : ALL_CHECKS);
      expect(passed.length + rejected.length).toBe(rows.length);
    }
  });
});

describe('lineage', () => {
  it('lists exactly the rows that make up each channel', () => {
    const { passed } = rowsOf(ALL_CHECKS);
    const report = transform(passed, requiredOsnrDb);
    for (const line of report) {
      const rows = passed.filter((r) => line.from.some((f) => f.file === r.file && f.line === r.line));
      expect(rows.length).toBe(line.from.length);
      expect(rows.every((r) => `${r.ne} ${r.port}` === line.channel)).toBe(true);
      expect(Math.min(...rows.map((r) => r.osnrDb))).toBe(line.minOsnrDb);
    }
    expect(report[0]!.from.map((f) => f.line)).toEqual([2, 3]);
  });

  it('reads the trace aloud', () => {
    expect(describeSources([{ file: 'a.csv', line: 2 }, { file: 'a.csv', line: 3 }])).toBe('lines 2 and 3 of a.csv');
    expect(describeSources([{ file: 'a.csv', line: 8 }])).toBe('line 8 of a.csv');
  });
});

describe('the renamed column', () => {
  it('fails the schema check with both names', () => {
    const failure = checkSchema(day2, expected)!;
    expect(failure.check).toBe('schema');
    expect(failure.reason).toBe('expected column osnr_db, found osnr');
  });

  it('passes once the mapping is given, and the first file passes untouched', () => {
    expect(checkSchema(day2, expected, { osnr: 'osnr_db' })).toBeNull();
    expect(checkSchema(day1, expected)).toBeNull();
  });

  it('stops the file and reads no rows when the header is wrong', () => {
    const run = runPipeline([day2], opts);
    expect(run.stopped.length).toBe(1);
    expect(run.rows.length).toBe(0);
    expect(run.warehouse.length).toBe(0);
  });

  it('with the check off, every OSNR reads blank', () => {
    const run = runPipeline([day2], { ...opts, schemaCheck: false });
    expect(run.rejected.map((r) => r.check)).toEqual(['not-null', 'not-null']);
  });
});

describe('loading', () => {
  const once = runPipeline([day1], { ...opts, mode: 'by-id' }).warehouse;

  it('by id twice equals once', () => {
    const twice = runPipeline([day1], { ...opts, mode: 'by-id', warehouse: once }).warehouse;
    expect(twice).toEqual(once);
    expect(once.length).toBe(4);
  });

  it('append twice doubles the rows', () => {
    const first = runPipeline([day1], { ...opts, mode: 'append' }).warehouse;
    const second = runPipeline([day1], { ...opts, mode: 'append', warehouse: first }).warehouse;
    expect(second.length).toBe(8);
  });

  it('holds 6 rows after both files', () => {
    const run = runPipeline([day1, day2], { ...opts, mapping: { osnr: 'osnr_db' }, mode: 'by-id' });
    expect(run.warehouse.length).toBe(6);
    expect(run.report.map((c) => [c.channel, c.samples])).toEqual([['ASH-1 1-1-1', 3], ['COL-1 1-1-1', 3]]);
  });

  it('replaces a row with the same id instead of adding one', () => {
    const changed = { ...once[0]!, osnrDb: 9 };
    const next = load(once, [changed], 'by-id');
    expect(next.length).toBe(once.length);
    expect(next[0]!.osnrDb).toBe(9);
  });
});

describe('inputs are not changed', () => {
  it('leaves the files and the warehouse alone', () => {
    const before = JSON.stringify(module.files);
    const warehouse = runPipeline([day1], opts).warehouse;
    const frozen = JSON.stringify(warehouse);
    runPipeline([day1, day2], { ...opts, mapping: { osnr: 'osnr_db' }, warehouse });
    transform(warehouse, requiredOsnrDb);
    expect(JSON.stringify(module.files)).toBe(before);
    expect(JSON.stringify(warehouse)).toBe(frozen);
  });
});
