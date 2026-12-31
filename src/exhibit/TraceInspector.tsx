import { useRef, useState } from 'react';
import { parseTrace, TRACE_LIMIT } from '../lib/traceroute';
import './trace-inspector.css';

export function TraceInspector() {
  const [text, setText] = useState('');
  const [trace, setTrace] = useState<ReturnType<typeof parseTrace> | null>(null);
  const [selected, setSelected] = useState(0);
  const [status, setStatus] = useState('');
  const revision = useRef(0);
  const hop = trace?.hops[selected];

  function inspect(input: string) {
    setTrace(null);
    setSelected(0);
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
      <p className="atlas-detail-kind">Your measurement · IP hops</p>
      <h3 id="trace-title" tabIndex={-1}>Inspect your traceroute</h3>
      <p>Follow the replies from your own connection in hop order. Paste one plain-text trace or import its text file. This tool reads it in this tab only; it never runs probes, uploads the trace, looks up its addresses, or saves it.</p>
      <details className="atlas-list">
        <summary>Get a trace from your computer</summary>
        <p>For a single trace to CloudBench, replace <code>HOST</code> with the hostname of this CloudBench page (no <code>https://</code> or path). Use another destination only if authorized. Paste the output, including the destination header if available.</p>
        <ul>
          <li>Windows Command Prompt: <code>tracert -d HOST</code></li>
          <li>macOS or Linux terminal: <code>traceroute -n HOST</code> (for IPv6, <code>traceroute6 -n HOST</code> on macOS or <code>traceroute -6 -n HOST</code> on Linux)</li>
        </ul>
      </details>
      <form onSubmit={(event) => { event.preventDefault(); revision.current++; inspect(text); }} autoComplete="off">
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
          <button className="atlas-switch" type="submit">Inspect trace</button>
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
        {trace.heading && <p className="atlas-trace-header"><strong>Destination as printed:</strong> {trace.heading}</p>}
        <div className="atlas-trace-result">
          <ol aria-label="Hop order">
            {trace.hops.map((row, index) => {
              const missing = row.ttl - (trace.hops[index - 1]?.ttl ?? 0) - 1;
              const replies = row.probes.filter((probe) => probe.time).length;
              return <li key={row.ttl}>
                {missing > 0 && <p className="atlas-trace-gap">{missing} preceding hop {missing === 1 ? 'row' : 'rows'} missing from readable output</p>}
                <button type="button" className="atlas-row" aria-pressed={index === selected} onClick={() => setSelected(index)}>
                  <span className="atlas-row-mark" aria-hidden="true" />
                  <span className="atlas-row-label">Hop {row.ttl}</span>
                  <span className="atlas-row-hint">{replies ? `${replies}/${row.probes.length} timed` : 'No replies shown'}</span>
                </button>
              </li>;
            })}
          </ol>
          <div className="atlas-detail" aria-live="polite">
            <p className="atlas-detail-kind">Probe replies · round trip</p>
            <h4>Hop {hop.ttl}</h4>
            <ol aria-label={`Hop ${hop.ttl} probes`}>
              {hop.probes.map((probe, index) => <li key={index}>
                {probe.time ? <> <code>{probe.address ?? 'Address not shown'}</code> · {probe.time}{probe.note && ` · ${probe.note}`}</> : '* — No reply shown'}
              </li>)}
            </ol>
            <p>Location and network owner: unknown. Optical segment: no evidence in this trace.</p>
          </div>
        </div>
      </>}
      <p><strong>What this shows:</strong> probes sent toward the destination that received replies, with round-trip times. Replies may return by a different path; load balancing can send probes through different routers. A gap does not prove a broken link, and differences between rows do not measure individual links.</p>
      <p><strong>What it can’t map:</strong> IP geography, when independently sourced, is still an estimate. A responding IP (even a public one) does not establish equipment ownership, a cloud region, or a fiber span. Matching an optical path requires authorized operator inventory, circuit records, or telemetry that ties it to the service and time. Browser timing measures web requests, not the routers along the way.</p>
    </section>
  );
}
