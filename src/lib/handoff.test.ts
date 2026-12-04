import { describe, expect, it } from 'vitest';
import data from '../data/learn-handoff.json';
import type { LearnHandoffModule } from '../types';
import { dayOf, dayOfUtcOnly, localTime, runCases, utcOffsetMinutes, weekdayIn, workdayUtc } from './handoff';

const module = data as LearnHandoffModule;
const { cases, people } = module;

describe('dayOf', () => {
  it('passes all three cases', () => {
    expect(runCases(dayOf, cases).map((r) => r.pass)).toEqual([true, true, true]);
  });

  it('gives YYYY-MM-DD, with zero padding', () => {
    expect(dayOf('2026-01-05T12:00:00Z', 'America/Toronto')).toBe('2026-01-05');
  });

  it('throws a clear error for an unknown zone and for a bad instant', () => {
    expect(() => dayOf('2026-03-01T00:00:00Z', 'Mars/Olympus')).toThrow('Unknown time zone: Mars/Olympus');
    expect(() => dayOf('not a time', 'Asia/Kolkata')).toThrow('Not a valid instant');
  });
});

describe('the UTC-only bug', () => {
  it('fails the two night cases and passes the daytime one', () => {
    expect(runCases(dayOfUtcOnly, cases).map((r) => r.pass)).toEqual([false, false, true]);
  });

  it('reports expected and received for a failing case', () => {
    const [first] = runCases(dayOfUtcOnly, cases);
    expect(first!.expected).toBe('2026-03-06');
    expect(first!.received).toBe('2026-03-07');
  });

  it('keeps every case instant as UTC so the lesson is reproducible', () => {
    for (const testCase of cases) expect(testCase.instant).toMatch(/Z$/);
  });
});

describe('local time', () => {
  it('gives 07:30 in Ottawa when it is 18:00 in Gurugram on 2026-03-02', () => {
    const instant = '2026-03-02T12:30:00Z';
    expect(localTime(instant, people.meera.zone)).toBe('18:00');
    expect(localTime(instant, people.noor.zone)).toBe('07:30');
  });

  it('puts each story moment where the copy says: Noor not yet at work at red, at work at green', () => {
    const at = (label: string) => module.steps.find((s) => s.label === label)!.instant;
    expect(localTime(at('Red'), people.noor.zone)).toBe('05:30');
    expect(localTime(at('Red'), people.meera.zone)).toBe('16:00');
    expect(localTime(at('Green'), people.noor.zone)).toBe('10:30');
    expect(localTime(at('Morning'), people.meera.zone)).toBe('09:00');
    expect(weekdayIn(at('Morning'), people.meera.zone)).toBe('Tuesday');
  });

  it('uses a 24-hour clock with no 24:00', () => {
    expect(localTime('2026-03-02T18:30:00Z', 'Asia/Kolkata')).toBe('00:00');
  });
});

describe('offsets and workdays', () => {
  it('knows India is +5:30 all year and Ottawa is -5 in winter and -4 in summer', () => {
    expect(utcOffsetMinutes('2026-03-02T12:00:00Z', 'Asia/Kolkata')).toBe(330);
    expect(utcOffsetMinutes('2026-03-02T12:00:00Z', 'America/Toronto')).toBe(-300);
    expect(utcOffsetMinutes('2026-07-02T12:00:00Z', 'America/Toronto')).toBe(-240);
  });

  it('puts the two 9-to-5 workdays almost entirely apart in UTC', () => {
    const gurugram = workdayUtc('2026-03-02T12:00:00Z', people.meera.zone);
    const ottawa = workdayUtc('2026-03-02T12:00:00Z', people.noor.zone);
    expect(gurugram).toEqual({ start: 3.5, end: 11.5 });
    expect(ottawa).toEqual({ start: 14, end: 22 });
    expect(Math.max(0, Math.min(gurugram.end, ottawa.end) - Math.max(gurugram.start, ottawa.start))).toBe(0);
  });
});

describe('the story data', () => {
  it('lists the checks this repository runs', () => {
    expect(module.checks).toEqual(['npm ci', 'npm test', 'npm run build']);
  });

  it('gives every step an instant', () => {
    for (const step of module.steps) expect(Number.isNaN(Date.parse(step.instant))).toBe(false);
  });
});
