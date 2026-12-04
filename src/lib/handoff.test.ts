import { describe, expect, it } from 'vitest';
import data from '../data/learn-handoff.json';
import type { LearnHandoffModule } from '../types';
import { dayOf, dayOfUtcOnly, localTime, runCases, weekdayIn } from './handoff';

const module = data as LearnHandoffModule;
const { cases, people } = module;

describe('dayOf', () => {
  it('passes all three cases', () => {
    expect(runCases(dayOf, cases).map((r) => r.pass)).toEqual([true, true, true]);
  });

  it('gives YYYY-MM-DD, with zero padding', () => {
    expect(dayOf('2026-01-05T12:00:00Z', 'America/Denver')).toBe('2026-01-05');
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
    expect(first!.expected).toBe('2026-03-01');
    expect(first!.received).toBe('2026-03-02');
  });

  it('keeps every case instant as UTC so the lesson is reproducible', () => {
    for (const testCase of cases) expect(testCase.instant).toMatch(/Z$/);
  });
});

describe('localTime', () => {
  it('gives 05:30 in Denver when it is 18:00 in Pune on 2026-03-02', () => {
    const instant = '2026-03-02T12:30:00Z';
    expect(localTime(instant, people.priya.zone)).toBe('18:00');
    expect(localTime(instant, people.mateo.zone)).toBe('05:30');
  });

  it('puts each story moment where the copy says: Mateo asleep at red, at work at green', () => {
    const at = (label: string) => module.steps.find((s) => s.label === label)!.instant;
    expect(localTime(at('Red'), people.mateo.zone)).toBe('03:30');
    expect(localTime(at('Red'), people.priya.zone)).toBe('16:00');
    expect(localTime(at('Green'), people.mateo.zone)).toBe('08:30');
    expect(localTime(at('Morning'), people.priya.zone)).toBe('09:00');
    expect(weekdayIn(at('Morning'), people.priya.zone)).toBe('Tuesday');
  });

  it('uses a 24-hour clock with no 24:00', () => {
    expect(localTime('2026-03-02T18:30:00Z', 'Asia/Kolkata')).toBe('00:00');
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
