import type { OpticalVendor, WireRoute } from '../types';
import { BENCH_MAX_KM, BENCH_MIN_KM } from './bench';
import { compareWire } from './wire';

export interface CurveSample {
  km: number;
  cents: number;
  vendor: string;
  rateGbps: number;
  transponders: number;
  monthlyCapexCents: number;
  monthlyFiberCents: number;
}

export interface CurveStep {
  km: number;
  before: number;
  after: number;
  delta: number;
  what: string;
}

export const rateWords = (gbps: number) =>
  gbps >= 1000 ? `${(gbps / 1000).toFixed(gbps % 1000 === 0 ? 0 : 1)} Tbps` : `${gbps} Gbps`;

/* The sandbox prices the same route the Optical view does; only its inputs move. */
export function sandboxRoute(
  distanceKm: number,
  years: number,
  transponderCostCents: number,
  fiberPerKmMonthCents: number,
): WireRoute {
  return {
    distanceKm,
    capacityGbps: 3200,
    protected: false,
    years,
    transponderCostCents,
    fiberPerKmMonthCents,
  };
}

export function buildCurveSamples(
  vendors: OpticalVendor[],
  term: number,
  transponderCents: number,
  fiberCents: number,
): CurveSample[] {
  const points: CurveSample[] = [];
  for (let sampleKm = BENCH_MIN_KM; sampleKm <= BENCH_MAX_KM; sampleKm += 1) {
    const offer = compareWire(
      vendors,
      sandboxRoute(sampleKm, term, transponderCents, fiberCents),
    )[0];
    if (!offer) continue;
    points.push({
      km: sampleKm,
      cents: offer.monthlyCents,
      vendor: offer.vendor.name,
      rateGbps: offer.rate.gbps,
      transponders: offer.transponders,
      monthlyCapexCents: offer.monthlyCapexCents,
      monthlyFiberCents: offer.monthlyFiberCents,
    });
  }
  return points;
}

/** The six largest equipment-cost steps, biggest first. */
export function buildCurveSteps(samples: CurveSample[]): CurveStep[] {
  const out: CurveStep[] = [];
  for (let index = 1; index < samples.length; index += 1) {
    const before = samples[index - 1];
    const after = samples[index];
    if (!before || !after) continue;
    const delta = after.cents - before.cents;
    if (after.monthlyCapexCents === before.monthlyCapexCents) continue;

    const changes: string[] = [];
    const equipment = after.transponders - before.transponders;
    if (equipment !== 0) {
      changes.push(`${equipment > 0 ? '+' : ''}${equipment} transponders`);
    }
    if (after.vendor !== before.vendor || after.rateGbps !== before.rateGbps) {
      changes.push(
        `${before.vendor} ${rateWords(before.rateGbps)} → ${after.vendor} ${rateWords(after.rateGbps)}`,
      );
    }

    out.push({
      km: after.km,
      before: before.cents,
      after: after.cents,
      delta,
      what: changes.join(' · '),
    });
  }
  return out.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 6);
}

// Fibre is linear, so only equipment jumps need both neighbouring kilometres.
export function thinCurveSamples(samples: CurveSample[]): CurveSample[] {
  return samples.filter(
    (sample, index) =>
      sample.km % 10 === 0 ||
      [samples[index - 1], samples[index + 1]].some(
        (next) => next && next.monthlyCapexCents !== sample.monthlyCapexCents,
      ),
  );
}
