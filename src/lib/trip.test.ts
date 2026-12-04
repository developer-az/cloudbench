import { describe, expect, it } from 'vitest';
import data from '../data/learn-trip.json';
import type { LearnTripModule } from '../types';
import { exchangeAt, layerDepth, layerOf, removalOrder, wrappersAt, type Layer } from './trip';

const module = data as LearnTripModule;
const { steps, nesting } = module;
const names = (index: number, direction?: 'sending' | 'arriving') =>
  wrappersAt(steps, nesting, index, direction).map((w) => w.name);

describe('the eight steps', () => {
  it('exist in this order', () => {
    expect(steps.map((s) => s.id)).toEqual(['type', 'dns', 'tcp', 'tls', 'http', 'packets', 'link', 'light']);
  });

  it('names the layer of each step', () => {
    expect(layerOf(steps, 'dns')).toBe('application');
    expect(layerOf(steps, 'tls')).toBe('security');
    expect(layerOf(steps, 'light')).toBe('optical');
    expect(() => layerOf(steps, 'nope')).toThrow();
  });

  it('cites at least one source for every step', () => {
    for (const step of steps) expect(step.sourceIds?.length ?? 0, step.id).toBeGreaterThan(0);
  });

  it('orders layers from the app down to the glass', () => {
    const order: Layer[] = ['application', 'security', 'transport', 'internet', 'link', 'optical'];
    const depths = order.map(layerDepth);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(new Set(depths).size).toBe(order.length);
  });
});

describe('wrappers', () => {
  it('after the last step, from the outside in: OTN frame, frame, IP packet, TCP segment, TLS record, HTTP message', () => {
    expect(names(7)).toEqual(['OTN frame', 'Frame', 'IP packet', 'TCP segment', 'TLS record', 'HTTP message']);
  });

  it('only ever grow as the sending steps advance', () => {
    let previous: string[] = [];
    for (let i = 0; i < steps.length; i++) {
      const now = names(i, 'sending');
      expect(now.length).toBeGreaterThanOrEqual(previous.length);
      for (const name of previous) expect(now).toContain(name);
      previous = now;
    }
  });

  it('keeps TLS outside HTTP even though TLS arrives first', () => {
    expect(names(3)).toEqual(['TLS record']);
    expect(names(4)).toEqual(['TLS record', 'HTTP message']);
  });

  it('shows nothing wrapped before the handshakes', () => {
    expect([0, 1, 2].map((i) => names(i).length)).toEqual([0, 0, 0]);
  });

  it('comes off on arrival in exactly the reverse of the order it nests going out', () => {
    const innermostFirst = nesting.map((w) => w.name);
    expect(removalOrder(steps, nesting)).toEqual([...innermostFirst].reverse());
    expect(names(7, 'arriving')).toEqual(names(7, 'sending'));
  });

  it('assigns every wrapper to a step exactly once', () => {
    const added = steps.flatMap((s) => s.wrappers ?? []);
    expect(new Set(added).size).toBe(added.length);
    expect([...added].sort()).toEqual(nesting.map((w) => w.name).sort());
  });

  it('does not change the nesting list it is given', () => {
    const before = JSON.stringify(nesting);
    wrappersAt(steps, nesting, 7);
    expect(JSON.stringify(nesting)).toBe(before);
  });
});

describe('exchanges', () => {
  it('the TCP exchange is SYN, SYN-ACK, ACK', () => {
    const tcp = steps.find((s) => s.id === 'tcp')!;
    expect(exchangeAt(tcp, 3).map((m) => m.says)).toEqual(['SYN', 'SYN-ACK', 'ACK']);
    expect(exchangeAt(tcp, 3).map((m) => m.from)).toEqual(['you', 'them', 'you']);
  });

  it('reveals one message at a time and never more than exist', () => {
    const tcp = steps.find((s) => s.id === 'tcp')!;
    expect(exchangeAt(tcp, 1).length).toBe(1);
    expect(exchangeAt(tcp, 99).length).toBe(3);
    expect(exchangeAt(tcp, -1)).toEqual([]);
    expect(exchangeAt({}, 2)).toEqual([]);
  });
});
