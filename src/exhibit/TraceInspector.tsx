import { useEffect, useRef, useState } from 'react';
import { parseTrace, TRACE_LIMIT } from '../lib/traceroute';
import { TraceGuide } from './TraceGuide';
import { ExhibitLink } from './nav';
import './trace-inspector.css';

const SAMPLE = `traceroute to example.test (203.0.113.8), 30 hops max, 60 byte packets
 1  192.168.1.1  1.138 ms  1.219 ms  1.171 ms
 2  *  *  *
 3  203.0.113.8  14.284 ms  *  14.321 ms`;

/** Your device, two routers and the destination: the probe travels as far as its limit, then a reply comes back. */
const Probe = ({ reach }: { reach: 1 | 2 | 3 }) => {
  const end = 14 + reach * 74;
  return <svg className="trace-probe" viewBox="0 0 250 62" aria-hidden="true">
    <path className="trace-probe-rail" d="M14 31H236" />
    <path className="trace-probe-out" d={`M20 26H${end - 10}`} />
    <path className={reach === 2 ? 'trace-probe-lost' : 'trace-probe-back'} d={`M${end - 10} 37H20`} />
    {[0, 1, 2, 3].map((n) => <circle key={n} className={n === reach ? 'is-reached' : n < reach ? 'is-passed' : undefined} cx={14 + n * 74} cy="31" r="8" />)}
    <text x={end} y="58" textAnchor={reach === 3 ? 'end' : 'middle'} dx={reach === 3 ? 10 : 0}>{reach === 2 ? '*' : reach === 1 ? 'time exceeded' : 'reply'}</text>
  </svg>;
};

export function TraceInspector() {
  const [text, setText] = useState('');
  const [trace, setTrace] = useState<ReturnType<typeof parseTrace> | null>(null);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState('');
  const [sample, setSample] = useState(false);
  const revision = useRef(0);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const hop = trace?.hops[selected];

  useEffect(() => {
    if (trace) {
      resultTitle.current?.focus({ preventScroll: true });
      resultTitle.current?.scrollIntoView({ block: 'start' });
    }
  }, [trace]);

  function inspect(input: string, isSample = false) {
    setTrace(null);
    setSelected(0);
    setSample(isSample);
    try {
      const result = parseTrace(input);
      setTrace(result);
      setStatus(`${result.hops.length} hop rows read.${result.unread.length ? ` Unread numbered lines: ${result.unread.join(', ')}.` : ''}`);
    } catch (error) {
      setStatus((error as Error).message);
    }
  }

  return (
    <section id="trace-inspector" className="atlas-trace" aria-labelledby="trace-title">
      <div className="atlas-trace-intro">
      <p className="atlas-detail-kind">Your measurement · IP hops</p>
      <h3 id="trace-title" tabIndex={-1}>Inspect your traceroute</h3>
      <p className="trace-lede">Follow the replies from your own connection in hop order. Start with a practice trace, then paste or import your own.</p>
      <p className="trace-private">This tool reads it in this tab only; it never runs probes, uploads the trace, looks up its addresses, or saves it.</p>
      <div className="atlas-trace-actions">
        <button type="button" className="trace-primary" onClick={() => {
          revision.current++;
          inspect(SAMPLE, true);
        }}>Try the sample trace</button>
        <span>Illustrative data, not a live measurement.</span>
      </div>
      <ExhibitLink className="trace-input-link trace-watch-link" hash="#trace-practice">Watch the Mac walkthrough <span aria-hidden="true">↓</span></ExhibitLink>{' '}
      <ExhibitLink className="trace-input-link" hash="#trace-input">Already have a trace? Paste or import it <span aria-hidden="true">↓</span></ExhibitLink>
      </div>
      <form onSubmit={(event) => { event.preventDefault(); revision.current++; inspect(text); }} autoComplete="off">
        <h4 id="trace-input" tabIndex={-1}>Paste or import a trace</h4>
        <label htmlFor="trace-text">Traceroute output</label>
        <textarea id="trace-text" value={text} rows={5} spellCheck={false}
          autoComplete="off" autoCorrect="off" autoCapitalize="off"
          onChange={(event) => {
            revision.current++;
            setText(event.target.value);
            setTrace(null);
            setStatus('');
          }} />
        <div className="atlas-trace-actions">
          <button className="trace-primary" type="submit">Inspect trace</button>
          <label className="atlas-trace-file">Import text file
            <input type="file" accept=".txt,.log,text/plain" onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              const request = ++revision.current;
              try {
                if (file.size > TRACE_LIMIT) throw new Error('Choose a trace smaller than 128 KiB.');
                const input = await file.text();
                if (request !== revision.current) return;
                setText(input);
                inspect(input);
              } catch (error) {
                if (request === revision.current) setStatus((error as Error).message);
              }
            }} />
          </label>
          <button className="atlas-switch" type="button" onClick={() => {
            revision.current++;
            setText('');
            setTrace(null);
            setStatus('Trace cleared.');
          }}>Clear</button>
        </div>
      </form>
      <p role="status">{status}</p>
      {trace && hop && <>
        <h4 className="atlas-trace-result-title" ref={resultTitle} tabIndex={-1}>
          {sample ? 'Sample trace · illustrative data' : 'Your imported trace'}
        </h4>
        {trace.heading && <p className="atlas-trace-header"><strong>Destination as printed:</strong> {trace.heading}</p>}
        <p>{trace.destinationReply
          ? `The destination IP appears in a timed reply at hop ${trace.destinationReply}. This does not test whether the website works.`
          : 'No timed reply could be confirmed from the printed destination. It may not have replied, the trace may be partial, or the destination IP may be missing from the output.'}</p>
        {sample && <details className="atlas-list">
          <summary>See the sample terminal output</summary>
          <pre className="trace-sample-output">{SAMPLE}</pre>
        </details>}
        <figure className="atlas-trace-schematic">
          <figcaption>
            <strong>Trace schematic</strong>
            <p>Read downward as the probe limit increases. The line shows hop order only. It does not connect routers or show distance. Select a hop to inspect its replies.</p>
          </figcaption>
          <div className="atlas-trace-result">
            <div className="trace-path">
              <p className="trace-endpoint"><strong>Source</strong> · Device that ran the trace</p>
              <ol aria-label="Hop order" className="trace-path-hops">
                {trace.hops.map((row, index) => {
                  const missing = row.ttl - (trace.hops[index - 1]?.ttl ?? 0) - 1;
                  const replies = row.probes.filter((probe) => probe.time).length;
                  const responders = new Set(row.probes.flatMap((probe) => probe.address ? [probe.address] : []));
                  return <li key={row.ttl}>
                    {missing > 0 && <p className="atlas-trace-gap">
                      {missing === 1 ? `Hop ${row.ttl - 1}` : `Hops ${row.ttl - missing}–${row.ttl - 1}`} · Missing from readable output
                    </p>}
                    <button type="button" className="trace-hop" data-unanswered={!replies || undefined}
                      aria-pressed={index === selected} aria-controls="trace-hop-detail" onClick={() => setSelected(index)}>
                      <span className="trace-hop-title">
                        <strong>Hop {row.ttl}</strong>
                        <span>{replies ? `${replies} timed · ${row.probes.length} probes shown` : 'No replies shown'}</span>
                        {responders.size > 1 && <span>{responders.size} responding addresses</span>}
                      </span>
                      <span className="trace-hop-probes">
                        {row.probes.map((probe, i) => <span key={i} className="trace-reply" data-unanswered={!probe.time || undefined}>
                          {probe.time ? <><code>{probe.address ?? 'Address not shown'}</code> · {probe.time} RTT</> : '* No reply'}
                        </span>)}
                      </span>
                    </button>
                    {row.ttl === trace.destinationReply && <p className="trace-endpoint"><strong>Destination</strong> · Timed reply at hop {row.ttl}</p>}
                  </li>;
                })}
              </ol>
            </div>
            <div id="trace-hop-detail" className="atlas-detail" aria-live="polite">
              <p className="atlas-detail-kind">Selected hop · probe replies</p>
              <h4>Hop {hop.ttl}</h4>
              <ol aria-label={`Hop ${hop.ttl} probes`}>
                {hop.probes.map((probe, index) => <li key={index}>
                  {probe.time ? <><code>{probe.address ?? 'Address not shown'}</code> · {probe.time} RTT{probe.note && ` · ${probe.note}`}</> : '* — No reply shown'}
                </li>)}
              </ol>
              <p>Location and network owner: unknown. Optical segment: no evidence in this trace.</p>
            </div>
          </div>
        </figure>
      </>}
      <TraceGuide onPracticePaste={(output) => {
        revision.current++;
        inspect(output, true);
      }} />
      <figure className="trace-explainer">
        <figcaption><strong>How traceroute finds the hops</strong> Illustration, not a map</figcaption>
        <ol>
          <li><Probe reach={1} /><strong>Limit 1 → first router</strong><span>The first router uses up the hop limit. It can send back a “time exceeded” reply.</span></li>
          <li><Probe reach={2} /><strong>Limit 2 → second router</strong><span>If no reply comes back in time, the tool prints <code>*</code>. Later hops can still answer.</span></li>
          <li><Probe reach={3} /><strong>Limit 3 and up → farther</strong><span>New probes go out with higher limits until the destination answers, the maximum is reached, or you stop it.</span></li>
        </ol>
        <p className="trace-rtt"><strong>RTT is a round trip:</strong> your device sends a probe and times how long it takes to get a reply back. It does not time the segment between two hops. A timeout is different from a missing row in the pasted output.</p>
      </figure>
      <div className="trace-limits">
        <div data-shows><h4>What this shows</h4><p>Probes sent toward the destination that received replies, with round-trip times. Replies may return by a different path; load balancing can send probes through different routers. A gap does not prove a broken link, and differences between rows do not measure individual links.</p></div>
        <div><h4>What it can’t map</h4><p>IP geography, when independently sourced, is still an estimate. A responding IP (even a public one) does not establish equipment ownership, a cloud region, or a fiber span. Matching an optical path requires authorized operator inventory, circuit records, or telemetry that ties it to the service and time. Browser timing measures web requests, not the routers along the way.</p></div>
      </div>
    </section>
  );
}
