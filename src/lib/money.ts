const monthly = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const hourly = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

/** Monthly totals, from integer nano-USD. */
export function formatMonthly(nanoUsd: number): string {
  return monthly.format(nanoUsd / 1e9);
}

/** Hourly list prices keep the digits providers publish: $0.0670, $0.1008. */
export function formatHourly(nanoUsd: number): string {
  return hourly.format(nanoUsd / 1e9);
}

export function formatPercent(fraction: number): string {
  return `${(fraction * 100).toFixed(1).replace(/\.0$/, '')}%`;
}

/** Plain cents, for build costs where nano precision would be noise. */
export function formatCents(cents: number): string {
  return monthly.format(cents / 100);
}

/** Brings a cent amount into the nano-USD space the monthly formatter uses. */
export function centsToNano(cents: number): number {
  return cents * 10_000_000;
}
