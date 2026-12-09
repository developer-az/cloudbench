import type {
  BillExtras,
  ByteUnit,
  ComputePrice,
  ComputeSnapshot,
  EgressPrice,
  PostgresPrice,
  ServerlessPrice,
  ServerlessUsage,
  StoragePrice,
} from '../types';

export interface Shape {
  vcpu: number;
  memoryGb: number;
}

export interface WorkloadRequest extends Shape {
  hoursPerMonth: number;
  storageGb: number;
  egressGb: number;
  serverless?: ServerlessUsage;
  postgres?: { storageGb: number };
}

export interface Offer extends ComputePrice {
  computeNanoUsd: number;
  storageNanoUsd: number;
  egressNanoUsd: number;
  serverlessNanoUsd: number;
  postgresNanoUsd: number;
  /** Compute + storage + egress + serverless + Postgres. */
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
      const serverless = extras.serverless.find((s) => s.provider === p.provider);
      const postgres = extras.postgres.find((s) => s.provider === p.provider);
      const computeNanoUsd = Math.round(p.hourlyNanoUsd * request.hoursPerMonth);
      const storageNanoUsd = storage ? storageCost(storage, request.storageGb) : 0;
      const egressNanoUsd = egress ? egressCost(egress, request.egressGb) : 0;
      const serverlessNanoUsd =
        serverless && request.serverless ? serverlessCost(serverless, request.serverless) : 0;
      const postgresNanoUsd =
        postgres && request.postgres
          ? postgresCost(postgres, {
              hoursPerMonth: request.hoursPerMonth,
              storageGb: request.postgres.storageGb,
            })
          : 0;
      return {
        ...p,
        computeNanoUsd,
        storageNanoUsd,
        egressNanoUsd,
        serverlessNanoUsd,
        postgresNanoUsd,
        monthlyNanoUsd:
          computeNanoUsd + storageNanoUsd + egressNanoUsd + serverlessNanoUsd + postgresNanoUsd,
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

const BYTES_PER_GIB = 1024 ** 3;

/**
 * The page prices in decimal gigabytes. GCP bills and publishes in gibibytes, so its rates need
 * converting rather than pretending the two units are the same (they differ by 7.4%).
 */
export function toBillingUnits(gb: number, unit: ByteUnit): number {
  return unit === 'GiB' ? (gb * 1e9) / BYTES_PER_GIB : gb;
}

/**
 * Internet egress after the free allowance, walked through the provider's own tier table. Tiers are
 * cumulative: crossing a boundary only changes the rate for the volume past it, which is why a flat
 * per-gigabyte rate overstates the bill at high volume.
 */
export function egressCost(price: EgressPrice, gb: number): number {
  if (gb <= 0) return 0;
  let remaining = Math.max(0, toBillingUnits(gb, price.unit) - price.freeUnits);
  if (remaining === 0) return 0;

  // Tier boundaries are totals, as published; the free allowance is the start of the first band.
  let floor = price.freeUnits;
  let nano = 0;
  for (const tier of price.tiers) {
    if (remaining <= 0) break;
    const ceiling = tier.upTo ?? Infinity;
    const used = Math.min(remaining, ceiling - floor);
    if (used > 0) {
      nano += used * tier.perUnitNanoUsd;
      remaining -= used;
    }
    floor = ceiling;
  }
  return Math.round(nano);
}

/**
 * A managed Postgres instance on the smallest shape configured: hourly compute plus provisioned
 * storage. The database is priced only when the workload asks for one.
 */
export function postgresCost(
  price: PostgresPrice,
  usage: { hoursPerMonth: number; storageGb: number },
): number {
  const compute = price.hourlyNanoUsd * Math.max(0, usage.hoursPerMonth);
  const storage = price.storagePerGbMonthNanoUsd * Math.max(0, usage.storageGb);
  return Math.round(compute + storage);
}

/**
 * Serverless has no single unit: AWS and Azure bill GB-seconds, while GCP bills vCPU-seconds and
 * GiB-seconds separately. The same request count and memory profile is applied to all three.
 */
export function serverlessCost(price: ServerlessPrice, usage: ServerlessUsage): number {
  const seconds = (Math.max(0, usage.requests) * Math.max(0, usage.durationMs)) / 1000;
  const requests = (Math.max(0, usage.requests) / 1e6) * price.perMillionRequestsNanoUsd;
  const gib = Math.max(0, usage.memoryMb) / 1024;

  const compute =
    price.perVcpuSecondNanoUsd != null
      ? seconds * price.perVcpuSecondNanoUsd + seconds * gib * (price.perGibSecondNanoUsd ?? 0)
      : seconds * gib * (price.perGbSecondNanoUsd ?? 0);

  return Math.round(requests + compute);
}
