import { describe, expect, it } from 'vitest';
import cienaRaw from '../data/ciena.json';
import joinsRaw from '../data/learn-joins.json';
import type { CienaSnapshot, LearnJoinsModule } from '../types';
import {
  appearsText,
  copiesPerEquipment,
  droppedEquipment,
  formatRate,
  having,
  innerJoin,
  joinCounts,
  leftJoin,
  queryText,
  report,
  sumCapacity,
  wavelengthsPerEquipment,
  type QueryState,
} from './joins';

const data = joinsRaw as LearnJoinsModule;
const ciena = cienaRaw as CienaSnapshot;
const { equipment, wavelengths } = data;

const base: QueryState = {
  kind: 'total',
  join: 'inner',
  countFirst: false,
  where: false,
  having: false,
  whereCount: false,
};

const ids = (groups: { equipmentId: number }[]) => groups.map((group) => group.equipmentId);

describe('the equipment is real Ciena kit with published capacities', () => {
  const published: Record<string, RegExp> = {
    'Waveserver 5': /12\.8 Tb\/s/,
    'Waveserver Ai': /2\.4 Tb\/s/,
    '8192 Coherent Router': /14\.4 Tb\/s/,
  };

  it('names only models that are in the Ciena product list', () => {
    for (const box of equipment) {
      const model = Object.keys(published).find((name) => box.name.includes(name));
      expect(model, box.name).toBeTruthy();
      expect(ciena.products.some((p) => p.name === model || p.name.startsWith(model!)), model).toBe(true);
    }
  });

  it('uses the capacity Ciena publishes for each model', () => {
    for (const box of equipment) {
      const model = Object.keys(published).find((name) => box.name.includes(name))!;
      const spec = ciena.products.find((p) => p.name === model || p.name.startsWith(model))!.spec;
      const tbps = box.capacityG / 1000;
      expect(spec, `${box.name}: ${tbps} Tb/s`).toMatch(new RegExp(`${String(tbps).replace('.', '\\.')} Tb/s`));
    }
  });

  it('puts every box at a site on the map', () => {
    for (const box of equipment) expect(['MIL', 'NOR', 'EAS', 'SOU']).toContain(box.site);
  });
});

describe('the report totals the lesson quotes', () => {
  it('adds up the boxes alone to 42.4 Tb/s', () => {
    expect(equipment.length).toBe(4);
    expect(sumCapacity(equipment)).toBe(42400);
  });

  it('INNER join: 6 rows and 66.4 Tb/s', () => {
    const rows = innerJoin(equipment, wavelengths);
    expect(rows.length).toBe(6);
    expect(sumCapacity(rows)).toBe(66400);
  });

  it('LEFT join: 7 rows and 80.8 Tb/s', () => {
    const rows = leftJoin(equipment, wavelengths);
    expect(rows.length).toBe(7);
    expect(sumCapacity(rows)).toBe(80800);
  });

  it('count first, then LEFT join: 4 rows and 42.4 Tb/s', () => {
    const result = report(equipment, wavelengths, 'left', true);
    expect(result.rows.length).toBe(4);
    expect(result.total).toBe(42400);
  });

  it('count first, then INNER join: 3 rows and 28 Tb/s', () => {
    const result = report(equipment, wavelengths, 'inner', true);
    expect(result.rows.length).toBe(3);
    expect(result.total).toBe(28000);
  });

  it('report() with no fix matches the raw joins', () => {
    expect(report(equipment, wavelengths, 'inner', false).total).toBe(66400);
    expect(report(equipment, wavelengths, 'left', false).total).toBe(80800);
  });

  it('explains the INNER overcount exactly: 66,400 - 42,400 = 38,400 - 14,400', () => {
    // Millbrook is counted three times (+25,600) and Northgate twice (+12,800); Southbank is dropped (-14,400).
    expect(sumCapacity(innerJoin(equipment, wavelengths)) - sumCapacity(equipment)).toBe(38400 - 14400);
    expect(sumCapacity(leftJoin(equipment, wavelengths)) - sumCapacity(equipment)).toBe(38400);
  });
});

describe('copies and dropped boxes', () => {
  it('counts 3, 2, 1, 0 copies', () => {
    expect(copiesPerEquipment(equipment, wavelengths).map((row) => row.copies)).toEqual([3, 2, 1, 0]);
  });

  it('leftJoin never returns fewer rows than equipment has', () => {
    expect(leftJoin(equipment, wavelengths).length).toBeGreaterThanOrEqual(equipment.length);
    expect(leftJoin(equipment, []).length).toBe(equipment.length);
  });

  it('leaves empty wavelength fields on the unmatched row', () => {
    const pending = leftJoin(equipment, wavelengths).find((row) => row.equipmentId === 4)!;
    expect(pending.wavelengthId).toBeNull();
    expect(pending.band).toBeNull();
  });

  it('names the box an INNER join drops, and none for LEFT', () => {
    expect(droppedEquipment(equipment, innerJoin(equipment, wavelengths)).map((b) => b.id)).toEqual([4]);
    expect(droppedEquipment(equipment, leftJoin(equipment, wavelengths))).toEqual([]);
  });

  it('says how often a box appears', () => {
    expect(appearsText('Millbrook', 3)).toBe('Millbrook appears 3 times.');
    expect(appearsText('Eastvale', 1)).toBe('Eastvale appears once.');
    expect(appearsText('Southbank', 0)).toBe('Southbank is missing from this report.');
  });

  it('says rates the way people do', () => {
    expect(formatRate(12800)).toBe('12.8 Tb/s');
    expect(formatRate(66400)).toBe('66.4 Tb/s');
    expect(formatRate(800)).toBe('800 Gb/s');
  });
});

describe('counting wavelengths first', () => {
  it('gives one row per box at most', () => {
    for (const kind of ['inner', 'left'] as const) {
      const rows = joinCounts(equipment, wavelengthsPerEquipment(wavelengths), kind);
      expect(new Set(rows.map((row) => row.equipmentId)).size).toBe(rows.length);
    }
  });

  it('groups to 3, 2 and 1 wavelengths', () => {
    expect(wavelengthsPerEquipment(wavelengths)).toEqual([
      { equipmentId: 1, wavelengths: 3 },
      { equipmentId: 2, wavelengths: 2 },
      { equipmentId: 3, wavelengths: 1 },
    ]);
  });
});

describe('WHERE and HAVING', () => {
  it('HAVING alone returns boxes 1 and 2', () => {
    expect(ids(having(wavelengthsPerEquipment(wavelengths), 1))).toEqual([1, 2]);
  });

  it('WHERE C-band, then HAVING, returns box 1 only', () => {
    const cBand = wavelengthsPerEquipment(wavelengths, (w) => w.band === 'C');
    expect(ids(having(cBand, 1))).toEqual([1]);
  });

  it('the filtered groups change when WHERE changes, not only HAVING', () => {
    expect(wavelengthsPerEquipment(wavelengths, (w) => w.band === 'C')).toEqual([
      { equipmentId: 1, wavelengths: 2 },
      { equipmentId: 2, wavelengths: 1 },
      { equipmentId: 3, wavelengths: 1 },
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

  it('adds the C-band WHERE only when ticked', () => {
    const groups: QueryState = { ...base, kind: 'groups' };
    expect(queryText({ ...groups, where: true })).toContain("WHERE w.band = 'C'");
    expect(queryText({ ...groups, where: false })).not.toContain('WHERE');
  });

  it('shows the WHERE COUNT(*) mistake instead of the other filters', () => {
    const text = queryText({ kind: 'groups', join: 'inner', countFirst: false, where: true, having: true, whereCount: true });
    expect(text).toContain('WHERE COUNT(*) > 1');
    expect(text).not.toContain('HAVING');
    expect(text).not.toContain('band');
  });

  it('always ends with one semicolon', () => {
    for (const state of [base, { ...base, kind: 'groups' as const, having: true }, { ...base, countFirst: true }]) {
      expect(queryText(state).match(/;/g)).toHaveLength(1);
      expect(queryText(state).endsWith(';')).toBe(true);
    }
  });
});

describe('inputs are not changed', () => {
  it('leaves equipment and wavelengths as they were', () => {
    const before = JSON.stringify({ equipment, wavelengths });
    innerJoin(equipment, wavelengths);
    leftJoin(equipment, wavelengths);
    copiesPerEquipment(equipment, wavelengths);
    having(wavelengthsPerEquipment(wavelengths, (w) => w.band === 'C'), 1);
    report(equipment, wavelengths, 'left', true);
    droppedEquipment(equipment, []);
    expect(JSON.stringify({ equipment, wavelengths })).toBe(before);
  });
});
