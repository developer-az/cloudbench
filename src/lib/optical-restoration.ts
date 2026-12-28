import { act, initialState, type Network, type RateOption, type SimState } from './rwa';

export const OPTICAL_ID = 'optical-restoration';
export const OPTICAL_HASH = `#${OPTICAL_ID}`;
export const OPTICAL_SERVICE = { id: 'CW-080', from: 'ASH', to: 'COL' };
export const OPTICAL_CUT = 'L1';

// Replay v1 pins these synthetic inputs. Add a new version if the fixture or action policy changes.
export const OPTICAL_RATES: readonly RateOption[] = [
  { gbps: 800, reachKm: 420, slots: 3 },
  { gbps: 400, reachKm: 500, slots: 2 },
];

export const OPTICAL_LOADS = {
  clear: 'Open detour',
  fragmented: 'Fragmented detour',
  saturated: 'Heavily loaded mesh',
};

export interface OpticalInputs {
  rate: 800 | 400;
  load: keyof typeof OPTICAL_LOADS;
}

export const OPTICAL_DEFAULT: OpticalInputs = { rate: 800, load: 'clear' };
export const OPTICAL_STAGES = ['start', 'provision', 'cut', 'restore'] as const;
export type OpticalStage = (typeof OPTICAL_STAGES)[number];

const slots = 16;
const occupied = (...free: number[]) =>
  Array.from({ length: slots }, (_, slot) => slot).filter((slot) => !free.includes(slot));

function baseline(load: OpticalInputs['load']): Network {
  return {
    slotCount: slots,
    nodes: [
      { id: 'ASH', name: 'Ashburn', x: 70, y: 175 },
      { id: 'COL', name: 'Columbia', x: 300, y: 55 },
      { id: 'BAL', name: 'Baltimore', x: 470, y: 135 },
      { id: 'RIC', name: 'Richmond', x: 235, y: 270 },
    ],
    spans: [
      { id: 'L1', a: 'ASH', z: 'COL', km: 80, kind: 'metro', up: true, occupied: occupied(4, 5, 6, 7, 8, 9, 10, 11) },
      { id: 'L2', a: 'BAL', z: 'COL', km: 30, kind: 'metro', up: true, occupied: occupied(0, 1, 2, 3, 10, 11, 12, 13) },
      { id: 'L3', a: 'ASH', z: 'RIC', km: 170, kind: 'longhaul', up: true, occupied: occupied(4, 5, 6, 7, 10, 11, 12, 13) },
      { id: 'L4', a: 'RIC', z: 'BAL', km: 240, kind: 'longhaul', up: true, occupied: load === 'saturated'
        ? occupied(4, 5, 6, 7, 10, 14, 15)
        : occupied(4, 5, 6, 7, 10, 11, 14, 15) },
      { id: 'L5', a: 'BAL', z: 'ASH', km: 100, kind: 'metro', up: true, occupied: occupied(4, 5, 6, 7, 14, 15) },
      { id: 'L6', a: 'RIC', z: 'COL', km: 220, kind: 'longhaul', up: true, occupied: load === 'clear'
        ? occupied(6, 7, 8, 9, 10, 11, 12)
        : load === 'fragmented'
          ? occupied(6, 7, 8, 9, 11, 12, 14, 15)
          : occupied(7, 8, 9, 11, 14, 15) },
    ],
  };
}

/** Re-run only completed actions. A stage is empty if the engine could not perform it. */
export function runOptical(inputs: OpticalInputs, stage: OpticalStage): Partial<Record<OpticalStage, SimState>> {
  const start = initialState(baseline(inputs.load));
  const frames: Partial<Record<OpticalStage, SimState>> = { start };
  if (stage === 'start') return frames;

  const provision = act(start, { type: 'provision', request: { ...OPTICAL_SERVICE, gbps: inputs.rate } }, OPTICAL_RATES);
  if (!provision.lightpaths.length) return frames;
  frames.provision = provision;
  if (stage === 'provision' || !provision.lightpaths[0]?.path.includes(OPTICAL_CUT)) return frames;

  const failed = act(provision, { type: 'fail', spanId: OPTICAL_CUT }, OPTICAL_RATES);
  const cut = act(failed, { type: 'detect' }, OPTICAL_RATES);
  frames.cut = cut;
  if (stage === 'restore' && cut.proposals.length) {
    frames.restore = act(cut, { type: 'approve', lightpathId: OPTICAL_SERVICE.id }, OPTICAL_RATES);
  }
  return frames;
}

export function opticalReplayHash(inputs: OpticalInputs, stage: OpticalStage): string {
  const actions = OPTICAL_STAGES.slice(1, OPTICAL_STAGES.indexOf(stage) + 1).join('.');
  return `${OPTICAL_HASH}?v=1&rate=${inputs.rate}&load=${inputs.load}&steps=${actions}`;
}

/** The small, ordered v1 record encodes inputs and intent, never a supplied route or result. */
export function parseOpticalReplay(hash: string): { inputs: OpticalInputs; stage: OpticalStage } | null {
  const match = /^\?v=1&rate=(800|400)&load=(clear|fragmented|saturated)&steps=(provision(?:\.cut(?:\.restore)?)?)?$/
    .exec(hash.startsWith(OPTICAL_HASH) ? hash.slice(OPTICAL_HASH.length) : '');
  if (!match || match[0].length !== hash.length - OPTICAL_HASH.length) return null;
  const inputs: OpticalInputs = {
    rate: match[1] === '800' ? 800 : 400,
    load: match[2] as OpticalInputs['load'],
  };
  const stage = OPTICAL_STAGES[match[3]?.split('.').length ?? 0]!;
  return runOptical(inputs, stage)[stage] ? { inputs, stage } : null;
}
