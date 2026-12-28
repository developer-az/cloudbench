/**
 * Routing and wavelength assignment on a small optical mesh, the job a controller does when it
 * lights a wavelength. A wavelength must use the same slice of spectrum on every span it crosses
 * (wavelength continuity), and a higher rate reaches a shorter distance. Spectrum is a row of 50 GHz
 * slots (the ITU grid); how many slots a rate needs is a modeled assumption. Everything is pure.
 */

export interface Node {
  id: string;
  name: string;
  /** Where the site is drawn on the map. Not geography. */
  x: number;
  y: number;
}

export interface Span {
  id: string;
  a: string;
  z: string;
  km: number;
  kind: 'metro' | 'longhaul';
  up: boolean;
  /** Slot numbers already in use on this span, by other traffic or by lightpaths. */
  occupied: number[];
}

export interface RateOption {
  gbps: number;
  reachKm: number;
  /** How many 50 GHz slots this rate occupies. A modeled assumption. */
  slots: number;
}

export interface Network {
  nodes: Node[];
  spans: Span[];
  slotCount: number;
}

export interface Lightpath {
  id: string;
  from: string;
  to: string;
  gbps: number;
  /** Span ids, in order from `from` to `to`. */
  path: string[];
  start: number;
  width: number;
  state: 'up' | 'down';
}

export interface Request {
  id: string;
  from: string;
  to: string;
  gbps: number;
  /** Spans the route must not use, to keep two lightpaths on different spans. */
  avoid?: string[];
}

/** One way to get from A to Z, and what it could carry. */
export interface Candidate {
  path: string[];
  km: number;
  /** The highest rate the distance allows, ignoring spectrum. Null when the path is too long for every rate. */
  reachRate: RateOption | null;
  /** The highest rate that also finds free spectrum, with where it starts. */
  fit: { rate: RateOption; start: number } | null;
  /** The longest run of slots free on every span of the path. */
  longestGap: number;
  /** Why this is not the best it could be, in plain words. */
  note: string;
}

export interface Proposal {
  lightpathId: string;
  from: Lightpath;
  options: Candidate[];
  chosen: Candidate & { fit: NonNullable<Candidate['fit']> };
  warnings: string[];
}

export interface LogEntry {
  step: number;
  actor: 'you' | 'software';
  text: string;
}

const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

export function slotRange(start: number, width: number): number[] {
  return Array.from({ length: width }, (_, i) => start + i);
}

export function spanById(network: Network, id: string): Span {
  const span = network.spans.find((item) => item.id === id);
  if (!span) throw new Error(`No span ${id}`);
  return span;
}

export function pathKm(network: Network, path: readonly string[]): number {
  return path.reduce((sum, id) => sum + spanById(network, id).km, 0);
}

/** The nodes a path visits, in order, starting at `from`. */
export function pathNodes(network: Network, from: string, path: readonly string[]): string[] {
  const nodes = [from];
  for (const id of path) {
    const span = spanById(network, id);
    nodes.push(span.a === nodes[nodes.length - 1] ? span.z : span.a);
  }
  return nodes;
}

/** True for each slot that is free on every span of the path, and false when any span is down. */
export function commonFree(network: Network, path: readonly string[]): boolean[] {
  const free = Array.from({ length: network.slotCount }, () => true);
  for (const id of path) {
    const span = spanById(network, id);
    for (let slot = 0; slot < network.slotCount; slot++) {
      if (!span.up || span.occupied.includes(slot)) free[slot] = false;
    }
  }
  return free;
}

export function longestRun(free: readonly boolean[]): number {
  let best = 0;
  let run = 0;
  for (const slot of free) {
    run = slot ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** The lowest start of `width` slots in a row that are all free, or null. */
export function firstFit(free: readonly boolean[], width: number): number | null {
  let run = 0;
  for (let slot = 0; slot < free.length; slot++) {
    run = free[slot] ? run + 1 : 0;
    if (run === width) return slot - width + 1;
  }
  return null;
}

function allPaths(network: Network, from: string, to: string, usable: (span: Span) => boolean): string[][] {
  const found: string[][] = [];
  const walk = (at: string, seen: Set<string>, path: string[]) => {
    if (at === to) {
      found.push(path);
      return;
    }
    for (const span of network.spans) {
      if (!usable(span) || (span.a !== at && span.z !== at)) continue;
      const next = span.a === at ? span.z : span.a;
      if (seen.has(next)) continue;
      walk(next, new Set(seen).add(next), [...path, span.id]);
    }
  };
  walk(from, new Set([from]), []);
  return found;
}

const sortedRates = (rates: readonly RateOption[]) => [...rates].sort((a, b) => b.gbps - a.gbps);

function describe(candidate: Omit<Candidate, 'note'>, rates: readonly RateOption[], wantGbps: number): string {
  const { reachRate, fit, km, longestGap } = candidate;
  if (!reachRate) return `${km} km is too long for any rate in this model.`;
  if (!fit) return `No gap of ${rates.find((r) => r.gbps === reachRate.gbps)!.slots} slots is free on every span. The longest shared gap is ${longestGap}.`;
  if (fit.rate.gbps < reachRate.gbps) {
    return `Spectrum is split into small gaps (longest ${longestGap} slots), so only ${rateWords(fit.rate.gbps)} fits, though the distance allows ${rateWords(reachRate.gbps)}.`;
  }
  if (fit.rate.gbps < wantGbps) return `${km} km is beyond the ${rateWords(wantGbps)} reach of ${rates.find((r) => r.gbps === wantGbps)?.reachKm ?? 0} km, so the rate drops to ${rateWords(fit.rate.gbps)}.`;
  return 'Fits at the requested rate.';
}

/** Every simple path over spans that are up, with the best rate each could carry. */
export function candidates(
  network: Network,
  from: string,
  to: string,
  rates: readonly RateOption[],
  wantGbps: number,
): Candidate[] {
  if (from === to) return [];
  const desc = sortedRates(rates);
  return allPaths(network, from, to, (span) => span.up).map((path) => {
    const km = pathKm(network, path);
    const free = commonFree(network, path);
    const reachRate = desc.find((rate) => rate.reachKm >= km) ?? null;
    let fit: Candidate['fit'] = null;
    for (const rate of desc) {
      if (rate.reachKm < km) continue;
      const start = firstFit(free, rate.slots);
      if (start !== null) {
        fit = { rate, start };
        break;
      }
    }
    const partial = { path, km, reachRate, fit, longestGap: longestRun(free) };
    return { ...partial, note: describe(partial, rates, wantGbps) };
  });
}

/** Highest rate first, then the shorter path, then the lowest span ids. */
export function rankCandidates(options: readonly Candidate[]): Candidate[] {
  return [...options].sort(
    (a, b) =>
      (b.fit?.rate.gbps ?? 0) - (a.fit?.rate.gbps ?? 0) ||
      a.km - b.km ||
      a.path.join(',').localeCompare(b.path.join(','), 'en', { numeric: true }),
  );
}

function occupy(network: Network, path: readonly string[], slots: readonly number[], add: boolean): Network {
  return {
    ...network,
    spans: network.spans.map((span) => {
      if (!path.includes(span.id)) return span;
      const occupied = add
        ? [...new Set([...span.occupied, ...slots])].sort((a, b) => a - b)
        : span.occupied.filter((slot) => !slots.includes(slot));
      return { ...span, occupied };
    }),
  };
}

export function syncStates(network: Network, lightpaths: readonly Lightpath[]): Lightpath[] {
  const down = new Set(network.spans.filter((span) => !span.up).map((span) => span.id));
  return lightpaths.map((lp) => ({ ...lp, state: lp.path.some((id) => down.has(id)) ? 'down' : 'up' }));
}

/** Where a rate would start on a path: null when the path is too long for it or no shared gap is wide enough. */
export function fitsAt(network: Network, path: readonly string[], rate: RateOption): number | null {
  if (pathKm(network, path) > rate.reachKm) return null;
  return firstFit(commonFree(network, path), rate.slots);
}

/** The route a controller would pick for a rate: the shortest path that has both the reach and a shared gap. */
export function chooseRoute(
  network: Network,
  from: string,
  to: string,
  rate: RateOption,
  avoid: readonly string[] = [],
): { path: string[]; start: number } | null {
  if (from === to) return null;
  const workable = allPaths(network, from, to, (span) => span.up)
    .filter((path) => !avoid.some((id) => path.includes(id)))
    .flatMap((path) => {
      const start = fitsAt(network, path, rate);
      return start === null ? [] : [{ path, start, km: pathKm(network, path) }];
    })
    .sort((a, b) => a.km - b.km || a.path.join(',').localeCompare(b.path.join(','), 'en', { numeric: true }));
  const pick = workable[0];
  return pick ? { path: pick.path, start: pick.start } : null;
}

export type Provisioned =
  | { ok: true; network: Network; lightpaths: Lightpath[] }
  | { ok: false; reason: string };

/** Lights the requested rate on the shortest path that has both the reach and a continuous gap of spectrum. */
export function provision(
  network: Network,
  lightpaths: readonly Lightpath[],
  request: Request,
  rates: readonly RateOption[],
): Provisioned {
  // The same lightpath id twice reserves spectrum once.
  if (lightpaths.some((lp) => lp.id === request.id)) return { ok: true, network, lightpaths: [...lightpaths] };
  if (request.from === request.to) return { ok: false, reason: 'Pick two different sites.' };
  const rate = rates.find((item) => item.gbps === request.gbps);
  if (!rate) return { ok: false, reason: `${rateWords(request.gbps)} is not a rate in this model.` };
  const options = candidates(network, request.from, request.to, rates, request.gbps).filter(
    (candidate) => !request.avoid?.some((id) => candidate.path.includes(id)),
  );
  if (options.length === 0) {
    return { ok: false, reason: `No route between ${nodeName(network, request.from)} and ${nodeName(network, request.to)}.` };
  }
  const workable = options
    .map((candidate) => {
      if (candidate.km > rate.reachKm) return null;
      const start = firstFit(commonFree(network, candidate.path), rate.slots);
      return start === null ? null : { candidate, start };
    })
    .filter((item): item is { candidate: Candidate; start: number } => item !== null)
    .sort((a, b) => a.candidate.km - b.candidate.km || a.candidate.path.join(',').localeCompare(b.candidate.path.join(','), 'en', { numeric: true }));
  const pick = workable[0];
  if (!pick) {
    const shortest = [...options].sort((a, b) => a.km - b.km)[0]!;
    const reasons = shortest.km > rate.reachKm
      ? `${rateWords(request.gbps)} reaches ${rate.reachKm} km in this model, and the shortest route is ${shortest.km} km.`
      : `No gap of ${rate.slots} slots is free on every span. On ${shortest.path.join(' and ')} the longest shared gap is ${shortest.longestGap}.`;
    return { ok: false, reason: reasons };
  }
  const lightpath: Lightpath = {
    id: request.id,
    from: request.from,
    to: request.to,
    gbps: request.gbps,
    path: pick.candidate.path,
    start: pick.start,
    width: rate.slots,
    state: 'up',
  };
  const next = occupy(network, lightpath.path, slotRange(lightpath.start, lightpath.width), true);
  return { ok: true, network: next, lightpaths: syncStates(next, [...lightpaths, lightpath]) };
}

export function nodeName(network: Network, id: string): string {
  return network.nodes.find((node) => node.id === id)?.name ?? id;
}

export function failSpan(network: Network, spanId: string): Network {
  return { ...network, spans: network.spans.map((span) => (span.id === spanId ? { ...span, up: false } : span)) };
}

export function repairSpan(network: Network, spanId: string): Network {
  return { ...network, spans: network.spans.map((span) => (span.id === spanId ? { ...span, up: true } : span)) };
}

/** Lightpaths whose path crosses a span that is down. */
export function impacted(lightpaths: readonly Lightpath[], network: Network): Lightpath[] {
  const down = new Set(network.spans.filter((span) => !span.up).map((span) => span.id));
  return lightpaths.filter((lp) => lp.path.some((id) => down.has(id)));
}

const rateWords = (gbps: number) => (gbps >= 1000 ? `${Number((gbps / 1000).toFixed(2))} Tb/s` : `${gbps} Gb/s`);

/** Test routes after releasing only this circuit's reservation, including when none fits. */
export function assessRestoration(
  network: Network,
  lightpath: Lightpath,
  rates: readonly RateOption[],
) {
  // The lightpath's own spectrum is released first, so spans it already uses can be reused.
  const released = occupy(network, lightpath.path, slotRange(lightpath.start, lightpath.width), false);
  // Restoration never offers more than the lightpath had.
  const allowed = rates.filter((rate) => rate.gbps <= lightpath.gbps);
  return {
    network: released,
    options: rankCandidates(candidates(released, lightpath.from, lightpath.to, allowed, lightpath.gbps)),
  };
}

/** A way to restore a down lightpath, possibly at a lower rate, or null. Nothing is changed. */
export function proposeRestoration(
  network: Network,
  lightpath: Lightpath,
  rates: readonly RateOption[],
): Proposal | null {
  const { options } = assessRestoration(network, lightpath, rates);
  const chosen = options.find((option) => option.fit !== null) as Proposal['chosen'] | undefined;
  if (!chosen) return null;
  const warnings: string[] = [];
  if (chosen.fit.rate.gbps < lightpath.gbps) {
    warnings.push(
      `Rate drops from ${rateWords(lightpath.gbps)} to ${rateWords(chosen.fit.rate.gbps)}: ${chosen.note}`,
    );
  }
  const shorter = options.find(
    (option) => option !== chosen && option.km < chosen.km && (option.fit?.rate.gbps ?? 0) < chosen.fit.rate.gbps,
  );
  if (shorter) {
    warnings.push(
      `The shorter path ${shorter.path.join(' and ')} (${shorter.km} km) could carry only ${shorter.fit ? rateWords(shorter.fit.rate.gbps) : 'nothing'}. ${shorter.note}`,
    );
  }
  return { lightpathId: lightpath.id, from: lightpath, options, chosen, warnings };
}

export function applyRestoration(
  network: Network,
  lightpaths: readonly Lightpath[],
  proposal: Proposal,
): { network: Network; lightpaths: Lightpath[] } {
  const old = proposal.from;
  const released = occupy(network, old.path, slotRange(old.start, old.width), false);
  const { chosen } = proposal;
  const moved: Lightpath = {
    ...old,
    gbps: chosen.fit.rate.gbps,
    path: chosen.path,
    start: chosen.fit.start,
    width: chosen.fit.rate.slots,
  };
  const next = occupy(released, moved.path, slotRange(moved.start, moved.width), true);
  return { network: next, lightpaths: syncStates(next, lightpaths.map((lp) => (lp.id === moved.id ? moved : lp))) };
}

/** What a controller would do at each node to light the lightpath, in order. */
export function workflow(network: Network, lightpath: Lightpath): { node: string; role: 'add' | 'pass' | 'drop'; task: string }[] {
  const nodes = pathNodes(network, lightpath.from, lightpath.path);
  const slots = `slots ${lightpath.start} to ${lightpath.start + lightpath.width - 1}`;
  return nodes.map((id, index) => {
    const name = nodeName(network, id);
    if (index === 0) return { node: name, role: 'add' as const, task: `Tune the transponder to ${slots} and set the add port of the wavelength-selective switch.` };
    if (index === nodes.length - 1) return { node: name, role: 'drop' as const, task: `Open the drop port for ${slots} and tune the receiver to it.` };
    return { node: name, role: 'pass' as const, task: `Open a pass-through for ${slots} on the switch, then balance the channel power.` };
  });
}

export interface SimState {
  network: Network;
  lightpaths: Lightpath[];
  log: LogEntry[];
  proposals: Proposal[];
  rejected: string[];
  /** Shown to the reader after the last action. */
  message: string;
}

export type Action =
  | { type: 'provision'; request: Request }
  | { type: 'fail'; spanId: string }
  | { type: 'repair'; spanId: string }
  | { type: 'detect' }
  | { type: 'approve'; lightpathId: string }
  | { type: 'reject'; lightpathId: string };

export function initialState(network: Network, lightpaths: readonly Lightpath[] = []): SimState {
  return { network, lightpaths: [...lightpaths], log: [], proposals: [], rejected: [], message: '' };
}

export function record(log: readonly LogEntry[], entry: Omit<LogEntry, 'step'>): LogEntry[] {
  return [...log, { step: log.length + 1, ...entry }];
}

const words = (path: readonly string[]) => path.join(' and ');

function proposalsFor(
  network: Network,
  lightpaths: readonly Lightpath[],
  rates: readonly RateOption[],
  rejected: readonly string[],
): Proposal[] {
  return impacted(lightpaths, network)
    .filter((lp) => !rejected.includes(lp.id))
    .sort((a, b) => b.gbps - a.gbps || byNumber(a.id, b.id))
    .flatMap((lp) => {
      const proposal = proposeRestoration(network, lp, rates);
      return proposal ? [proposal] : [];
    });
}

/** One action in, one new state out, and exactly one new log entry per change. */
export function act(state: SimState, action: Action, rates: readonly RateOption[]): SimState {
  const { network, lightpaths, log } = state;
  switch (action.type) {
    case 'provision': {
      const done = provision(network, lightpaths, action.request, rates);
      if (!done.ok) return { ...state, message: done.reason };
      if (lightpaths.some((lp) => lp.id === action.request.id)) {
        return { ...state, message: `${action.request.id} is already lit.` };
      }
      const made = done.lightpaths.find((lp) => lp.id === action.request.id)!;
      const text = `Lit ${made.id}: ${nodeName(network, made.from)} to ${nodeName(network, made.to)}, ${rateWords(made.gbps)}, over ${words(made.path)}, slots ${made.start} to ${made.start + made.width - 1}.`;
      return { ...state, network: done.network, lightpaths: done.lightpaths, log: record(log, { actor: 'you', text }), proposals: [], message: text };
    }
    case 'fail': {
      const next = failSpan(network, action.spanId);
      const text = `Cut ${action.spanId}.`;
      return { ...state, network: next, lightpaths: syncStates(next, lightpaths), log: record(log, { actor: 'you', text }), proposals: [], rejected: [], message: text };
    }
    case 'repair': {
      const next = repairSpan(network, action.spanId);
      const text = `Repaired ${action.spanId}.`;
      return { ...state, network: next, lightpaths: syncStates(next, lightpaths), log: record(log, { actor: 'you', text }), proposals: [], rejected: [], message: text };
    }
    case 'detect': {
      const hit = impacted(lightpaths, network);
      if (hit.length === 0) {
        const text = 'Checked the network. No lightpath is affected.';
        return { ...state, log: record(log, { actor: 'software', text }), proposals: [], message: text };
      }
      const proposals = proposalsFor(network, lightpaths, rates, state.rejected);
      const names = hit.map((lp) => lp.id).join(', ');
      const text = proposals.length
        ? `Flagged ${names} as down. Suggested a restoration path for ${proposals.map((p) => p.lightpathId).join(', ')}.`
        : `Flagged ${names} as down. No path has the reach and spectrum to restore it.`;
      return { ...state, log: record(log, { actor: 'software', text }), proposals, message: text };
    }
    case 'approve': {
      const proposal = state.proposals.find((item) => item.lightpathId === action.lightpathId);
      if (!proposal) return state;
      const next = applyRestoration(network, lightpaths, proposal);
      const text = `Approved the suggestion: ${proposal.lightpathId} now runs at ${rateWords(proposal.chosen.fit.rate.gbps)} over ${words(proposal.chosen.path)}.`;
      return {
        ...state,
        ...next,
        log: record(log, { actor: 'you', text }),
        proposals: proposalsFor(next.network, next.lightpaths, rates, state.rejected),
        message: text,
      };
    }
    case 'reject': {
      const proposal = state.proposals.find((item) => item.lightpathId === action.lightpathId);
      if (!proposal) return state;
      const text = `Rejected the suggestion for ${proposal.lightpathId}. Nothing changed.`;
      const rejected = [...state.rejected, proposal.lightpathId];
      return { ...state, log: record(log, { actor: 'you', text }), rejected, proposals: state.proposals.filter((item) => item !== proposal), message: text };
    }
  }
}
