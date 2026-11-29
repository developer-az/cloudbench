import type { ComputePrice, ComputeSnapshot } from '../types';

export interface Shape {
  vcpu: number;
  memoryGb: number;
}

export interface ComputeRequest extends Shape {
  hoursPerMonth: number;
}

export interface Offer extends ComputePrice {
  monthlyNanoUsd: number;
  /** Difference from the run's cheapest offer, always >= 0. */
  vsCheapestNanoUsd: number;
  /** Monthly cost relative to the most expensive offer, for the bar. */
  shareOfMax: number;
}

/**
 * One offer per provider: the cheapest instance that still meets the requested shape. Matching on
 * vCPU and memory rather than instance names is the whole point — an "m7i.large" and a
 * "Standard_D2s_v5" are not obviously the same product until you put the numbers side by side.
 */
export function compareCompute(snapshot: ComputeSnapshot, request: ComputeRequest): Offer[] {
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
    .map((p) => ({
      ...p,
      monthlyNanoUsd: Math.round(p.hourlyNanoUsd * request.hoursPerMonth),
      vsCheapestNanoUsd: 0,
      shareOfMax: 0,
    }))
    .sort((a, b) => a.monthlyNanoUsd - b.monthlyNanoUsd);

  const cheapest = offered[0]!.monthlyNanoUsd;
  const dearest = offered[offered.length - 1]!.monthlyNanoUsd;
  return offered.map((offer) => ({
    ...offer,
    vsCheapestNanoUsd: offer.monthlyNanoUsd - cheapest,
    shareOfMax: dearest > 0 ? offer.monthlyNanoUsd / dearest : 0,
  }));
}
