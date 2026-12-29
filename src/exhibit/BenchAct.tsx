import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Provider } from '../types';
import {
  BASIS_LABELS,
  BENCH_DEFAULTS,
  EGRESS_INPUT_MAX,
  EGRESS_SLIDER_MAX,
  USE_CASE_LABELS,
  cityOptions,
  collectNotes,
  leaderboardRows,
  normalizeEgressGb,
  optionFigure,
  optionSources,
  optionTarget,
  providerRegions,
  reasonPoints,
  runRecommendation,
} from '../lib/bench-act';
import type { BenchState } from '../lib/bench-act';
import { USE_CASES } from '../lib/cloud-bench';
import { BenchLatency } from './BenchLatency';
import { ExhibitLink } from './nav';
import { actChapterLabel } from './router';
import './BenchAct.css';

const CITIES = cityOptions();
const REGION_GROUPS = providerRegions();
const CASE_PILLS = USE_CASES.map((item) => ({ id: item.id, label: USE_CASE_LABELS[item.id] }));

function ProviderBadge({ provider }: { provider: Provider }) {
  return (
    <span className={`bench-badge bench-badge--${provider.toLowerCase()}`}>
      <i aria-hidden="true" />
      {provider}
    </span>
  );
}

export function BenchAct() {
  const [state, setState] = useState<BenchState>(BENCH_DEFAULTS);
  const result = useMemo(() => runRecommendation(state), [state]);
  const notes = useMemo(() => collectNotes(result), [result]);
  const rows = useMemo(() => leaderboardRows(state.useCase, result.options), [state.useCase, result]);
  const leader = rows[0];
  const runnerUp = rows[1];
  const last = rows[rows.length - 1];
  const leaderView = leader ? optionFigure(state.useCase, leader.option) : null;
  const leaderTarget = leader ? optionTarget(leader.option) : null;
  const clouds = new Set(result.options.map((option) => option.provider)).size;

  const isPlacement = state.useCase === 'web-app' || state.useCase === 'game-server';
  const isReplica = state.useCase === 'postgres-replica';
  const isEgress = state.useCase === 'egress-video';

  return (
    <section id="exhibit-bench" className="bench" aria-labelledby="bench-title">
      <div className="bench-inner">
        <header className="bench-head">
          <p className="bench-chapter">{actChapterLabel('exhibit-bench')}</p>
          <div className="bench-mast">
            <h2 id="bench-title" tabIndex={-1}>
              Answers, not just numbers.
            </h2>
            <p className="bench-deck">
              Real benchmarks and your own latency, turned into answers for use cases.
            </p>
          </div>
        </header>

        <div className="bench-work">
          <div className="bench-cases choice-strip" role="group" aria-label="Use case">
            {CASE_PILLS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={state.useCase === item.id}
                onClick={() => setState((prior) => ({ ...prior, useCase: item.id }))}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="bench-controls">
            {isPlacement && (
              <div className="bench-control">
                <label className="bench-label" htmlFor="bench-city">
                  City
                </label>
                <select
                  id="bench-city"
                  className="bench-select"
                  value={state.cityId}
                  onChange={(event) =>
                    setState((prior) => ({ ...prior, cityId: event.target.value }))
                  }
                >
                  {CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {isReplica && (
              <div className="bench-control bench-control--wide">
                <label className="bench-label" htmlFor="bench-origin">
                  Source region
                </label>
                <select
                  id="bench-origin"
                  className="bench-select"
                  value={state.fromRegionId}
                  onChange={(event) =>
                    setState((prior) => ({ ...prior, fromRegionId: event.target.value }))
                  }
                >
                  {REGION_GROUPS.map((group) => (
                    <optgroup key={group.provider} label={group.provider}>
                      {group.regions.map((region) => (
                        <option key={region.id} value={region.id}>
                          {`${region.provider} ${region.region} — ${region.label}`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}

            {isEgress && (
              <div className="bench-control bench-control--wide">
                <label className="bench-label" htmlFor="bench-egress">
                  Monthly egress
                </label>
                <div className="bench-egress">
                  <input
                    id="bench-egress-range"
                    className="bench-range"
                    type="range"
                    min={0}
                    max={EGRESS_SLIDER_MAX}
                    step={1000}
                    value={Math.min(state.egressGb, EGRESS_SLIDER_MAX)}
                    style={
                      {
                        '--fill': `${(Math.min(state.egressGb, EGRESS_SLIDER_MAX) / EGRESS_SLIDER_MAX) * 100}%`,
                      } as CSSProperties
                    }
                    aria-label="Monthly egress slider"
                    onChange={(event) =>
                      setState((prior) => ({
                        ...prior,
                        egressGb: normalizeEgressGb(Number(event.target.value)),
                      }))
                    }
                  />
                  <div className="bench-egress-num">
                    <input
                      id="bench-egress"
                      type="number"
                      min={0}
                      max={EGRESS_INPUT_MAX}
                      step={1000}
                      value={state.egressGb}
                      onChange={(event) =>
                        setState((prior) => ({
                          ...prior,
                          egressGb: normalizeEgressGb(Number(event.target.value)),
                        }))
                      }
                    />
                    <span aria-hidden="true">GB</span>
                  </div>
                </div>
              </div>
            )}

            {!isPlacement && !isReplica && !isEgress && (
              <p className="bench-fixed">730 h/month · on-demand Linux list price</p>
            )}
          </div>
        </div>

        <div className="bench-results">
          <div className="bench-results-head">
            <p className="bench-kicker">{result.title}</p>
            {rows.length > 0 && (
              <p className="bench-count">
                {rows.length} ranked · {clouds} {clouds === 1 ? 'cloud' : 'clouds'}
              </p>
            )}
          </div>

          <p className="bench-summary" aria-live="polite">
            {result.summary}
          </p>

          {leader && leaderView && leaderTarget && (
            <div className="bench-record">
              <div className="bench-record-main">
                <p className="bench-record-kicker">Top pick</p>
                <p className="bench-record-name">
                  {leader.option.provider} <strong>{leaderTarget.name}</strong>
                  {leaderTarget.detail ? <> <span>{leaderTarget.detail}</span></> : null}
                </p>
                <p className="bench-record-fig">
                  {leaderView.primary}
                  <i>{leaderView.unit}</i>
                </p>
                {leaderView.secondary.length > 0 && (
                  <dl className="bench-record-side">
                    {leaderView.secondary.map((item) => (
                      <div key={item.label}>
                        <dt>{item.label}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
              <dl className="bench-record-gaps">
                <div>
                  <dt>Runner-up</dt>
                  <dd>{runnerUp ? runnerUp.delta : '—'}</dd>
                  <span>{runnerUp ? runnerUp.option.provider : ''}</span>
                </div>
                <div>
                  <dt>Last place</dt>
                  <dd>{last && rows.length > 1 ? last.delta : '—'}</dd>
                  <span>{last && rows.length > 1 ? last.option.provider : ''}</span>
                </div>
              </dl>
            </div>
          )}

          {result.options.length === 0 ? (
            <div className="bench-empty" role="status">
              <p>No ranked option for this input.</p>
              {notes.gaps.length > 0 && (
                <ul>
                  {notes.gaps.map((gap) => (
                    <li key={gap}>{gap}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <ol className="bench-list">
              {rows.map((row) => {
                const option = row.option;
                const view = optionFigure(state.useCase, option);
                const target = optionTarget(option);
                const points = reasonPoints(option.reason);
                const sources = optionSources(option);
                return (
                  <li
                    key={row.key}
                    className={`bench-row bench-row--${option.provider.toLowerCase()}${
                      row.isLeader ? ' is-leader' : ''
                    }`}
                  >
                    <span className="bench-rank" aria-hidden="true">
                      {String(option.rank).padStart(2, '0')}
                    </span>
                    <div className="bench-row-body">
                      <div className="bench-row-head">
                        <ProviderBadge provider={option.provider} />
                        <span className="bench-target">
                          <span className="bench-target-name">{target.name}</span>
                          {target.detail && (
                            <span className="bench-target-detail">{target.detail}</span>
                          )}
                        </span>
                        {row.isLeader && <span className="bench-winner">Top pick</span>}
                        {!row.isLeader && <span className="bench-delta">{row.delta}</span>}
                      </div>

                      <div className="bench-figures">
                        <p className="bench-primary">
                          {view.primary}
                          <i>{view.unit}</i>
                          {view.primaryBasis && (
                            <span className={`bench-tag bench-tag--${view.primaryBasis}`}>
                              {BASIS_LABELS[view.primaryBasis]}
                            </span>
                          )}
                        </p>
                        {view.secondary.length > 0 && (
                          <dl className="bench-secondary">
                            {view.secondary.map((item) => (
                              <div key={item.label}>
                                <dt>{item.label}</dt>
                                <dd>
                                  {item.value}
                                  {item.basis && (
                                    <span className={`bench-tag bench-tag--${item.basis}`}>
                                      {BASIS_LABELS[item.basis]}
                                    </span>
                                  )}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        )}
                      </div>

                      <div className="bench-bar" aria-hidden="true">
                        <span style={{ '--share': row.share } as CSSProperties} />
                      </div>

                      {(points.length > 0 || sources.length > 0) && (
                        <details className="bench-why">
                          <summary>
                            Why &amp; sources
                            <span>{points.length + sources.length}</span>
                          </summary>
                          <div className="bench-why-body">
                            {points.length > 0 && (
                              <ul className="bench-reasons">
                                {points.map((point, index) => (
                                  <li key={`${index}-${point.slice(0, 24)}`}>{point}</li>
                                ))}
                              </ul>
                            )}
                            {sources.length > 0 && (
                              <p className="bench-sources">
                                <span className="bench-sources-label">Sources</span>
                                {sources.map((source, index) => (
                                  <span key={source.id}>
                                    {index > 0 ? ' · ' : ''}
                                    {/^https:\/\//i.test(source.url) ? (
                                      <a href={source.url} target="_blank" rel="noreferrer">
                                        {source.label}
                                      </a>
                                    ) : (
                                      source.label
                                    )}
                                  </span>
                                ))}
                              </p>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {(notes.gaps.length > 0 || notes.caveats.length > 0) && (
            <details className="bench-notes">
              <summary>
                Data gaps &amp; caveats <span>{notes.gaps.length + notes.caveats.length}</span>
              </summary>
              <div className="bench-notes-body">
                {notes.gaps.length > 0 && (
                  <>
                    <p className="bench-notes-label">Data gaps</p>
                    <ul>
                      {notes.gaps.map((gap) => (
                        <li key={gap}>{gap}</li>
                      ))}
                    </ul>
                  </>
                )}
                {notes.caveats.length > 0 && (
                  <>
                    <p className="bench-notes-label">Caveats</p>
                    <ul>
                      {notes.caveats.map((caveat) => (
                        <li key={caveat}>{caveat}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </details>
          )}
        </div>

        <section className="bench-live" aria-labelledby="bench-live-title">
          <div className="bench-live-head">
            <h3 id="bench-live-title">Your latency right now.</h3>
            <p>Same regions, from your own connection.</p>
          </div>
          <BenchLatency />
        </section>
        <ExhibitLink className="reference-story-link" hash="#cost">Compare the cloud and fiber bills <span aria-hidden="true">→</span></ExhibitLink>
      </div>
    </section>
  );
}
