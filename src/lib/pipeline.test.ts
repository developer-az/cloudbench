import { describe, expect, it } from 'vitest';
import data from '../data/learn-pipeline.json';
import type { LearnPipelineModule } from '../types';
import {
  ALL_CHECKS,
  checkSchema,
  describeSources,
  ingest,
  load,
  revenueCents,
  runPipeline,
  transform,
  validate,
  type Enabled,
} from './pipeline';

const module = data as LearnPipelineModule;
const [day1, day2] = module.files as [(typeof module.files)[0], (typeof module.files)[0]];
const expected = module.expected;
const except = (check: keyof Enabled): Enabled => ({ ...ALL_CHECKS, [check]: false });
const rowsOf = (enabled: Enabled) => validate(ingest(day1), enabled);

describe('row checks on the first file', () => {
  it('passes 4 rows worth $25.00 with every check on', () => {
    const { passed, rejected } = rowsOf(ALL_CHECKS);
    expect(passed.length).toBe(4);
    expect(revenueCents(passed)).toBe(2500);
    expect(rejected.length).toBe(3);
    const report = transform(passed);
    expect(report.map((l) => [l.item, l.qty, l.revenueCents])).toEqual([
      ['cookie', 5, 1000],
      ['muffin', 5, 1500],
    ]);
  });

  it('shows what each missing check lets through', () => {
    const cases: [keyof Enabled, number, number][] = [
      ['unique', 5, 2900],
      ['range', 5, 1900],
      ['not-null', 5, 2500],
    ];
    for (const [check, rows, cents] of cases) {
      const { passed } = rowsOf(except(check));
      expect([check, passed.length, revenueCents(passed)]).toEqual([check, rows, cents]);
    }
  });

  it('with no checks at all passes all 7 rows for $23.00', () => {
    const { passed } = rowsOf({ 'not-null': false, range: false, unique: false });
    expect(passed.length).toBe(7);
    expect(revenueCents(passed)).toBe(2300);
  });

  it('rejects each planted row by the named check and no other', () => {
    const { rejected } = rowsOf(ALL_CHECKS);
    expect(rejected.map((r) => [r.line, r.check])).toEqual([
      [5, 'not-null'],
      [6, 'range'],
      [7, 'unique'],
    ]);
  });

  it('gives each rejection a file, a line and a readable reason', () => {
    for (const r of rowsOf(ALL_CHECKS).rejected) {
      expect(r.file).toBe('sales-2026-01-05.csv');
      expect(r.reason.length).toBeGreaterThan(8);
    }
    expect(rowsOf(ALL_CHECKS).rejected[2]!.reason).toBe('id 2 already appeared on line 3');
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
  it('lists exactly the rows that add up to each figure', () => {
    const { passed } = rowsOf(ALL_CHECKS);
    const report = transform(passed);
    for (const line of report) {
      const rows = passed.filter((sale) => line.from.some((f) => f.file === sale.file && f.line === sale.line));
      expect(rows.length).toBe(line.from.length);
      expect(rows.every((sale) => sale.item === line.item)).toBe(true);
      expect(revenueCents(rows)).toBe(line.revenueCents);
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
    expect(failure.reason).toBe('expected column qty, found quantity');
  });

  it('passes once the mapping is given, and the first file passes untouched', () => {
    expect(checkSchema(day2, expected, { quantity: 'qty' })).toBeNull();
    expect(checkSchema(day1, expected)).toBeNull();
  });

  it('stops the file and reads no rows when the header is wrong', () => {
    const run = runPipeline([day2], { expected });
    expect(run.stopped.length).toBe(1);
    expect(run.rows.length).toBe(0);
    expect(run.warehouse.length).toBe(0);
  });

  it('with the check off, every quantity reads blank', () => {
    const run = runPipeline([day2], { expected, schemaCheck: false });
    expect(run.rejected.map((r) => r.check)).toEqual(['not-null', 'not-null']);
  });
});

describe('loading', () => {
  const once = runPipeline([day1], { expected, mode: 'by-id' }).warehouse;

  it('by id twice equals once', () => {
    const twice = runPipeline([day1], { expected, mode: 'by-id', warehouse: once }).warehouse;
    expect(twice).toEqual(once);
    expect([once.length, revenueCents(once)]).toEqual([4, 2500]);
  });

  it('append twice doubles rows and total', () => {
    const first = runPipeline([day1], { expected, mode: 'append' }).warehouse;
    const second = runPipeline([day1], { expected, mode: 'append', warehouse: first }).warehouse;
    expect([second.length, revenueCents(second)]).toEqual([8, 5000]);
  });

  it('holds 6 rows and $32.00 after both files', () => {
    const run = runPipeline([day1, day2], { expected, mapping: { quantity: 'qty' }, mode: 'by-id' });
    expect([run.warehouse.length, revenueCents(run.warehouse)]).toEqual([6, 3200]);
  });

  it('replaces a row with the same id instead of adding one', () => {
    const changed = { ...once[0]!, qty: 9 };
    const next = load(once, [changed], 'by-id');
    expect(next.length).toBe(once.length);
    expect(next[0]!.qty).toBe(9);
  });
});

describe('inputs are not changed', () => {
  it('leaves the files and the warehouse alone', () => {
    const before = JSON.stringify(module.files);
    const warehouse = runPipeline([day1], { expected }).warehouse;
    const frozen = JSON.stringify(warehouse);
    runPipeline([day1, day2], { expected, mapping: { quantity: 'qty' }, warehouse });
    transform(warehouse);
    expect(JSON.stringify(module.files)).toBe(before);
    expect(JSON.stringify(warehouse)).toBe(frozen);
  });
});
