import vendorsRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import { OPTICAL_DEFAULT, opticalBackup, runOptical } from './optical-restoration';
import { pathKm } from './rwa';
import { compareWire, DEFAULT_FIBER_PER_KM_CENTS, DEFAULT_TRANSPONDER_COST_CENTS } from './wire';

export const STORY_YEARS = 3;

// The drill's own run supplies both paths, so the price can never describe a different service.
const run = runOptical({ ...OPTICAL_DEFAULT, strategy: 'reserve' }, 'provision').provision!;
const working = run.lightpaths[0]!;
const backup = opticalBackup(run)!;
export const SERVICE_KM = pathKm(run.network, working.path);
export const BACKUP_KM = pathKm(run.network, backup.path);

const ciena = (vendorsRaw as OpticalVendor[]).find((vendor) => vendor.id === 'ciena')!;
/** The model may pick a faster rate for free on a short link; the story's service stays at its own. */
const atServiceRate = [{ ...ciena, rates: ciena.rates.filter((rate) => rate.gbps === working.gbps) }];

const price = (distanceKm: number) =>
  compareWire(atServiceRate, {
    distanceKm,
    capacityGbps: working.gbps,
    protected: false,
    years: STORY_YEARS,
    transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
    fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
  })[0]!;

/**
 * The monthly price of the story's link, alone and with its reserved backup. The model's own backup switch
 * doubles the equipment but charges fiber for one distance, and this backup is much longer than the link it
 * protects. So the backup is priced as a second link over its own path, by the same unchanged model.
 */
export function storyPrice() {
  const link = price(SERVICE_KM);
  const spare = price(BACKUP_KM);
  return { link, spare, withBackupCents: link.monthlyCents + spare.monthlyCents };
}
