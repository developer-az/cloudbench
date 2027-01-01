import { act, assessRestoration, candidates, commonFree, initialState, nodeName, pathKm, pathNodes, record, spanById, type Network, type RateOption, type SimState } from './rwa';

export const OPTICAL_ID = 'optical-restoration';
export const OPTICAL_HASH = `#${OPTICAL_ID}`;
export const OPTICAL_SERVICE = { id: 'CW-080', from: 'ASH', to: 'COL' };
export const OPTICAL_CUT = 'L1';
export const OPTICAL_DEBRIEF_ID = 'optical-debrief';
export const OPTICAL_DEBRIEF_HASH = `#${OPTICAL_DEBRIEF_ID}`;
const BACKUP_ID = `${OPTICAL_SERVICE.id}-backup`;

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
  /** Omitted for the original wait-until-cut strategy and v1 replays. */
  strategy?: 'reserve';
}

export const OPTICAL_DEFAULT: OpticalInputs = { rate: 800, load: 'clear' };
export const OPTICAL_STAGES = ['start', 'provision', 'cut', 'restore'] as const;
export type OpticalStage = (typeof OPTICAL_STAGES)[number];
type OpticalFrames = Partial<Record<OpticalStage, SimState>>;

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

export const opticalBackup = (frame: SimState | undefined) => frame?.lightpaths.find((path) => path.id === BACKUP_ID);

function reserveBackup(frame: SimState): SimState {
  const working = frame.lightpaths[0]!;
  const rate = OPTICAL_RATES.find((item) => item.gbps === working.gbps)!;
  // The RWA record holds spectrum and tracks span health; only the drill identifies which path carries traffic.
  const trial = act(frame, {
    type: 'provision',
    request: { ...OPTICAL_SERVICE, gbps: working.gbps, id: BACKUP_ID, avoid: working.path },
  }, OPTICAL_RATES);
  const backup = opticalBackup(trial);
  const reachable = backup ? [] : candidates(frame.network, working.from, working.to, [rate], rate.gbps)
    .filter((option) => !option.path.some((id) => working.path.includes(id)) && option.reachRate);
  const longest = Math.max(0, ...reachable.map((option) => option.longestGap));
  const message = backup
    ? `Reserved slots ${backup.start}–${backup.start + backup.width - 1} on ${backup.path.join(' + ')}. The backup is not carrying traffic.`
    : reachable.length
      ? `No full-rate backup fits. The best shared gap on a reachable, separate route is ${longest} of the ${rate.slots} required slots. Nothing was held.`
      : 'No separate route reaches the far end at the requested rate. Nothing was held.';
  return { ...trial, message, log: record(frame.log, { actor: 'software', text: message }) };
}

/** Re-run only completed actions. A stage is empty if the engine could not perform it. */
export function runOptical(inputs: OpticalInputs, stage: OpticalStage): OpticalFrames {
  const start = initialState(baseline(inputs.load));
  const frames: OpticalFrames = { start };
  if (stage === 'start') return frames;

  const working = act(start, { type: 'provision', request: { ...OPTICAL_SERVICE, gbps: inputs.rate } }, OPTICAL_RATES);
  if (!working.lightpaths.length) return frames;
  const provision = inputs.strategy === 'reserve' ? reserveBackup(working) : working;
  frames.provision = provision;
  if (stage === 'provision' || !provision.lightpaths[0]?.path.includes(OPTICAL_CUT)) return frames;

  const failed = act(provision, { type: 'fail', spanId: OPTICAL_CUT }, OPTICAL_RATES);
  if (opticalBackup(failed)?.state === 'up') {
    const message = 'The reserved path survived. The model switches the service to its held slots without finding new capacity; no switchover time is simulated.';
    frames.cut = { ...failed, message, log: record(failed.log, { actor: 'software', text: message }) };
    return frames;
  }
  const cut = act(failed, { type: 'detect' }, OPTICAL_RATES);
  frames.cut = cut;
  if (stage === 'restore' && cut.proposals.length) {
    frames.restore = act(cut, { type: 'approve', lightpathId: OPTICAL_SERVICE.id }, OPTICAL_RATES);
  }
  return frames;
}

export function opticalOutcome(frames: OpticalFrames) {
  const working = frames.provision!.lightpaths[0]!;
  const backup = opticalBackup(frames.provision);
  const standby = opticalBackup(frames.cut);
  const switched = standby?.state === 'up' ? standby : undefined;
  const restored = frames.restore?.lightpaths[0];
  return {
    working,
    backup,
    atCut: switched?.gbps ?? 0,
    after: switched?.gbps ?? restored?.gbps ?? 0,
    outcome: switched ? 'Switched to reserved path' : restored ? 'Restored on new allocation' : 'Service remained down',
  };
}

/** Why the shortest route left after the cut was not used, in one line, or null when it was. */
export function shorterRouteNote(frames: OpticalFrames): string | null {
  const { cut } = frames;
  if (!cut) return null;
  const { network, options } = assessRestoration(cut.network, cut.lightpaths[0]!, OPTICAL_RATES);
  const standby = opticalBackup(cut);
  const chosen = cut.proposals[0]?.chosen;
  const used = standby?.state === 'up' ? { km: pathKm(network, standby.path), gbps: standby.gbps }
    : chosen ? { km: chosen.km, gbps: chosen.fit.rate.gbps } : null;
  const shortest = [...options].sort((a, b) => a.km - b.km)[0];
  if (!shortest || (used && (shortest.km >= used.km || (shortest.fit?.rate.gbps ?? 0) >= used.gbps))) return null;

  const via = pathNodes(network, OPTICAL_SERVICE.from, shortest.path).slice(1, -1).map((id) => nodeName(network, id)).join(' and ');
  const least = Math.min(...OPTICAL_RATES.map((rate) => rate.slots));
  const why = !shortest.reachRate ? 'it is too long for either speed'
    : shortest.fit ? `it has room for only ${shortest.fit.rate.gbps} Gb/s`
      : shortest.longestGap === 0 ? `no slot, or lane of color, is free on ${shortest.path.length === 2 ? 'both' : 'all'} of its fibers`
        : `its widest shared gap is ${shortest.longestGap} of the ${least} slots a signal needs`;
  return `Why not go through ${via}? That route is shorter, at ${shortest.km} km, but ${why}.`;
}

export interface RouteRow {
  key: string;
  path: string[];
  name: string;
  km: number;
  state: 'carrying' | 'held' | 'cut' | 'pick' | 'fits' | 'slower' | 'rejected';
  /** One line an operator can act on. */
  reason: string;
  /** Slots this service holds or would take here. */
  place: { start: number; width: number } | null;
  /** Free on every span of the route, once this service's own slots are set aside. */
  free: boolean[];
  longestGap: number;
}

/** Every route between the two ends, judged from one drill frame: what carries traffic, what could, and what stops the rest. */
export function routeBoard(frame: SimState, rate: OpticalInputs['rate']): RouteRow[] {
  const working = frame.lightpaths[0];
  const backup = opticalBackup(frame);
  const { network } = frame;
  // Set the service's own slots aside, as the controller does, so a route is not blocked by the service itself.
  const open = working ? assessRestoration(network, working, OPTICAL_RATES).network : network;
  const rates = OPTICAL_RATES.filter((option) => option.gbps <= rate);
  const live = new Map(candidates(open, OPTICAL_SERVICE.from, OPTICAL_SERVICE.to, rates, rate).map((option) => [option.path.join(','), option]));
  const pick = frame.proposals[0]?.chosen.path.join(',');
  const intact = { ...network, spans: network.spans.map((span) => ({ ...span, up: true })) };
  return candidates(intact, OPTICAL_SERVICE.from, OPTICAL_SERVICE.to, rates, rate).map((route): RouteRow => {
    const { path, km } = route;
    const key = path.join(',');
    const option = live.get(key);
    const stops = pathNodes(network, OPTICAL_SERVICE.from, path).slice(1, -1).map((id) => nodeName(network, id));
    const base = {
      key, path, km, name: stops.length ? `Via ${stops.join(' and ')}` : 'Direct',
      free: commonFree(open, path), longestGap: option?.longestGap ?? 0,
    };
    const lit = [working, backup].find((item) => item?.state === 'up' && item.path.join(',') === key);
    if (lit) {
      const idle = lit === backup && working?.state === 'up';
      const place = { start: lit.start, width: lit.width };
      return { ...base, place, state: idle ? 'held' : 'carrying', reason: idle ? 'Slots held. No traffic until the working fiber fails.' : `Carrying ${lit.gbps} Gb/s.` };
    }
    if (!option) {
      const broken = path.filter((id) => !spanById(network, id).up);
      return { ...base, place: null, state: 'cut', reason: `${broken.join(', ')} is cut. Nothing can cross it.` };
    }
    const place = option.fit && { start: option.fit.start, width: option.fit.rate.slots };
    return {
      ...base, place, reason: option.note,
      state: !option.fit ? 'rejected' : key === pick ? 'pick' : option.fit.rate.gbps < rate ? 'slower' : 'fits',
    };
  }).sort((a, b) => a.km - b.km);
}

export function opticalReplayHash(inputs: OpticalInputs, stage: OpticalStage): string {
  const actions = OPTICAL_STAGES.slice(1, OPTICAL_STAGES.indexOf(stage) + 1).join('.');
  const version = inputs.strategy === 'reserve' ? 'v=2&strategy=reserve' : 'v=1';
  return `${OPTICAL_HASH}?${version}&rate=${inputs.rate}&load=${inputs.load}&steps=${actions}`;
}

/** Both versions encode inputs and intent, never a supplied route or result. */
export function parseOpticalReplay(hash: string): { inputs: OpticalInputs; stage: OpticalStage } | null {
  const match = /^\?(?:v=1|v=2&strategy=(reserve))&rate=(800|400)&load=(clear|fragmented|saturated)&steps=(provision(?:\.cut(?:\.restore)?)?)?$/
    .exec(hash.startsWith(OPTICAL_HASH) ? hash.slice(OPTICAL_HASH.length) : '');
  if (!match || match[0].length !== hash.length - OPTICAL_HASH.length) return null;
  const inputs: OpticalInputs = {
    rate: match[2] === '800' ? 800 : 400,
    load: match[3] as OpticalInputs['load'],
    ...(match[1] ? { strategy: 'reserve' } : {}),
  };
  const stage = OPTICAL_STAGES[match[4]?.split('.').length ?? 0]!;
  return runOptical(inputs, stage)[stage] ? { inputs, stage } : null;
}
