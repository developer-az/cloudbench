import { describe, expect, it } from 'vitest';
import { parseTrace, TRACE_LIMIT } from './traceroute';
import { resolveExhibitTarget } from '../exhibit/router';
import macPartial from './fixtures/trace-macos-partial.txt?raw';

// Format fixtures use documentation and private addresses, not live measurements.
describe('local trace import', () => {
  it('reads Windows columns, bounds, timeout rows and private addresses', () => {
    const result = parseTrace([
      'Tracing route to example.test [203.0.113.8]',
      'over a maximum of 30 hops:',
      '  1    <1 ms    1 ms    <1 ms  192.168.1.1',
      '  2     *        *        *     Request timed out.',
      '  3     8 ms     *        9 ms  edge.example.test [203.0.113.8]',
      'Trace complete.',
    ].join('\r\n'));
    expect(result.hops).toEqual([
      { ttl: 1, probes: ['<1 ms', '1 ms', '<1 ms'].map((time) => ({ time, address: '192.168.1.1' })) },
      { ttl: 2, probes: [{}, {}, {}] },
      { ttl: 3, probes: [{ time: '8 ms', address: '203.0.113.8' }, {}, { time: '9 ms', address: '203.0.113.8' }] },
    ]);
    expect(result.destinationReply).toBe(3);
  });

  it('keeps different macOS responders, exact RTTs and missing hop rows', () => {
    const result = parseTrace(`traceroute to example.test (203.0.113.8), 64 hops max, 52 byte packets
 1  gw.lan (10.0.0.1)  2.230 ms  1.901 ms  *
 3  *  198.51.100.2  10.010 ms  edge.test (198.51.100.3)  9.374 ms !H`);
    expect(result.hops.map((hop) => hop.ttl)).toEqual([1, 3]);
    expect(result.hops[1].probes).toEqual([
      {}, { address: '198.51.100.2', time: '10.010 ms' }, { address: '198.51.100.3', time: '9.374 ms', note: '!H' },
    ]);
  });

  it('joins wrapped macOS replies and keeps a partial final hop without inventing a destination or probe', () => {
    const trace = parseTrace(macPartial);
    expect(trace.hops.map(({ ttl }) => ttl)).toEqual([1, 2, 3, 5]);
    expect(trace.hops[1]?.probes.map(({ address }) => address)).toEqual(['198.51.100.10', '198.51.100.11', '198.51.100.12']);
    expect(trace.hops[2]?.probes).toEqual([{}, {}, {}]);
    expect(trace.hops[3]?.probes).toEqual([{ address: '203.0.113.17', time: '18.204 ms' }]);
    expect(trace.destinationReply).toBeUndefined();
  });

  it('reads scoped and public IPv6 without turning invalid IP text into evidence', () => {
    const result = parseTrace(`traceroute to example.test (2001:db8::8), 30 hops max, 80 byte packets
 1  fe80::1%en0  1.110 ms  *  1.142 ms
 2  broken
 3  999.1.1.1  9.103 ms  2001:db8::8  9.122 ms  *`);
    expect(result.unread).toEqual([3]);
    expect(result.hops[0].probes[0].address).toBe('fe80::1%en0');
    expect(result.hops[1].probes.map((probe) => probe.address)).toEqual([undefined, '2001:db8::8', undefined]);
  });

  it('rejects unreadable, oversize and concatenated traces', () => {
    expect(() => parseTrace('<img src=x onerror=alert(1)>\n 1 broken')).toThrow(/No readable/);
    expect(() => parseTrace('x'.repeat(TRACE_LIMIT + 1))).toThrow(/128 KiB/);
    expect(() => parseTrace('1  * * *\n1  * * *')).toThrow(/one ordered trace/);
  });

  it('reports a timed reply from the printed destination without assuming the last row reached it', () => {
    const header = 'traceroute6 to example.test (2001:0db8:0:0::8), 30 hops max';
    expect(parseTrace(`${header}\n 1 2001:db8::8 1.0 ms`).destinationReply).toBe(1);
    expect(parseTrace(`${header}\n 1 2001:db8::7 1.0 ms\n 2 * * *`).destinationReply).toBeUndefined();
    expect(parseTrace(`${header}\n 1 2001:db8::8 1.0 ms !H`).destinationReply).toBeUndefined();
    expect(parseTrace('1 203.0.113.8 1.0 ms').destinationReply).toBeUndefined();
  });

  it('deep-links within Atlas', () => {
    expect(resolveExhibitTarget('#trace-inspector')).toMatchObject({ act: 'exhibit-atlas', scrollId: 'trace-inspector' });
    expect(resolveExhibitTarget('#trace-practice')).toMatchObject({ act: 'exhibit-atlas', scrollId: 'trace-practice' });
    expect(resolveExhibitTarget('#trace-input')).toMatchObject({ act: 'exhibit-atlas', scrollId: 'trace-input' });
  });
});
