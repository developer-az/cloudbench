/**
 * A teaching simulation of what network operations software does: inventory, orchestration and
 * assurance, with a person approving a suggested fix. It is not Blue Planet and does not copy how it
 * behaves. The "agent" is an ordinary path search, not an AI model. Everything here is pure.
 */

export interface Site {
  id: string;
  name: string;
}

export interface Link {
  id: string;
  a: string;
  z: string;
  capacityG: number;
  usedG: number;
  up: boolean;
}

export interface Network {
  sites: Site[];
  links: Link[];
}

export interface Service {
  id: string;
  from: string;
  to: string;
  sizeG: number;
  /** Link ids, in order from `from` to `to`. */
  path: string[];
  state: 'up' | 'down';
}

export interface Change {
  linkId: string;
  usedBefore: number;
  usedAfter: number;
}

export interface Proposal {
  serviceId: string;
  newPath: string[];
  changes: Change[];
  warnings: string[];
}

export interface LogEntry {
  step: number;
  actor: 'you' | 'software';
  text: string;
}

export interface Request {
  id: string;
  from: string;
  to: string;
  sizeG: number;
}

export type Provisioned =
  | { ok: true; network: Network; services: Service[] }
  | { ok: false; reason: string };

export function freeG(link: Link): number {
  return link.capacityG - link.usedG;
}

const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

function compareIds(a: readonly string[], b: readonly string[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const order = byNumber(a[i]!, b[i]!);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

function allPaths(network: Network, from: string, to: string, usable: (link: Link) => boolean): string[][] {
  const found: string[][] = [];
  const walk = (at: string, seen: Set<string>, path: string[]) => {
    if (at === to) {
      found.push(path);
      return;
    }
    for (const link of network.links) {
      if (!usable(link) || (link.a !== at && link.z !== at)) continue;
      const next = link.a === at ? link.z : link.a;
      if (seen.has(next)) continue;
      walk(next, new Set(seen).add(next), [...path, link.id]);
    }
  };
  walk(from, new Set([from]), []);
  return found;
}

function best(paths: string[][]): string[] | null {
  if (paths.length === 0) return null;
  return [...paths].sort((a, b) => a.length - b.length || compareIds(a, b))[0]!;
}

/** The path with the fewest hops that has room on every up link; ties go to the lowest link ids. */
export function findPath(network: Network, from: string, to: string, sizeG: number): string[] | null {
  if (from === to) return null;
  return best(allPaths(network, from, to, (link) => link.up && freeG(link) >= sizeG));
}

const siteName = (network: Network, id: string) => network.sites.find((site) => site.id === id)?.name ?? id;

export function syncStates(network: Network, services: readonly Service[]): Service[] {
  const down = new Set(network.links.filter((link) => !link.up).map((link) => link.id));
  return services.map((service) => ({ ...service, state: service.path.some((id) => down.has(id)) ? 'down' : 'up' }));
}

function bump(network: Network, linkIds: readonly string[], deltaG: number): Network {
  return {
    ...network,
    links: network.links.map((link) => (linkIds.includes(link.id) ? { ...link, usedG: link.usedG + deltaG } : link)),
  };
}

export function provision(network: Network, services: readonly Service[], request: Request): Provisioned {
  // The same service id twice reserves capacity once.
  if (services.some((service) => service.id === request.id)) return { ok: true, network, services: [...services] };
  if (request.from === request.to) return { ok: false, reason: 'Pick two different places.' };
  const path = findPath(network, request.from, request.to, request.sizeG);
  if (!path) {
    const open = best(allPaths(network, request.from, request.to, (link) => link.up));
    if (!open) return { ok: false, reason: `No route between ${siteName(network, request.from)} and ${siteName(network, request.to)}.` };
    const full = network.links.find((link) => open.includes(link.id) && freeG(link) < request.sizeG)!;
    return { ok: false, reason: `${full.id} is full: it has ${freeG(full)}G free and the service needs ${request.sizeG}G.` };
  }
  const service: Service = { id: request.id, from: request.from, to: request.to, sizeG: request.sizeG, path, state: 'up' };
  const next = bump(network, path, request.sizeG);
  return { ok: true, network: next, services: syncStates(next, [...services, service]) };
}

export function failLink(network: Network, linkId: string): Network {
  return { ...network, links: network.links.map((link) => (link.id === linkId ? { ...link, up: false } : link)) };
}

export function repairLink(network: Network, linkId: string): Network {
  return { ...network, links: network.links.map((link) => (link.id === linkId ? { ...link, up: true } : link)) };
}

/** Services whose path crosses a down link. */
export function impacted(services: readonly Service[], network: Network): Service[] {
  const down = new Set(network.links.filter((link) => !link.up).map((link) => link.id));
  return services.filter((service) => service.path.some((id) => down.has(id)));
}

/** A way around the break, or null when no other path has room. Nothing is changed. */
export function proposeFix(network: Network, service: Service): Proposal | null {
  // The service's own capacity is released first, so links it already uses can be kept.
  const released = bump(network, service.path, -service.sizeG);
  const newPath = findPath(released, service.from, service.to, service.sizeG);
  if (!newPath) return null;
  const used = (net: Network, id: string) => net.links.find((link) => link.id === id)!.usedG;
  const touched = [...new Set([...service.path, ...newPath])].sort(byNumber);
  const changes: Change[] = touched
    .map((linkId) => ({
      linkId,
      usedBefore: used(network, linkId),
      usedAfter: used(released, linkId) + (newPath.includes(linkId) ? service.sizeG : 0),
    }))
    .filter((change) => change.usedBefore !== change.usedAfter);
  const warnings = changes
    .filter((change) => newPath.includes(change.linkId))
    .flatMap((change) => {
      const link = network.links.find((item) => item.id === change.linkId)!;
      return change.usedAfter === link.capacityG && change.usedBefore < link.capacityG
        ? [`Uses the last free ${service.sizeG}G between ${siteName(network, link.a)} and ${siteName(network, link.z)}.`]
        : [];
    });
  return { serviceId: service.id, newPath, changes, warnings };
}

export function applyFix(
  network: Network,
  services: readonly Service[],
  proposal: Proposal,
): { network: Network; services: Service[] } {
  const next: Network = {
    ...network,
    links: network.links.map((link) => {
      const change = proposal.changes.find((item) => item.linkId === link.id);
      return change ? { ...link, usedG: change.usedAfter } : link;
    }),
  };
  const moved = services.map((service) =>
    service.id === proposal.serviceId ? { ...service, path: proposal.newPath } : service,
  );
  return { network: next, services: syncStates(next, moved) };
}

export function record(log: readonly LogEntry[], entry: Omit<LogEntry, 'step'>): LogEntry[] {
  return [...log, { step: log.length + 1, ...entry }];
}

export interface SimState {
  network: Network;
  services: Service[];
  log: LogEntry[];
  proposal: Proposal | null;
  /** Shown to the reader after the last action. */
  message: string;
}

export type Action =
  | { type: 'provision'; request: Request }
  | { type: 'fail'; linkId: string }
  | { type: 'detect' }
  | { type: 'approve' }
  | { type: 'reject' }
  | { type: 'repair'; linkId: string };

export function initialState(network: Network): SimState {
  return { network, services: [], log: [], proposal: null, message: '' };
}

const pathWords = (path: readonly string[]) => path.join(' and ');

/** One action in, one new state out, and exactly one new log entry per change. */
export function act(state: SimState, action: Action): SimState {
  const { network, services, log } = state;
  switch (action.type) {
    case 'provision': {
      const done = provision(network, services, action.request);
      if (!done.ok) return { ...state, message: done.reason };
      if (services.some((service) => service.id === action.request.id)) {
        return { ...state, message: `${action.request.id} is already set up.` };
      }
      const made = done.services.find((service) => service.id === action.request.id)!;
      const text = `Set up ${made.id}: ${siteName(network, made.from)} to ${siteName(network, made.to)}, ${made.sizeG}G, over ${pathWords(made.path)}.`;
      return { ...state, network: done.network, services: done.services, log: record(log, { actor: 'you', text }), proposal: null, message: text };
    }
    case 'fail': {
      const next = failLink(network, action.linkId);
      const text = `Broke ${action.linkId}.`;
      return { ...state, network: next, services: syncStates(next, services), log: record(log, { actor: 'you', text }), proposal: null, message: text };
    }
    case 'repair': {
      const next = repairLink(network, action.linkId);
      const text = `Repaired ${action.linkId}.`;
      return { ...state, network: next, services: syncStates(next, services), log: record(log, { actor: 'you', text }), proposal: null, message: text };
    }
    case 'detect': {
      const hit = impacted(services, network);
      if (hit.length === 0) {
        const text = 'Checked the network. No service is affected.';
        return { ...state, log: record(log, { actor: 'software', text }), proposal: null, message: text };
      }
      const names = hit.map((service) => service.id).join(', ');
      const proposal = proposeFix(network, hit[0]!);
      const text = proposal
        ? `Flagged ${names} as down. Suggested a new path for ${proposal.serviceId}: ${pathWords(proposal.newPath)}.`
        : `Flagged ${names} as down. No other path has room.`;
      return { ...state, log: record(log, { actor: 'software', text }), proposal, message: text };
    }
    case 'approve': {
      if (!state.proposal) return state;
      const next = applyFix(network, services, state.proposal);
      const text = `Approved the suggestion: ${state.proposal.serviceId} now runs over ${pathWords(state.proposal.newPath)}.`;
      return { ...state, ...next, log: record(log, { actor: 'you', text }), proposal: null, message: text };
    }
    case 'reject': {
      if (!state.proposal) return state;
      const text = `Rejected the suggestion for ${state.proposal.serviceId}. Nothing changed.`;
      return { ...state, log: record(log, { actor: 'you', text }), proposal: null, message: text };
    }
  }
}
