/**
 * Compares optical vendors on the same questions: how fast one beam of light goes, how far, and what
 * happens to a lit service when its fiber is cut. Rates and reach come from the site's optical model
 * (published figures, trials and conservative assumptions). Nothing here changes its inputs.
 */
import type { OpticalRate, OpticalVendor, OpticalVendorProfile } from '../types';
import {
  act,
  chooseRoute,
  initialState,
  proposeRestoration,
  type Network,
  type RateOption,
} from './rwa';

/** The fastest rate whose reach covers the distance, or null when the route is too long for every rate. */
export function bestRateAt(rates: readonly OpticalRate[], km: number): OpticalRate | null {
  return [...rates].sort((a, b) => b.gbps - a.gbps).find((rate) => rate.reachKm >= km) ?? null;
}

export interface CarryRow {
  vendorId: string;
  name: string;
  platform: string;
  /** The rate carried over the whole route, or null when it cannot be done without regeneration. */
  gbps: number | null;
  reachKm: number | null;
}

/** What each vendor's platform could carry over one unregenerated route of this length, best first. */
export function carryTable(vendors: readonly OpticalVendor[], km: number): CarryRow[] {
  return vendors
    .map((vendor) => {
      const rate = bestRateAt(vendor.rates, km);
      return {
        vendorId: vendor.id,
        name: vendor.name,
        platform: vendor.platform,
        gbps: rate?.gbps ?? null,
        reachKm: rate?.reachKm ?? null,
      };
    })
    .sort((a, b) => (b.gbps ?? 0) - (a.gbps ?? 0) || a.name.localeCompare(b.name));
}

/** The vendors that carry the highest rate over this distance (a tie returns all of them). */
export function winnersAt(vendors: readonly OpticalVendor[], km: number): string[] {
  const rows = carryTable(vendors, km);
  const top = rows[0]?.gbps ?? null;
  return top === null ? [] : rows.filter((row) => row.gbps === top).map((row) => row.vendorId);
}

/** The step line a vendor draws on a rate-against-distance chart: each rate, held until its reach runs out. */
export function reachSteps(vendor: OpticalVendor): { km: number; gbps: number }[] {
  return [...vendor.rates].sort((a, b) => a.reachKm - b.reachKm).map((rate) => ({ km: rate.reachKm, gbps: rate.gbps }));
}

/** The published top rate of each vendor's platform, highest first, with ties kept in name order. */
export function topRates(profiles: readonly OpticalVendorProfile[]): OpticalVendorProfile[] {
  return [...profiles].sort((a, b) => b.maxGbps - a.maxGbps || a.name.localeCompare(b.name));
}

/** The modeled rates for a vendor, each with how many 50 GHz slots it needs. */
export function ratesFor(vendor: OpticalVendor, slotsByGbps: Readonly<Record<string, number>>): RateOption[] {
  return [...vendor.rates]
    .sort((a, b) => b.gbps - a.gbps)
    .map((rate) => {
      const slots = slotsByGbps[String(rate.gbps)];
      if (slots === undefined) throw new Error(`No slot width for ${rate.gbps} Gb/s`);
      return { gbps: rate.gbps, reachKm: rate.reachKm, slots };
    });
}

export interface VendorRestoration {
  vendorId: string;
  name: string;
  /** The rate lit before the cut: the fastest this vendor can light between Millbrook and Northgate. */
  litGbps: number;
  /** The rate restored after the cut, or null when nothing can be restored. */
  restoredGbps: number | null;
  path: string[] | null;
  km: number | null;
  /** Why the restored rate is what it is, in words. */
  note: string;
}

/**
 * The same story for each vendor: light the fastest wavelength Millbrook to Northgate, light a second one
 * beside it, cut the span between them, and ask each vendor's rates what could be restored. The vendors
 * differ only in their rate and reach tables.
 */
export function restorationByVendor(
  network: Network,
  vendors: readonly OpticalVendor[],
  slotsByGbps: Readonly<Record<string, number>>,
  cutSpan = 'L1',
): VendorRestoration[] {
  return vendors.map((vendor) => {
    const rates = ratesFor(vendor, slotsByGbps);
    const first = rates.find((rate) => chooseRoute(network, 'MIL', 'NOR', rate) !== null);
    if (!first) {
      return { vendorId: vendor.id, name: vendor.name, litGbps: 0, restoredGbps: null, path: null, km: null, note: 'No rate reaches this route.' };
    }
    let state = initialState(network);
    state = act(state, { type: 'provision', request: { id: 'P1', from: 'MIL', to: 'NOR', gbps: first.gbps } }, rates);
    state = act(state, { type: 'provision', request: { id: 'P2', from: 'MIL', to: 'NOR', gbps: Math.min(800, first.gbps) } }, rates);
    state = act(state, { type: 'fail', spanId: cutSpan }, rates);
    const p1 = state.lightpaths.find((lp) => lp.id === 'P1')!;
    const proposal = proposeRestoration(state.network, p1, rates);
    if (!proposal) {
      return { vendorId: vendor.id, name: vendor.name, litGbps: first.gbps, restoredGbps: null, path: null, km: null, note: 'No route has the reach and spectrum.' };
    }
    return {
      vendorId: vendor.id,
      name: vendor.name,
      litGbps: first.gbps,
      restoredGbps: proposal.chosen.fit.rate.gbps,
      path: proposal.chosen.path,
      km: proposal.chosen.km,
      note: proposal.chosen.note,
    };
  });
}
