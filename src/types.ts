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
