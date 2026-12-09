import type { OpticalRate, OpticalVendor, WireOffer, WireRoute } from '../types';

/**
 * A private optical build, priced from published platform reach. Every vendor is asked the same
 * question: for each wavelength rate it can run, how many wavelengths does the capacity need and
 * how many regenerators does the reach force? It keeps the rate that needs the fewest line-side
 * transponders, because that is where the money goes.
 *
 * Wavelength capacity and reach come from each vendor's own material. The money does not: list
 * prices for line-side equipment are negotiated, so the transponder cost is an input, stated on
 * the page rather than buried in the model.
 */
export function compareWire(vendors: OpticalVendor[], route: WireRoute): WireOffer[] {
  const offers: WireOffer[] = [];

  for (const vendor of vendors) {
    let best: {
      rate: OpticalRate;
      wavelengths: number;
      regenerators: number;
      transponders: number;
    } | null = null;

    for (const rate of vendor.rates) {
      const wavelengths = Math.ceil(route.capacityGbps / rate.gbps);
      const spans = Math.ceil(route.distanceKm / rate.reachKm);
      const regenerators = Math.max(0, spans - 1);
      const transponders = wavelengths * spans * (route.protected ? 2 : 1);

      const better =
        !best ||
        transponders < best.transponders ||
        (transponders === best.transponders && rate.gbps > best.rate.gbps);
      if (better) best = { rate, wavelengths, regenerators, transponders };
    }

    if (!best) continue;

    const capexCents = best.transponders * route.transponderCostCents;
    const monthlyCapexCents = Math.round(capexCents / (route.years * 12));
    const monthlyFiberCents = Math.round(route.distanceKm * route.fiberPerKmMonthCents);

    offers.push({
      vendor,
      rate: best.rate,
      wavelengths: best.wavelengths,
      regenerators: best.regenerators,
      transponders: best.transponders,
      monthlyCapexCents,
      monthlyFiberCents,
      monthlyCents: monthlyCapexCents + monthlyFiberCents,
      latencyMs: route.distanceKm * FIBRE_MS_PER_KM,
    });
  }

  return offers.sort((a, b) => a.monthlyCents - b.monthlyCents);
}

export interface CurvePoint {
  km: number;
  cents: number;
}

/**
 * Light in fibre: about 5 microseconds per kilometre, one way. The exhibit and the wire model both
 * read this constant, so the headline time and the priced latency cannot drift apart.
 */
export const FIBRE_MS_PER_KM = 0.005;

/** The calculator's defaults, shared with the scenarios so both price the same route. */
export const DEFAULT_TRANSPONDER_COST_CENTS = 1_800_000;
export const DEFAULT_FIBER_PER_KM_CENTS = 250;

/**
 * The cheapest wire price at every kilometre step, for the scrubber. Steps are where the model
 * changes: a rate that no longer reaches, or one more regenerator.
 */
export function wireCurve(
  vendors: OpticalVendor[],
  route: WireRoute,
  maxKm = 6000,
  stepKm = 100,
): CurvePoint[] {
  const points: CurvePoint[] = [];
  for (let km = stepKm; km <= maxKm; km += stepKm) {
    const offers = compareWire(vendors, { ...route, distanceKm: km });
    if (offers.length === 0) continue;
    points.push({ km, cents: offers[0]!.monthlyCents });
  }
  return points;
}
