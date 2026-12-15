/**
 * The Arena: one leaderboard and one head-to-head comparator built only from data the
 * site already sources. Cloud rows come from the Geekbench 6 snapshot in
 * cloud-benchmarks.json (the same pick-the-best-run rule the Bench act uses);
 * optical rows come from the vendor profiles and model reach tables. Nothing here
 * invents a score: a missing reach stays "Not published" and scores no win.
 */
import fieldNewsRaw from '../data/field-news.json';
import { CLOUD_BENCH, formatUsdNano } from './cloud-bench';
import type { FieldNewsItem, FieldNewsModule } from './field-news';
import { FIELD_POINTS, FIELD_ORDER, kmLabel, profileFor, rateLabel } from './field-act';
import type { FieldVendorId } from './field-act';
import { formatMonthly } from './money';

export const ARENA_HOURS = 730;

// ── Cloud leaderboard ────────────────────────────────────────────────────────

export interface CloudContender {
  instanceId: string;
  provider: string;
  instance: string;
  vcpu: number;
  memoryGb: number;
  processor: string;
  networkMaxGbps: number;
  hourlyNanoUsd: number;
  singleCore: number;
  multiCore: number;
  /** Multi-core points per USD/hr, derived from the two sourced figures above. */
  pointsPerDollar: number;
  monthlyNanoUsd: number;
  benchmarkId: string;
  benchmarkSourceId: string;
}

const num = (value: number, digits = 1): string =>
  value.toLocaleString('en-US', { maximumFractionDigits: digits });

export function cloudContenders(data = CLOUD_BENCH): CloudContender[] {
  const rows: CloudContender[] = [];
  for (const instance of data.instances) {
    const runs = data.benchmarks
      .filter(
        (b) =>
          b.instanceId === instance.id &&
          b.suite === 'Geekbench 6' &&
          Number.isFinite(b.multiCore) &&
          b.multiCore > 0 &&
          Number.isFinite(b.singleCore),
      )
      .sort((a, b) => b.multiCore - a.multiCore || b.singleCore - a.singleCore || (a.id < b.id ? -1 : 1));
    const best = runs[0];
    if (!best) continue;
    const hourlyUsd = instance.hourlyNanoUsd / 1e9;
    rows.push({
      instanceId: instance.id,
      provider: instance.provider,
      instance: instance.instance,
      vcpu: instance.vcpu,
      memoryGb: instance.memoryGb,
      processor: instance.specs.processor ?? 'Processor not stated',
      networkMaxGbps: instance.specs.networkGbps.max,
      hourlyNanoUsd: instance.hourlyNanoUsd,
      singleCore: best.singleCore,
      multiCore: best.multiCore,
      pointsPerDollar: Math.round((best.multiCore / hourlyUsd) * 10) / 10,
      monthlyNanoUsd: Math.round(instance.hourlyNanoUsd * ARENA_HOURS),
      benchmarkId: best.id,
      benchmarkSourceId: best.sourceId,
    });
  }
  return rows.sort((a, b) => b.multiCore - a.multiCore || b.singleCore - a.singleCore);
}

// ── Optical leaderboard ──────────────────────────────────────────────────────

export interface OpticalContender {
  id: FieldVendorId;
  name: string;
  platform: string;
  maxGbps: number;
  /** Reach published at the top rate, or null when the vendor publishes none. */
  maxReachKm: number | null;
  reachAt800Km: number | null;
  ownership: string;
  hq: string;
  record: string;
}

function reachAt(id: FieldVendorId, gbps: number): number | null {
  const rank = { model: 0, datasheet: 1, trial: 2, listed: 3 } as const;
  const point = FIELD_POINTS.filter((p) => p.vendorId === id && p.gbps === gbps && p.km !== null).sort(
    (a, b) => rank[a.basis] - rank[b.basis] || (b.km ?? 0) - (a.km ?? 0),
  )[0];
  return point?.km ?? null;
}

export function opticalContenders(): OpticalContender[] {
  return FIELD_ORDER.map((id) => {
    const profile = profileFor(id);
    return {
      id,
      name: profile.name,
      platform: profile.platform,
      maxGbps: profile.maxGbps,
      maxReachKm: profile.maxReachKm,
      reachAt800Km: reachAt(id, 800),
      ownership: profile.ownership,
      hq: profile.hq,
      record: profile.record,
    };
  }).sort(
    (a, b) =>
      b.maxGbps - a.maxGbps || (b.maxReachKm ?? -1) - (a.maxReachKm ?? -1) || a.name.localeCompare(b.name),
  );
}

// ── Head-to-head ─────────────────────────────────────────────────────────────

export type RowWinner = 'a' | 'b' | 'tie' | null;

export interface CompareRow {
  label: string;
  a: string;
  b: string;
  /** null = informational row, no win awarded. */
  winner: RowWinner;
}

function scored(label: string, av: number, bv: number, higherWins: boolean, fa: string, fb: string): CompareRow {
  if (av === bv) return { label, a: fa, b: fb, winner: 'tie' };
  const aWins = higherWins ? av > bv : av < bv;
  return { label, a: fa, b: fb, winner: aWins ? 'a' : 'b' };
}

export function compareCloud(a: CloudContender, b: CloudContender): CompareRow[] {
  return [
    scored('Geekbench 6 multi-core', a.multiCore, b.multiCore, true, num(a.multiCore), num(b.multiCore)),
    scored('Geekbench 6 single-core', a.singleCore, b.singleCore, true, num(a.singleCore), num(b.singleCore)),
    scored('Points per dollar / hr', a.pointsPerDollar, b.pointsPerDollar, true, num(a.pointsPerDollar), num(b.pointsPerDollar)),
    scored('List price', a.hourlyNanoUsd, b.hourlyNanoUsd, false, `${formatUsdNano(a.hourlyNanoUsd)}/hr`, `${formatUsdNano(b.hourlyNanoUsd)}/hr`),
    scored(`Monthly · ${ARENA_HOURS} h`, a.monthlyNanoUsd, b.monthlyNanoUsd, false, formatMonthly(a.monthlyNanoUsd), formatMonthly(b.monthlyNanoUsd)),
    scored('Published network, up to', a.networkMaxGbps, b.networkMaxGbps, true, `${a.networkMaxGbps} Gb/s`, `${b.networkMaxGbps} Gb/s`),
    { label: 'Size', a: `${a.vcpu} vCPU · ${a.memoryGb} GB`, b: `${b.vcpu} vCPU · ${b.memoryGb} GB`, winner: null },
    // First named SKU only: "Xeon Platinum 8473C / 8370C / 8573C" is one row, not three lines.
    { label: 'Processor', a: a.processor.split('/')[0]!.trim(), b: b.processor.split('/')[0]!.trim(), winner: null },
  ];
}

export function compareOptical(a: OpticalContender, b: OpticalContender): CompareRow[] {
  const reachRow = (label: string, av: number | null, bv: number | null): CompareRow =>
    av !== null && bv !== null
      ? scored(label, av, bv, true, kmLabel(av), kmLabel(bv))
      : { label, a: av !== null ? kmLabel(av) : 'Not published', b: bv !== null ? kmLabel(bv) : 'Not published', winner: null };
  return [
    scored('Top published rate', a.maxGbps, b.maxGbps, true, rateLabel(a.maxGbps), rateLabel(b.maxGbps)),
    reachRow(`Reach at ${rateLabel(a.maxGbps)}`, a.maxReachKm, b.maxReachKm),
    reachRow('Reach at 800G', a.reachAt800Km, b.reachAt800Km),
    { label: 'Platform', a: a.platform, b: b.platform, winner: null },
    { label: 'Ownership', a: a.ownership, b: b.ownership, winner: null },
    { label: 'Headquarters', a: a.hq, b: b.hq, winner: null },
    { label: 'Headline record', a: a.record, b: b.record, winner: null },
  ];
}

export function verdict(nameA: string, nameB: string, rows: readonly CompareRow[]): string {
  if (nameA === nameB) return 'Pick two different contenders to run the comparison.';
  const winsA = rows.filter((r) => r.winner === 'a').length;
  const winsB = rows.filter((r) => r.winner === 'b').length;
  const scoredRows = rows.filter((r) => r.winner !== null).length;
  if (winsA === winsB) return `Dead heat on the scored rows: ${winsA} wins each out of ${scoredRows}.`;
  const leader = winsA > winsB ? nameA : nameB;
  return `${leader} takes ${Math.max(winsA, winsB)} of ${scoredRows} scored rows (${winsA}–${winsB}).`;
}

// ── Ciena watch ──────────────────────────────────────────────────────────────

const fieldNews = fieldNewsRaw as unknown as FieldNewsModule;

/** Newest dated Ciena items from the sourced field-news file, newest first. */
export function latestCienaNews(limit = 3): FieldNewsItem[] {
  return fieldNews.items
    .filter((item) => item.company === 'Ciena')
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, limit);
}
