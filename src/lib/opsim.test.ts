import { describe, expect, it } from 'vitest';
import data from '../data/learn-opsim.json';
import type { LearnOpsimModule } from '../types';
import {
  act,
  applyFix,
  failLink,
  findPath,
  freeG,
  impacted,
  initialState,
  proposeFix,
  provision,
  record,
  repairLink,
  type Network,
  type Request,
  type SimState,
} from './opsim';

const module = data as LearnOpsimModule;
const network = module.network;
const req: Request = { id: 'S1', from: 'alder', to: 'cedar', sizeG: 100 };
const used = (net: Network) => Object.fromEntries(net.links.map((l) => [l.id, l.usedG]));
const start = initialState(network);

function ok(result: ReturnType<typeof provision>) {
  if (!result.ok) throw new Error(result.reason);
  return result;
}

describe('the walk-through', () => {
  it('1. sets up S1 over L1 and L2, which both show 200G used', () => {
    const made = ok(provision(network, [], req));
    expect(made.services[0]!.path).toEqual(['L1', 'L2']);
    expect(used(made.network)).toMatchObject({ L1: 200, L2: 200, L3: 300, L4: 0 });
  });

  it('2. breaking L2 flags S1 and nothing else', () => {
    const made = ok(provision(network, [], req));
    const other = ok(provision(made.network, made.services, { id: 'S2', from: 'dogwood', to: 'elm', sizeG: 100 }));
    const broken = failLink(other.network, 'L2');
    expect(impacted(other.services, broken).map((s) => s.id)).toEqual(['S1']);
  });

  it('3. proposes L3 and L4 and warns that it uses the last free 100G between Alder and Dogwood', () => {
    const made = ok(provision(network, [], req));
    const broken = failLink(made.network, 'L2');
    const proposal = proposeFix(broken, made.services[0]!)!;
    expect(proposal.newPath).toEqual(['L3', 'L4']);
    expect(proposal.warnings).toEqual(['Uses the last free 100G between Alder and Dogwood.']);
  });

  it('4. approving puts S1 up on L3 and L4, with L3 at 400G and L1 back to 100G', () => {
    let state: SimState = act(start, { type: 'provision', request: req });
    state = act(state, { type: 'fail', linkId: 'L2' });
    state = act(state, { type: 'detect' });
    state = act(state, { type: 'approve' });
    expect(state.services[0]).toMatchObject({ path: ['L3', 'L4'], state: 'up' });
    expect(used(state.network)).toMatchObject({ L3: 400, L1: 100 });
  });

  it('4. rejecting leaves the network and services deeply equal, and the service down until repair', () => {
    let state: SimState = act(start, { type: 'provision', request: req });
    state = act(state, { type: 'fail', linkId: 'L2' });
    state = act(state, { type: 'detect' });
    const before = { network: state.network, services: state.services };
    state = act(state, { type: 'reject' });
    expect({ network: state.network, services: state.services }).toEqual(before);
    expect(state.services[0]!.state).toBe('down');
    state = act(state, { type: 'repair', linkId: 'L2' });
    expect(state.services[0]!.state).toBe('up');
  });
});

describe('findPath', () => {
  it('breaks a two-hop tie by the lowest link ids', () => {
    expect(findPath(network, 'alder', 'cedar', 100)).toEqual(['L1', 'L2']);
  });

  it('never uses a down link', () => {
    const broken = failLink(network, 'L2');
    expect(findPath(broken, 'alder', 'cedar', 100)).toEqual(['L3', 'L4']);
  });

  it('returns null when no path has room, or the ends are the same', () => {
    expect(findPath(network, 'alder', 'cedar', 400)).toBeNull();
    expect(findPath(network, 'alder', 'alder', 10)).toBeNull();
  });

  it('prefers fewer hops over lower ids', () => {
    const roomy: Network = {
      ...network,
      links: network.links.map((l) => (l.id === 'L2' ? { ...l, usedG: 400 } : l)),
    };
    expect(findPath(roomy, 'alder', 'cedar', 100)).toEqual(['L3', 'L4']);
  });
});

describe('provisioning', () => {
  it('reserves capacity once for the same service id', () => {
    const once = ok(provision(network, [], req));
    const twice = ok(provision(once.network, once.services, req));
    expect(used(twice.network)).toEqual(used(once.network));
    expect(twice.services.length).toBe(1);
  });

  it('names the full link when there is no room', () => {
    const result = provision(network, [], { ...req, sizeG: 350 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe('L1 is full: it has 300G free and the service needs 350G.');
  });

  it('says so when two sites cannot be connected at all', () => {
    const alone = failLink(failLink(network, 'L1'), 'L3');
    const none = provision(alone, [], { ...req, sizeG: 10, to: 'birch' });
    expect(none.ok).toBe(false);
    if (!none.ok) expect(none.reason).toBe('No route between Alder and Birch.');
  });
});

describe('proposals', () => {
  it('never include a down link and never exceed capacity', () => {
    const made = ok(provision(network, [], req));
    const broken = failLink(made.network, 'L2');
    const proposal = proposeFix(broken, made.services[0]!)!;
    for (const linkId of proposal.newPath) expect(broken.links.find((l) => l.id === linkId)!.up).toBe(true);
    for (const change of proposal.changes) {
      expect(change.usedAfter).toBeLessThanOrEqual(broken.links.find((l) => l.id === change.linkId)!.capacityG);
    }
  });

  it('warns exactly when a link would reach zero free capacity', () => {
    const made = ok(provision(network, [], req));
    const broken = failLink(made.network, 'L2');
    const proposal = proposeFix(broken, made.services[0]!)!;
    const applied = applyFix(broken, made.services, proposal);
    const zero = applied.network.links.filter((l) => freeG(l) === 0 && proposal.newPath.includes(l.id));
    expect(proposal.warnings.length).toBe(zero.length);
    // With L3 emptier there is room to spare, so no warning.
    const roomy: Network = { ...broken, links: broken.links.map((l) => (l.id === 'L3' ? { ...l, usedG: 100 } : l)) };
    expect(proposeFix(roomy, made.services[0]!)!.warnings).toEqual([]);
  });

  it('returns null when there is no other path', () => {
    const made = ok(provision(network, [], req));
    const cut = failLink(failLink(made.network, 'L2'), 'L4');
    expect(proposeFix(cut, made.services[0]!)).not.toBeNull(); // via Elm
    const cut2 = failLink(cut, 'L6');
    expect(proposeFix(cut2, made.services[0]!)).toBeNull();
  });

  it('does not change the network it is given', () => {
    const made = ok(provision(network, [], req));
    const broken = failLink(made.network, 'L2');
    const before = JSON.stringify(broken);
    proposeFix(broken, made.services[0]!);
    expect(JSON.stringify(broken)).toBe(before);
  });
});

describe('capacity accounting', () => {
  it('after approve then repair, every link equals its starting load plus the services crossing it', () => {
    let state: SimState = act(start, { type: 'provision', request: req });
    state = act(state, { type: 'fail', linkId: 'L2' });
    state = act(state, { type: 'detect' });
    state = act(state, { type: 'approve' });
    state = act(state, { type: 'repair', linkId: 'L2' });
    for (const link of state.network.links) {
      const base = network.links.find((l) => l.id === link.id)!.usedG;
      const crossing = state.services.filter((s) => s.path.includes(link.id)).reduce((sum, s) => sum + s.sizeG, 0);
      expect(link.usedG, link.id).toBe(base + crossing);
    }
  });

  it('repairLink brings the link back up', () => {
    expect(repairLink(failLink(network, 'L2'), 'L2').links.find((l) => l.id === 'L2')!.up).toBe(true);
  });
});

describe('the log', () => {
  it('adds one entry per state change, with the right actor', () => {
    let state: SimState = start;
    const steps: [Parameters<typeof act>[1], 'you' | 'software'][] = [
      [{ type: 'provision', request: req }, 'you'],
      [{ type: 'fail', linkId: 'L2' }, 'you'],
      [{ type: 'detect' }, 'software'],
      [{ type: 'approve' }, 'you'],
      [{ type: 'repair', linkId: 'L2' }, 'you'],
    ];
    steps.forEach(([action, actor], index) => {
      state = act(state, action);
      expect(state.log.length).toBe(index + 1);
      expect(state.log[index]).toMatchObject({ step: index + 1, actor });
    });
  });

  it('adds nothing when an action fails or does nothing', () => {
    expect(act(start, { type: 'approve' }).log.length).toBe(0);
    expect(act(start, { type: 'provision', request: { ...req, to: 'alder' } }).log.length).toBe(0);
  });

  it('record returns a new log', () => {
    const log = [] as ReturnType<typeof record>;
    const next = record(log, { actor: 'you', text: 'x' });
    expect(log.length).toBe(0);
    expect(next).toEqual([{ step: 1, actor: 'you', text: 'x' }]);
  });
});

describe('inputs are not changed', () => {
  it('leaves the starting network alone through a whole session', () => {
    const before = JSON.stringify(network);
    let state: SimState = act(start, { type: 'provision', request: req });
    state = act(state, { type: 'fail', linkId: 'L2' });
    state = act(state, { type: 'detect' });
    act(state, { type: 'approve' });
    expect(JSON.stringify(network)).toBe(before);
  });
});
