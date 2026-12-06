/** Day-of-sale helpers for the time-zone handoff lesson. Nothing reads the real clock. */

export interface DayCase {
  name: string;
  /** An ISO instant ending in Z. */
  instant: string;
  /** An IANA time zone name. */
  zone: string;
  /** The calendar day where the sale happened, as YYYY-MM-DD. */
  expected: string;
}

export interface CaseResult extends DayCase {
  received: string;
  pass: boolean;
}

export type DayFn = (instant: string, zone: string) => string;

function formatter(zone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: zone, ...options });
  } catch {
    throw new Error(`Unknown time zone: ${zone}`);
  }
}

function parts(instant: string, zone: string, options: Intl.DateTimeFormatOptions): Record<string, string> {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) throw new Error(`Not a valid instant: ${instant}`);
  const found: Record<string, string> = {};
  for (const part of formatter(zone, options).formatToParts(date)) found[part.type] = part.value;
  return found;
}

/** The calendar day in that zone, as YYYY-MM-DD. */
export function dayOf(instant: string, zone: string): string {
  const { year, month, day } = parts(instant, zone, { year: 'numeric', month: '2-digit', day: '2-digit' });
  return `${year}-${month}-${day}`;
}

/** The buggy version: it reads the UTC date and ignores where the sale happened. Kept so the page can run it. */
export function dayOfUtcOnly(instant: string, _zone?: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) throw new Error(`Not a valid instant: ${instant}`);
  return date.toISOString().slice(0, 10);
}

export function runCases(fn: DayFn, cases: readonly DayCase[]): CaseResult[] {
  return cases.map((testCase) => {
    const received = fn(testCase.instant, testCase.zone);
    return { ...testCase, received, pass: received === testCase.expected };
  });
}

/** HH:mm on a 24-hour clock in that zone. */
export function localTime(instant: string, zone: string): string {
  const { hour, minute } = parts(instant, zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${hour}:${minute}`;
}

/** Minutes the zone is ahead of UTC at that instant, so India reads +330 and Ottawa in winter -300. */
export function utcOffsetMinutes(instant: string, zone: string): number {
  const p = parts(instant, zone, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const local = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
  const utc = new Date(instant).setUTCSeconds(0, 0);
  return Math.round((local - utc) / 60000);
}

/**
 * The hours of the UTC day (0 to 24) when a 09:00 to 17:00 local workday falls, for the zone's
 * offset at that instant. A workday can wrap past midnight UTC, so `start` may be negative.
 */
export function workdayUtc(instant: string, zone: string): { start: number; end: number } {
  const offsetHours = utcOffsetMinutes(instant, zone) / 60;
  return { start: 9 - offsetHours, end: 17 - offsetHours };
}

/** The weekday name in that zone, for the two-clock display. */
export function weekdayIn(instant: string, zone: string): string {
  return parts(instant, zone, { weekday: 'long' }).weekday!;
}
