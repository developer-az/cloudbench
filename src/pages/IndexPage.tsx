import { useMemo, useState } from 'react';
import type { IndexSnapshot, LatencySnapshot, Provider } from '../types';
import { filterIndex, perVcpu, summarise } from '../lib/index-stats';
import { formatHourly, formatMonthly } from '../lib/money';

const PROVIDERS: Array<'all' | Provider> = ['all', 'AWS', 'Azure', 'GCP'];
const VCPU_STEPS = [0, 2, 4, 8, 16];
const ROW_LIMIT = 50;

export function IndexPage({
  index,
  latency,
}: {
  index: IndexSnapshot;
  latency: LatencySnapshot;
}) {
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<'all' | Provider>('all');
  const [minVcpu, setMinVcpu] = useState(0);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of index.entries) {
      map.set(entry.provider, (map.get(entry.provider) ?? 0) + 1);
    }
    return map;
  }, [index.entries]);

  const filtered = useMemo(
    () => filterIndex(index.entries, { query, provider, minVcpu }),
    [index.entries, query, provider, minVcpu],
  );
  const summary = useMemo(() => summarise(filtered), [filtered]);

  const rows = useMemo(
    () => [...filtered].sort((a, b) => perVcpu(a) - perVcpu(b)).slice(0, ROW_LIMIT),
    [filtered],
  );

  // Only AWS is measured: DynamoDB publishes a per-region endpoint. Azure and GCP front their
  // public endpoints at the nearest edge, so a handshake there measures the edge, not the region.
  const regional = latency.endpoints;
  const measuredAt = new Date(latency.measuredAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <>
      <header className="masthead tool-masthead">
        <h1>Cloud server price index.</h1>
        <p className="lede">
          Search {index.entries.length.toLocaleString('en-US')} published prices for Linux servers.
          Compare the whole server’s price or the price per virtual CPU core (vCPU).
        </p>
        <details className="explain index-context">
          <summary>What this index covers</summary>
          <p>{index.coverage} Prices are for the server only, before storage and network charges.</p>
        </details>
      </header>

      <div className="index-toolbar">
        <label className="search">
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            placeholder="Search instance, provider or region"
            aria-label="Search the index"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>

        <div className="chips" role="group" aria-label="Provider">
          {PROVIDERS.map((p) => (
            <button
              key={p}
              type="button"
              className="chip"
              aria-pressed={provider === p}
              onClick={() => setProvider(p)}
            >
              {p === 'all' ? 'All' : p}
              <span>{p === 'all' ? index.entries.length : (counts.get(p) ?? 0)}</span>
            </button>
          ))}
        </div>

        <div className="chips" role="group" aria-label="Minimum vCPU">
          {VCPU_STEPS.map((step) => (
            <button
              key={step}
              type="button"
              className="chip"
              aria-pressed={minVcpu === step}
              onClick={() => setMinVcpu(step)}
            >
              {step === 0 ? 'Any size' : `${step}+ vCPU`}
            </button>
          ))}
        </div>
      </div>

      <div className="index-stats" aria-live="polite">
        <div>
          <span>Matching prices</span>
          <strong>{summary.count.toLocaleString('en-US')}</strong>
        </div>
        <div>
          <span>Median per core per hour</span>
          <strong>{summary.count ? formatHourly(summary.medianPerVcpuNanoUsd) : '—'}</strong>
        </div>
        <div>
          <span>Median for 730 hours</span>
          <strong>{summary.count ? formatMonthly(summary.medianMonthlyNanoUsd) : '—'}</strong>
        </div>
        <div>
          <span>Cheapest per vCPU</span>
          <strong>{summary.cheapest ? summary.cheapest.instance : '—'}</strong>
          {summary.cheapest && <span className="stat-sub">{formatHourly(perVcpu(summary.cheapest))}/vCPU-hr</span>}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="empty-wire">No instance matches those filters.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="wire-table index-table">
              <thead>
                <tr>
                  <th>Instance</th>
                  <th>Provider</th>
                  <th className="num">vCPU</th>
                  <th className="num">RAM</th>
                  <th className="num">Per hour</th>
                  <th className="num">$/vCPU-hr</th>
                  <th className="num">730 h</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={`${row.provider}-${row.region}-${row.instance}`}>
                    <td>
                      <span className="vendor-name mono instance-name">{row.instance}</span>
                      <span className="reach">{row.region}</span>
                    </td>
                    <td>{row.provider}</td>
                    <td className="num">{row.vcpu}</td>
                    <td className="num">{row.memoryGb} GB</td>
                    <td className="num mono">{formatHourly(row.hourlyNanoUsd)}</td>
                    <td className="num mono">{formatHourly(perVcpu(row))}</td>
                    <td className="num">{formatMonthly(row.hourlyNanoUsd * 730)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="table-note">
            Showing {rows.length.toLocaleString('en-US')} of {filtered.length.toLocaleString('en-US')}{' '}
            matched prices, cheapest per vCPU first.
          </p>
        </>
      )}

      <section className="measured" aria-labelledby="measured-title">
        <div className="measured-head">
          <div>
            <h2 id="measured-title">How long a connection took to start</h2>
            <p className="wire-lede">
              TLS handshake to a regional endpoint in each AWS region — DNS, TCP and TLS over 443,{' '}
              {latency.samplesPerEndpoint} samples each. Measured {measuredAt} from {latency.vantage}.
              This is not region round-trip time.
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table className="wire-table">
            <thead>
              <tr>
                <th>Provider</th>
                <th>Region</th>
                <th className="num">Median</th>
                <th className="num">p95</th>
                <th className="num">Range</th>
                <th className="num">Samples</th>
              </tr>
            </thead>
            <tbody>
              {regional
                .slice()
                .sort((a, b) => a.medianMs - b.medianMs)
                .map((endpoint) => (
                  <tr key={endpoint.host}>
                    <td>{endpoint.provider}</td>
                    <td className="mono">{endpoint.region}</td>
                    <td className="num mono">{endpoint.medianMs.toFixed(1)} ms</td>
                    <td className="num mono">{endpoint.p95Ms.toFixed(1)} ms</td>
                    <td className="num mono">
                      {endpoint.minMs.toFixed(1)}–{endpoint.maxMs.toFixed(1)} ms
                    </td>
                    <td className="num">{endpoint.samples}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          Only AWS is measured: DynamoDB publishes a per-region endpoint. Azure and GCP front their
          public endpoints at the nearest edge, so a handshake there measures the edge, not the
          region. Comparing those numbers with a regional endpoint would be dishonest. A fair
          multi-cloud test needs a probe VM in each region; that is the next step.
        </p>
      </section>
    </>
  );
}
