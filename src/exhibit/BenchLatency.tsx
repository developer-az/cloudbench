import { useEffect, useRef, useState } from 'react';
import type { Provider } from '../types';
import {
  DEFAULT_SAMPLES,
  LATENCY_ENDPOINTS,
  probeLatency,
} from '../lib/latency-probe';
import type {
  LatencyEndpoint,
  LatencyReport,
  ProbeFailure,
} from '../lib/latency-probe';
import './BenchLatency.css';

export interface BenchLatencyProps {
  endpoints?: readonly LatencyEndpoint[];
  samples?: number;
  concurrency?: number;
  timeoutMs?: number;
}

type Phase = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

const FAILURE_LABEL: Record<ProbeFailure, string> = {
  timeout: 'Timed out',
  network: 'Unreachable',
  offline: 'Offline',
  cancelled: 'Cancelled',
};

function formatMs(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return value >= 100 ? Math.round(value).toString() : value.toFixed(1);
}

function ProviderBadge({ provider }: { provider: Provider }) {
  return (
    <span className={`bl-badge bl-badge--${provider.toLowerCase()}`}>
      <i aria-hidden="true" />
      {provider}
    </span>
  );
}

/**
 * A single-button live latency test. Requests go straight from this browser to
 * regional provider endpoints; nothing is uploaded or stored.
 */
export function BenchLatency({
  endpoints = LATENCY_ENDPOINTS,
  samples,
  concurrency,
  timeoutMs,
}: BenchLatencyProps = {}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState({ completed: 0, total: endpoints.length });
  const [report, setReport] = useState<LatencyReport | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runTokenRef = useRef(0);

  useEffect(
    () => () => {
      runTokenRef.current += 1;
      abortRef.current?.abort();
    },
    [],
  );

  const total = endpoints.length;
  const running = phase === 'running';

  const run = () => {
    if (running) {
      abortRef.current?.abort();
      return;
    }
    runTokenRef.current += 1;
    const token = runTokenRef.current;
    const controller = new AbortController();
    abortRef.current = controller;
    setPhase('running');
    setProgress({ completed: 0, total });

    void probeLatency({
      endpoints,
      samples,
      concurrency,
      timeoutMs,
      signal: controller.signal,
      onProgress: ({ completed, total: doneTotal }) => {
        if (controller.signal.aborted || runTokenRef.current !== token) return;
        setProgress({ completed, total: doneTotal });
      },
    })
      .then((next) => {
        if (runTokenRef.current !== token) return;
        if (abortRef.current === controller) abortRef.current = null;
        if (next.cancelled) {
          setPhase('cancelled');
          return;
        }
        setReport(next);
        setProgress(
          next.offline
            ? { completed: 0, total: endpoints.length }
            : { completed: next.results.length, total: next.results.length },
        );
        setPhase('done');
      })
      .catch(() => {
        if (runTokenRef.current !== token) return;
        if (abortRef.current === controller) abortRef.current = null;
        setPhase('error');
      });
  };

  let statusText: string;
  let statusWarn = false;
  if (running) {
    statusText = `Testing ${total} regions · ${progress.completed} of ${total} done`;
  } else if (phase === 'cancelled') {
    statusText = report ? 'Test cancelled. Showing the previous run.' : 'Test cancelled.';
  } else if (phase === 'error') {
    statusText = 'The test could not run. Try again.';
    statusWarn = true;
  } else if (phase === 'done' && report) {
    if (report.offline) {
      statusText = 'You appear to be offline. Reconnect, then try again.';
      statusWarn = true;
    } else if (report.okCount === 0) {
      statusText = 'No region answered. Your network may block these hosts.';
      statusWarn = true;
    } else if (report.failedCount > 0) {
      statusText = `${report.okCount} of ${report.results.length} regions answered.`;
    } else {
      statusText = `All ${report.okCount} regions answered.`;
    }
  } else {
    statusText = `${total} regions · AWS, Azure and Google Cloud`;
  }

  const meterMax = Math.max(total, 1);
  const meterValue = phase === 'idle' || phase === 'error' ? 0 : Math.min(progress.completed, meterMax);
  const meterPercent = phase === 'idle' || phase === 'error' ? 0 : (meterValue / meterMax) * 100;
  const shownReport = report && !report.offline && report.results.length > 0 ? report : null;
  const sampleCount = samples ?? DEFAULT_SAMPLES;
  const buttonLabel = running ? 'Cancel test' : report ? 'Test again' : 'Test from this browser';

  return (
    <section className="bench-latency" aria-labelledby="bench-latency-title">
      <div className="bl-panel">
        <header className="bl-head">
          <div className="bl-heading">
            <p className="bl-eyebrow">Live from this browser</p>
            <h3 id="bench-latency-title" className="bl-title">
              Your latency to each cloud.
            </h3>
          </div>
          <button
            type="button"
            className={`bl-run${running ? ' is-running' : ''}`}
            onClick={run}
            aria-describedby="bench-latency-caveat"
          >
            <span className="bl-run-dot" aria-hidden="true" />
            <span>{buttonLabel}</span>
          </button>
        </header>

        <div
          className="bl-meter"
          role="progressbar"
          aria-label="Latency test progress"
          aria-valuemin={0}
          aria-valuemax={meterMax}
          aria-valuenow={meterValue}
          aria-valuetext={`${meterValue} of ${total} regions tested`}
        >
          <span style={{ width: `${meterPercent}%` }} />
        </div>

        <p className={`bl-status${statusWarn ? ' is-warn' : ''}`} role="status" aria-live="polite">
          {statusText}
        </p>

        {shownReport ? (
          <div className="bl-table-wrap">
            <table className="bl-table">
              <caption className="bl-sr">
                Latency by cloud region, ranked by median round-trip time in milliseconds. One
                untimed warm-up request per region, then {sampleCount} timed requests. Jitter is
                the mean change between successive requests.
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="bl-col-rank">
                    #
                  </th>
                  <th scope="col">Region</th>
                  <th scope="col" className="bl-col-num">
                    Median <span className="bl-unit">ms</span>
                  </th>
                  <th scope="col" className="bl-col-num" title="Mean change between successive requests">
                    Jitter <span className="bl-unit">ms</span>
                  </th>
                  <th
                    scope="col"
                    className="bl-col-num bl-p95"
                    title="95th percentile of timed requests"
                  >
                    p95 <span className="bl-unit">ms</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shownReport.results.map((result, index) => {
                  const ok = result.status === 'ok' && result.stats !== null;
                  const stats = result.stats;
                  const nearest = ok && result.id === shownReport.nearestId;
                  return (
                    <tr
                      key={result.id}
                      className={`bl-row${nearest ? ' is-nearest' : ''}${ok ? '' : ' is-failed'}`}
                    >
                      <td className="bl-rank">{String(index + 1).padStart(2, '0')}</td>
                      <th scope="row" className="bl-endpoint">
                        <span className="bl-endpoint-inner">
                          <ProviderBadge provider={result.provider} />
                          <span className="bl-region">{result.region}</span>
                          {nearest && <span className="bl-nearest">Nearest</span>}
                        </span>
                      </th>
                      {ok && stats ? (
                        <>
                          <td className="bl-num bl-median">{formatMs(stats.medianMs)}</td>
                          <td className="bl-num bl-jitter">{formatMs(stats.jitterMs)}</td>
                          <td className="bl-num bl-p95">{formatMs(stats.p95Ms)}</td>
                        </>
                      ) : (
                        <>
                          <td className="bl-num bl-fail">
                            {FAILURE_LABEL[result.error ?? 'network']}
                          </td>
                          <td className="bl-num bl-empty" aria-label="Not available">
                            —
                          </td>
                          <td className="bl-num bl-p95 bl-empty" aria-label="Not available">
                            —
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        <p id="bench-latency-caveat" className="bl-caveat">
          Round-trip time from this browser right now; results never leave this device; one
          warm-up request per region is excluded.
        </p>
      </div>
    </section>
  );
}
