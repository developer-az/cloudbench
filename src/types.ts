export type Provider = 'AWS' | 'Azure' | 'GCP';

/**
 * One publicly listed on-demand compute price, normalized to a common shape so providers can be
 * compared on the same vCPU and memory rather than on marketing names.
 *
 * Money is integer nano-USD (1e-9 USD): GCP publishes eight decimal places, and hourly rates are
 * multiplied by hundreds of hours, so floats would drift by the time they reach a monthly total.
 */
export interface ComputePrice {
  provider: Provider;
  /** The provider's own region code. */
  region: string;
  /** The provider's instance name, shown so the price can be checked. */
  instance: string;
  vcpu: number;
  memoryGb: number;
  hourlyNanoUsd: number;
  /** The page this price was read from. */
  source: string;
}

export interface ComputeSnapshot {
  /** What the three regions have in common, for the page heading. */
  regionLabel: string;
  /** ISO date the prices were read. */
  retrievedAt: string;
  entries: ComputePrice[];
}

export interface StoragePrice {
  provider: Provider;
  sku: string;
  perGbMonthNanoUsd: number;
  /** Azure bills disks in 128 GB tiers; AWS and GCP bill the provisioned size. */
  stepGb: number;
  source: string;
}

export interface EgressPrice {
  provider: Provider;
  /** The monthly allowance before per-GB billing starts. */
  freeGb: number;
  perGbNanoUsd: number;
  source: string;
}

export interface BillExtras {
  storage: StoragePrice[];
  egress: EgressPrice[];
  serverless: ServerlessPrice[];
  postgres: PostgresPrice[];
}

export interface PostgresPrice {
  provider: Provider;
  sku: string;
  hourlyNanoUsd: number;
  storagePerGbMonthNanoUsd: number;
  source: string;
}

export interface ServerlessPrice {
  provider: Provider;
  sku: string;
  perMillionRequestsNanoUsd: number;
  /** AWS and Azure bill GB-seconds. */
  perGbSecondNanoUsd?: number;
  /** GCP bills vCPU-seconds and GiB-seconds separately. */
  perGibSecondNanoUsd?: number;
  perVcpuSecondNanoUsd?: number;
  source: string;
}

export interface ServerlessUsage {
  requests: number;
  durationMs: number;
  memoryMb: number;
}

export interface IndexEntry {
  provider: Provider;
  region: string;
  instance: string;
  vcpu: number;
  memoryGb: number;
  hourlyNanoUsd: number;
  source: string;
}

export interface IndexSnapshot {
  builtAt: string;
  coverage: string;
  entries: IndexEntry[];
}

export interface Scenario {
  id: string;
  name: string;
  who: string;
  lesson: string;
  workload: {
    vcpu: number;
    hoursPerMonth: number;
    storageGb: number;
    egressGb: number;
    postgresGb: number;
    serverless: { requests: number; durationMs: number; memoryMb: number };
  };
  wire: {
    distanceKm: number;
    capacityGbps: number;
    protected: boolean;
    years: number;
  };
}

export interface LatencyEndpoint {
  provider: Provider;
  region: string;
  host: string;
  samples: number;
  medianMs: number;
  p95Ms: number;
  minMs: number;
  maxMs: number;
  /** Per-sample handshake times, for the record. */
  values: number[];
}

export interface LatencySnapshot {
  measuredAt: string;
  vantage: string;
  method: string;
  samplesPerEndpoint: number;
  endpoints: LatencyEndpoint[];
}

export interface OpticalRate {
  gbps: number;
  reachKm: number;
}

export interface OpticalVendor {
  id: string;
  name: string;
  platform: string;
  /** One line on what this platform is for. */
  role: string;
  /** Highest rate first. */
  rates: OpticalRate[];
  source: string;
  note: string;
}

export interface WireRoute {
  distanceKm: number;
  capacityGbps: number;
  /** 1+1 protection doubles the line-side equipment. */
  protected: boolean;
  years: number;
  transponderCostCents: number;
  fiberPerKmMonthCents: number;
}

export interface WireOffer {
  vendor: OpticalVendor;
  /** The fastest wavelength this vendor can carry over the whole route. */
  rate: OpticalRate;
  wavelengths: number;
  regenerators: number;
  transponders: number;
  monthlyCapexCents: number;
  monthlyFiberCents: number;
  monthlyCents: number;
  /** One-way propagation at 5 µs per km of fibre. */
  latencyMs: number;
}
