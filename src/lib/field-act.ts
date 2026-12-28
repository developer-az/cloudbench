/**
 * Evidence and pure helpers for Act 04 / Field: six optical vendors on one speed-against-reach chart.
 * Reach only appears where a table, trial or data sheet gives one; a rate without a published reach stays
 * a rate. Nothing here feeds the cost model.
 */
import fieldNewsRaw from '../data/field-news.json';
import opticalRaw from '../data/optical.json';
import showcaseRaw from '../data/ciena-showcase.json';
import vendorsRaw from '../data/vendors.json';
import type { CienaShowcaseModule, OpticalRate, OpticalVendor, OpticalVendorProfile, ShowcaseSource, VendorSnapshot } from '../types';
import type { FieldNewsModule } from './field-news';

const vendorSnapshot = vendorsRaw as VendorSnapshot;
const optical = opticalRaw as OpticalVendor[];
const showcase = showcaseRaw as CienaShowcaseModule;
const fieldNews = fieldNewsRaw as FieldNewsModule;

export const FIELD_ORDER = ['ciena', 'nokia', 'infinera', 'cisco', 'huawei', 'zte'] as const;
export type FieldVendorId = (typeof FIELD_ORDER)[number];

/**
 * model: the site's cost-model reach table. trial: a dated field trial. datasheet: a vendor data-sheet
 * figure. listed: a rate the vendor publishes with no reach attached.
 */
export type ReachBasis = 'model' | 'trial' | 'datasheet' | 'listed';

export interface FieldPoint {
  vendorId: FieldVendorId;
  gbps: number;
  /** Null when no reach is published for this rate. */
  km: number | null;
  /** The source states the reach as a floor ("beyond 18,000 km"). */
  atLeast?: boolean;
  basis: ReachBasis;
  medium?: 'terrestrial' | 'subsea';
  label: string;
  /** Short mark label for the chart. */
  short: string;
  date?: string;
  sourceIds: string[];
}

/** Sources read for this act that are not yet in src/data. */
export const VERIFIED_SOURCES: ShowcaseSource[] = [
  {
    id: 'cisco-ncs1014-reach',
    label: 'Cisco NCS 1014 2.4T line card data sheet',
    url: 'https://www.cisco.com/c/en/us/products/collateral/optical-networking/network-convergence-system-1000-series/ncs-1014c-band-transponder-line-card-ds.html',
    published: 'Living page',
    readOn: '2026-12-10',
    supports:
      'Trunk rate 400G to 1.2T in 100G steps; unregenerated 400GE subsea transmission beyond 18,000 km. No reach is stated at 1.2T.',
  },
  {
    id: 'lightwave-windstream-2024',
    label: 'Lightwave: Windstream Wholesale and Cisco demonstrate 1 Tbps over 1,100 km',
    url: 'https://www.lightwaveonline.com/home/article/14303776/windstream-wholesale-and-cisco-demonstrate-1-tbps-wavelength-over-11-km',
    published: '17 January 2024',
    readOn: '2026-12-10',
    supports:
      'Trial on Windstream ICON with the NCS 1014 and Acacia CIM 8: 1 Tb/s over 1,100 km, 800G over 1,387 km, 600G over 2,774 km.',
  },
];

const profiles = new Map(vendorSnapshot.vendors.map((vendor) => [vendor.id, vendor]));

export function profileFor(id: FieldVendorId): OpticalVendorProfile {
  const profile = profiles.get(id);
  if (!profile) throw new Error(`field-act: no vendor profile for "${id}"`);
  return profile;
}

const profileSources: ShowcaseSource[] = vendorSnapshot.vendors.map((vendor) => ({
  id: `profile-${vendor.id}`,
  label: `${vendor.name} profile source`,
  url: vendor.source,
  published: 'Living page',
  readOn: vendorSnapshot.retrievedAt,
  supports: 'Ownership, HQ, platform, portfolio and record in the exhibit vendor profile.',
}));

const modelSources: ShowcaseSource[] = optical.map((vendor) => ({
  id: `model-${vendor.id}`,
  label: `${vendor.name} ${vendor.platform}: cost-model reach table`,
  url: vendor.source,
  published: 'Site model',
  readOn: vendorSnapshot.retrievedAt,
  supports: vendor.note,
}));

const sourceById = new Map<string, ShowcaseSource>();
for (const source of [
  ...showcase.sources,
  ...fieldNews.sources,
  ...VERIFIED_SOURCES,
  ...profileSources,
  ...modelSources,
]) {
  if (!sourceById.has(source.id)) sourceById.set(source.id, source);
}

export function sourceFor(id: string): ShowcaseSource {
  const source = sourceById.get(id);
  if (!source) throw new Error(`field-act: unknown source "${id}"`);
  return source;
}

export const sourcesFor = (ids: readonly string[]): ShowcaseSource[] => ids.map(sourceFor);

const modelPoints: FieldPoint[] = optical.flatMap((vendor) =>
  vendor.rates.map((rate) => ({
    vendorId: vendor.id as FieldVendorId,
    gbps: rate.gbps,
    km: rate.reachKm,
    basis: 'model' as const,
    label: `${vendor.platform} in the site cost-model reach table`,
    short: `${rate.reachKm.toLocaleString('en-US')} km`,
    sourceIds: [`model-${vendor.id}`],
  })),
);

const publishedPoints: FieldPoint[] = [
  {
    vendorId: 'ciena',
    gbps: 800,
    km: 16_608,
    basis: 'trial',
    medium: 'subsea',
    label: 'Meta Bifrost submarine trial, WaveLogic 6 Extreme',
    short: 'Bifrost',
    date: '18 Mar 2026',
    sourceIds: ['meta-800g-field'],
  },
  {
    vendorId: 'ciena',
    gbps: 800,
    km: 2_104,
    basis: 'trial',
    medium: 'terrestrial',
    label: 'Internet2 terrestrial trial, WaveLogic 6 Nano pluggable',
    short: 'Internet2',
    date: '17 Nov 2026',
    sourceIds: ['internet2-2104'],
  },
  {
    vendorId: 'cisco',
    gbps: 1000,
    km: 1_100,
    basis: 'trial',
    medium: 'terrestrial',
    label: 'Windstream trial, NCS 1014 with Acacia CIM 8',
    short: 'Windstream',
    date: '17 Jan 2024',
    sourceIds: ['lightwave-windstream-2024'],
  },
  {
    vendorId: 'cisco',
    gbps: 800,
    km: 1_387,
    basis: 'trial',
    medium: 'terrestrial',
    label: 'Windstream trial, NCS 1014 with Acacia CIM 8',
    short: '',
    date: '17 Jan 2024',
    sourceIds: ['lightwave-windstream-2024'],
  },
  {
    vendorId: 'cisco',
    gbps: 600,
    km: 2_774,
    basis: 'trial',
    medium: 'terrestrial',
    label: 'Windstream trial, NCS 1014 with Acacia CIM 8',
    short: '',
    date: '17 Jan 2024',
    sourceIds: ['lightwave-windstream-2024'],
  },
  {
    vendorId: 'cisco',
    gbps: 400,
    km: 18_000,
    atLeast: true,
    basis: 'datasheet',
    label: 'NCS 1014 data sheet: unregenerated 400GE subsea beyond 18,000 km',
    short: 'Subsea, data sheet',
    sourceIds: ['cisco-ncs1014-reach'],
  },
  {
    vendorId: 'cisco',
    gbps: 1200,
    km: null,
    basis: 'listed',
    label: 'NCS 1014 data sheet top trunk rate; no reach stated at 1.2T',
    short: 'Cisco 1.2T',
    sourceIds: ['cisco-ncs1014-reach'],
  },
  {
    vendorId: 'huawei',
    gbps: 1200,
    km: null,
    basis: 'listed',
    label: 'OptiX OSN 9800: 400G to 1.2T programmable; reach not published',
    short: 'Huawei 1.2T',
    sourceIds: ['huawei-osn'],
  },
  {
    vendorId: 'zte',
    gbps: 1600,
    km: null,
    basis: 'listed',
    label: 'ZXONE 9700 lists 1.6T; reach not published',
    short: 'ZTE 1.6T listed',
    sourceIds: ['zte-zxone'],
  },
  {
    vendorId: 'zte',
    gbps: 1200,
    km: null,
    basis: 'listed',
    label: '1.2T single-wavelength live test with Turkcell (2024); reach not published',
    short: 'ZTE 1.2T live',
    sourceIds: ['profile-zte'],
  },
];

export const FIELD_POINTS: FieldPoint[] = [...modelPoints, ...publishedPoints];

export const MODELED_VENDORS: OpticalVendor[] = optical.filter((vendor) =>
  (FIELD_ORDER as readonly string[]).includes(vendor.id),
);

export interface FieldStatus {
  text: string;
  sourceIds: string[];
}

/** Ownership changes and deals the exhibit can source; vendors with none say so. */
export const FIELD_STATUS: Record<FieldVendorId, FieldStatus> = {
  ciena: {
    text: 'Independent. Completed the Nubis Communications acquisition on 7 Oct 2025.',
    sourceIds: ['nubis-completion'],
  },
  nokia: {
    text: 'Completed the acquisition of Infinera on 28 Feb 2025.',
    sourceIds: ['nokia-infinera-close'],
  },
  infinera: {
    text: 'Part of Nokia since 28 Feb 2025; ICE7 is kept as a separate platform in the site model.',
    sourceIds: ['nokia-infinera-close', 'model-infinera'],
  },
  cisco: {
    text: 'Coherent optics come from Acacia (CIM 8). No deal dates in this exhibit’s sources.',
    sourceIds: ['lightwave-windstream-2024'],
  },
  huawei: {
    text: 'No acquisitions or ownership changes in this exhibit’s sources.',
    sourceIds: [],
  },
  zte: {
    text: 'No acquisitions or ownership changes in this exhibit’s sources.',
    sourceIds: [],
  },
};

/** Sourced headline records; Cisco's is replaced by what its cited pages actually state. */
export function recordFor(id: FieldVendorId): string {
  if (id === 'cisco') return '1 Tb/s over 1,100 km with Windstream (trial, Jan 2024); 400GE subsea beyond 18,000 km (data sheet)';
  return profileFor(id).record;
}

/** The profile, model and trial sources behind a vendor's spotlight, de-duplicated, profile first. */
export function vendorSourceIds(id: FieldVendorId): string[] {
  const ids = [
    `profile-${id}`,
    ...FIELD_STATUS[id].sourceIds,
    ...FIELD_POINTS.filter((point) => point.vendorId === id).flatMap((point) => point.sourceIds),
  ];
  return [...new Set(ids)];
}

/** 1.2 Tb/s, 800 Gb/s. */
export function rateLabel(gbps: number): string {
  if (gbps >= 1000) return `${Number((gbps / 1000).toFixed(2))} Tb/s`;
  return `${gbps} Gb/s`;
}

/** 1.2T, 800G, for axis ticks. */
export function rateShort(gbps: number): string {
  if (gbps >= 1000) return `${Number((gbps / 1000).toFixed(2))}T`;
  return `${gbps}G`;
}

export const kmLabel = (km: number, atLeast = false): string =>
  `${atLeast ? '>' : ''}${km.toLocaleString('en-US')} km`;

/** A log10 scale from [min, max] onto [start, end]. */
export function logScale(min: number, max: number, start: number, end: number): (value: number) => number {
  if (!(min > 0) || !(max > min)) throw new Error('logScale needs 0 < min < max');
  const lo = Math.log10(min);
  const span = Math.log10(max) - lo;
  return (value: number) => start + ((Math.log10(Math.max(value, min)) - lo) / span) * (end - start);
}

/**
 * The step line a reach table draws: each rate held from the previous reach (or `fromKm`) out to its
 * own reach, then a drop to the next rate. Returns an SVG path.
 */
export function stepPath(
  rates: readonly OpticalRate[],
  xAt: (km: number) => number,
  yAt: (gbps: number) => number,
  fromKm: number,
): string {
  const ordered = [...rates].sort((a, b) => a.reachKm - b.reachKm);
  if (ordered.length === 0) return '';
  const f = (n: number) => n.toFixed(1);
  let d = `M${f(xAt(fromKm))} ${f(yAt(ordered[0]!.gbps))}`;
  ordered.forEach((rate, index) => {
    d += ` H${f(xAt(rate.reachKm))}`;
    const next = ordered[index + 1];
    if (next) d += ` V${f(yAt(next.gbps))}`;
  });
  return d;
}

const BASIS_RANK: Record<ReachBasis, number> = { model: 0, datasheet: 1, trial: 2, listed: 3 };

export interface HeadToHeadReach {
  gbps: number;
  base: FieldPoint;
  rival: FieldPoint;
  sameBasis: boolean;
}

/**
 * Reach at the highest rate where both vendors publish one. The baseline side uses its cost-model reach
 * table; the rival prefers a table, then a data sheet, then a trial. Null when the rival publishes no
 * reach at any rate the baseline also has.
 */
export function headToHeadReach(
  points: readonly FieldPoint[],
  rivalId: FieldVendorId,
  baseId: FieldVendorId = 'ciena',
): HeadToHeadReach | null {
  const base = points.filter((p) => p.vendorId === baseId && p.basis === 'model' && p.km !== null);
  const rival = points.filter((p) => p.vendorId === rivalId && p.km !== null);
  const shared = [...new Set(rival.map((p) => p.gbps))]
    .filter((gbps) => base.some((p) => p.gbps === gbps))
    .sort((a, b) => b - a);
  const gbps = shared[0];
  if (gbps === undefined) return null;
  const pick = (list: FieldPoint[]) =>
    list
      .filter((p) => p.gbps === gbps)
      .sort((a, b) => BASIS_RANK[a.basis] - BASIS_RANK[b.basis] || (b.km ?? 0) - (a.km ?? 0))[0]!;
  const basePoint = pick(base);
  const rivalPoint = pick(rival);
  return { gbps, base: basePoint, rival: rivalPoint, sameBasis: basePoint.basis === rivalPoint.basis };
}

/** One sentence comparing two published top rates. */
export function topRateVerdict(rivalName: string, rivalGbps: number, baseName: string, baseGbps: number): string {
  if (rivalGbps === baseGbps) return `Same top published rate as ${baseName}.`;
  const diff = rateLabel(Math.abs(rivalGbps - baseGbps));
  return rivalGbps < baseGbps
    ? `${baseName} publishes ${diff} more per wavelength.`
    : `${rivalName} publishes ${diff} more per wavelength than ${baseName}.`;
}

export const BASIS_WORDS: Record<ReachBasis, string> = {
  model: 'site cost-model reach table',
  trial: 'field trial',
  datasheet: 'vendor data sheet',
  listed: 'rate only, reach not published',
};
