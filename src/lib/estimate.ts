import type { BillExtras, ComputePrice, ComputeSnapshot, EgressPrice, StoragePrice } from '../types';

export interface Shape {
  vcpu: number;
  memoryGb: number;
}

export interface WorkloadRequest extends Shape {
  hoursPerMonth: number;
  storageGb: number;
  egressGb: number;
}

export interface Offer extends ComputePrice {
  computeNanoUsd: number;
  storageNanoUsd: number;
  egressNanoUsd: number;
  /** Compute + storage + egress. */
  monthlyNanoUsd: number;
  /** Difference from the run's cheapest offer, always >= 0. */
  vsCheapestNanoUsd: number;
  /** Monthly cost relative to the most expensive offer, for the bar. */
  shareOfMax: number;
}

/**
 * One offer per provider: the cheapest instance that still meets the requested shape, plus block
 * storage and egress for the same workload. Matching on vCPU and memory rather than instance names
 * is the whole point — an "m7i.large" and a "Standard_D2s_v5" are not obviously the same product
 * until you put the numbers side by side.
 */
export function compareWorkload(
  snapshot: ComputeSnapshot,
  extras: BillExtras,
  request: WorkloadRequest,
): Offer[] {
  const byProvider = new Map<string, ComputePrice[]>();
  for (const price of snapshot.entries) {
    const list = byProvider.get(price.provider) ?? [];
    list.push(price);
    byProvider.set(price.provider, list);
  }

  const picks: ComputePrice[] = [];
  for (const list of byProvider.values()) {
    const fitting = list.filter((p) => p.vcpu >= request.vcpu && p.memoryGb >= request.memoryGb);
    if (fitting.length === 0) continue;
    picks.push(fitting.reduce((a, b) => (a.hourlyNanoUsd <= b.hourlyNanoUsd ? a : b)));
  }

  if (picks.length === 0) return [];

  const offered = picks
    .map((p) => {
      const storage = extras.storage.find((s) => s.provider === p.provider);
      const egress = extras.egress.find((e) => e.provider === p.provider);
      const computeNanoUsd = Math.round(p.hourlyNanoUsd * request.hoursPerMonth);
      const storageNanoUsd = storage ? storageCost(storage, request.storageGb) : 0;
      const egressNanoUsd = egress ? egressCost(egress, request.egressGb) : 0;
      return {
        ...p,
        computeNanoUsd,
        storageNanoUsd,
        egressNanoUsd,
        monthlyNanoUsd: computeNanoUsd + storageNanoUsd + egressNanoUsd,
        vsCheapestNanoUsd: 0,
        shareOfMax: 0,
      };
    })
    .sort((a, b) => a.monthlyNanoUsd - b.monthlyNanoUsd);

  const cheapest = offered[0]!.monthlyNanoUsd;
  const dearest = offered[offered.length - 1]!.monthlyNanoUsd;
  return offered.map((offer) => ({
    ...offer,
    vsCheapestNanoUsd: offer.monthlyNanoUsd - cheapest,
    shareOfMax: dearest > 0 ? offer.monthlyNanoUsd / dearest : 0,
  }));
}

/** Rounds up to the provider's billing increment, then charges the per-GB rate. */
export function storageCost(price: StoragePrice, gb: number): number {
  if (gb <= 0) return 0;
  const step = price.stepGb > 0 ? price.stepGb : 1;
  const billed = Math.ceil(gb / step) * step;
  return Math.round(billed * price.perGbMonthNanoUsd);
}

/** The first 100 or 200 GB are free, depending on the provider. */
export function egressCost(price: EgressPrice, gb: number): number {
  const billed = Math.max(0, gb - price.freeGb);
  return Math.round(billed * price.perGbNanoUsd);
}
