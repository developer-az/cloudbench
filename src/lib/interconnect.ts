import type {
  EgressPrice,
  InterconnectOffer,
  InterconnectPlan,
  InterconnectPrice,
  InterconnectSnapshot,
} from '../types';
import { egressCost, toBillingUnits } from './estimate';

const SECONDS_PER_MONTH = 730 * 3600;

/** TB one circuit carries in a month at 100% of line rate. */
export function lineTbPerCircuit(capacityGbps: number): number {
  return (capacityGbps * 1e9 * SECONDS_PER_MONTH) / 8 / 1e12;
}

/**
 * The usable capacity of one circuit. A 10 Gbps line run at 80% carries 2,628 TB at 730 hours —
 * the ceiling that decides when a second circuit is needed.
 */
export function tbPerCircuit(capacityGbps: number, utilization: number): number {
  return lineTbPerCircuit(capacityGbps) * utilization;
}

export function circuitCount(volumeTb: number, perCircuitTb: number): number {
  return Math.max(1, Math.ceil(volumeTb / perCircuitTb));
}

export function interconnectCost(
  price: InterconnectPrice,
  plan: InterconnectPlan,
  volumeGb: number,
  circuits: number,
): { fixedNanoUsd: number; transferNanoUsd: number; totalNanoUsd: number } {
  const fixedNanoUsd = plan.fixedMonthlyNanoUsd * circuits;
  const transferNanoUsd = Math.round(
    Math.max(0, toBillingUnits(volumeGb, price.unit)) * price.perUnitNanoUsd,
  );
  return { fixedNanoUsd, transferNanoUsd, totalNanoUsd: fixedNanoUsd + transferNanoUsd };
}

/**
 * The volume where the circuit stops being a premium: internet egress equals the circuit fee plus
 * the cheaper per-gigabyte rate. Both sides rise, so the crossing is found by bisection rather than
 * one division; past the circuit's ceiling a second circuit steps the fee up, which is why the cost
 * function is not a straight line.
 */
export function breakEvenTb(
  internet: EgressPrice,
  price: InterconnectPrice,
  plan: InterconnectPlan,
  perCircuitTb: number,
): number | null {
  const net = (tb: number) => {
    const gb = tb * 1000;
    const circuits = circuitCount(tb, perCircuitTb);
    return egressCost(internet, gb) - interconnectCost(price, plan, gb, circuits).totalNanoUsd;
  };

  if (net(0) >= 0) return 0;

  let high = Math.max(1, perCircuitTb);
  while (net(high) < 0) {
    high *= 2;
    if (high > 10_000_000) return null;
  }

  let low = 0;
  for (let i = 0; i < 60; i += 1) {
    const mid = (low + high) / 2;
    if (net(mid) < 0) low = mid;
    else high = mid;
  }
  return high;
}

/**
 * One offer per provider at the requested volume and circuit size, cheapest first. Providers that
 * do not sell that size stay in the list with `plan: null`, because the gap is part of the answer.
 */
export function compareOnramps(
  internet: EgressPrice[],
  snapshot: InterconnectSnapshot,
  volumeTb: number,
  capacityGbps: number = snapshot.capacityGbps,
): InterconnectOffer[] {
  const volume = Math.max(0, volumeTb);
  const volumeGb = volume * 1000;

  const offers = snapshot.prices.map((price) => {
    const plan = price.plans.find((p) => p.gbps === capacityGbps) ?? null;
    const egress = internet.find((e) => e.provider === price.provider);
    const internetNanoUsd = egress ? egressCost(egress, volumeGb) : 0;

    if (!plan) {
      return {
        price,
        plan,
        circuits: 0,
        tbPerCircuit: 0,
        utilization: 0,
        fixedNanoUsd: 0,
        transferNanoUsd: 0,
        totalNanoUsd: 0,
        internetNanoUsd,
        savedNanoUsd: 0,
        breakEvenTb: null,
      };
    }

    const perCircuitTb = tbPerCircuit(plan.gbps, snapshot.peakUtilization);
    const circuits = circuitCount(volume, perCircuitTb);
    const { fixedNanoUsd, transferNanoUsd, totalNanoUsd } = interconnectCost(
      price,
      plan,
      volumeGb,
      circuits,
    );

    return {
      price,
      plan,
      circuits,
      tbPerCircuit: perCircuitTb,
      utilization: volume / (lineTbPerCircuit(plan.gbps) * circuits),
      fixedNanoUsd,
      transferNanoUsd,
      totalNanoUsd,
      internetNanoUsd,
      savedNanoUsd: internetNanoUsd - totalNanoUsd,
      breakEvenTb: egress ? breakEvenTb(egress, price, plan, perCircuitTb) : null,
    };
  });

  return offers.sort((a, b) => {
    if (a.plan && !b.plan) return -1;
    if (!a.plan && b.plan) return 1;
    return a.totalNanoUsd - b.totalNanoUsd;
  });
}

/** Slider positions are logarithmic: most of the decisions live between 10 and 300 TB. */
export function tbFromSlider(position: number, min = 10, max = 4000): number {
  const share = Math.min(1, Math.max(0, position / 100));
  return Math.round(min * (max / min) ** share);
}

export function sliderFromTb(tb: number, min = 10, max = 4000): number {
  const clamped = Math.min(max, Math.max(min, tb));
  return (Math.log(clamped / min) / Math.log(max / min)) * 100;
}

export function formatTb(tb: number): string {
  return `${Math.round(tb).toLocaleString('en-US')} TB`;
}
