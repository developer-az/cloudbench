import { compareWire, DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS } from './wire';
import type { OpticalVendor } from '../types';

export interface BenchCity {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
}

export const BENCH_ORIGIN_ID = 'ashburn';
export const BENCH_CITIES: BenchCity[] = [
  { id: 'ashburn', name: 'Ashburn', state: 'VA', lat: 39.04, lon: -77.49 },
  { id: 'new-york', name: 'New York', state: 'NY', lat: 40.71, lon: -74.01 },
  { id: 'atlanta', name: 'Atlanta', state: 'GA', lat: 33.75, lon: -84.39 },
  { id: 'chicago', name: 'Chicago', state: 'IL', lat: 41.88, lon: -87.63 },
  { id: 'dallas', name: 'Dallas', state: 'TX', lat: 32.78, lon: -96.80 },
  { id: 'denver', name: 'Denver', state: 'CO', lat: 39.74, lon: -104.99 },
  { id: 'seattle', name: 'Seattle', state: 'WA', lat: 47.61, lon: -122.33 },
  { id: 'los-angeles', name: 'Los Angeles', state: 'CA', lat: 34.05, lon: -118.24 },
];

export function distanceKm(a: BenchCity, b: BenchCity): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export interface CityRoute {
  city: BenchCity;
  distanceKm: number;
  monthlyCents: number;
  latencyMs: number;
  vendorId: string;
  vendorName: string;
  platform: string;
  wavelengths: number;
  regenerators: number;
}

export const BENCH_MIN_KM = 100;
export const BENCH_MAX_KM = 6000;

export function benchDistanceKm(rawKm: number, stepKm = 1): number {
  const stepped = stepKm > 1 ? Math.round(rawKm / stepKm) * stepKm : Math.round(rawKm);
  return Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, stepped));
}

export function benchRoutes(vendors: OpticalVendor[], capacityGbps: number, stepKm = 1): CityRoute[] {
  const origin = BENCH_CITIES.find((city) => city.id === BENCH_ORIGIN_ID)!;

  return BENCH_CITIES.filter((city) => city !== origin).map((city) => {
    const km = benchDistanceKm(distanceKm(origin, city), stepKm);
    const offer = compareWire(vendors, {
      distanceKm: km,
      capacityGbps: Math.max(1, capacityGbps),
      protected: false,
      years: 3,
      transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
      fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
    })[0]!;

    return {
      city,
      distanceKm: km,
      monthlyCents: offer.monthlyCents,
      latencyMs: offer.latencyMs,
      vendorId: offer.vendor.id,
      vendorName: offer.vendor.name,
      platform: offer.vendor.platform,
      wavelengths: offer.wavelengths,
      regenerators: offer.regenerators,
    };
  });
}
