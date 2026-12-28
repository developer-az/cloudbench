import { useMemo, useState } from 'react';
import {
  cloudContenders,
  compareCloud,
  compareOptical,
  latestCienaNews,
  opticalContenders,
  opticalReach,
  verdict,
} from '../lib/arena';
import type { CloudContender, OpticalBasis, OpticalContender } from '../lib/arena';
import { formatUsdNano } from '../lib/cloud-bench';
import { rateLabel, rateShort, sourcesFor } from '../lib/field-act';
import { ExhibitLink } from './nav';
import type { ArenaMode } from './router';
import './arena-act.css';

const PROVIDER_COLOR: Record<string, string> = {
  AWS: '#c2410c',
  Azure: '#1d4ed8',
  GCP: '#0f766e',
};

const VENDOR_COLOR: Record<string, string> = {
  ciena: '#0b3558',
  nokia: '#b8782c',
  infinera: '#6e4a22',
  cisco: '#2f6f73',
  huawei: '#a3402e',
  zte: '#5f7a3a',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const readDate = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  return year && month && day ? `${day} ${MONTHS[month - 1]} ${year}` : iso;
};

const byInstance = (list: CloudContender[], id: string) =>
  list.find((c) => c.instanceId === id) ?? list[0]!;
const byVendor = (list: OpticalContender[], id: string) =>
  list.find((c) => c.id === id) ?? list[0]!;

function OpticalChart({ a, b, basis }: { a: OpticalContender; b: OpticalContender; basis: OpticalBasis }) {
  const points = opticalReach(basis);
  const x = (km: number) => 51 + 324 * km / maxKm;
  const y = (rate: number) => 180 - 150 * rate / maxRate;
  const maxKm = Math.ceil(Math.max(5000, ...points.map(({ km }) => km)) / 1000) * 1000;
  const maxRate = Math.max(1600, ...points.map(({ gbps }) => gbps));
  const aPoints = points.filter((p) => p.vendorId === a.id);
  const bPoints = points.filter((p) => p.vendorId === b.id);
  return (
    <figure className="arena-optical-chart">
      <svg viewBox="0 0 398 222" role="img" aria-labelledby="arena-chart-title arena-chart-description">
        <title id="arena-chart-title">Rate per wavelength versus reach</title>
        <desc id="arena-chart-description">A is {a.name}, shown with circles; B is {b.name}, shown with diamonds. Exact values and missing figures appear in the comparison table.</desc>
        <text x="51" y="15">Rate per wavelength</text>
        {[400, 800, 1200, 1600].map((rate) => (
          <g key={rate}>
            <line x1="51" x2="375" y1={y(rate)} y2={y(rate)} />
            <text x="43" y={y(rate) + 4} textAnchor="end">{rateShort(rate)}</text>
          </g>
        ))}
        <path d="M51 24 V180 H375" />
        {[0, 1, 2, 3, 4, 5].map((step) => {
          const km = Math.round(step * maxKm / 5);
          return <text key={step} x={x(km)} y="199" textAnchor="middle">{km.toLocaleString('en-US')}</text>;
        })}
        <text x="213" y="219" textAnchor="middle">Reach (km)</text>
        {bPoints.map((p) => (
          <rect key={`${p.gbps}-${p.km}`} className="arena-mark-b" x={x(p.km) - 6} y={y(p.gbps) - 6}
            width="12" height="12" transform={`rotate(45 ${x(p.km)} ${y(p.gbps)})`} />
        ))}
        {aPoints.map((p) => <circle key={`${p.gbps}-${p.km}`} className="arena-mark-a" cx={x(p.km)} cy={y(p.gbps)} r="5.5" />)}
      </svg>
      <figcaption>
        {[{ contender: a, points: aPoints, side: 'A' }, { contender: b, points: bPoints, side: 'B' }].map((entry) => (
          <p key={entry.side}>
            <strong>{entry.side === 'A' ? '●' : '◆'} {entry.side} · {entry.contender.name}</strong>{' '}
            {entry.points.length
              ? sourcesFor([...new Set(entry.points.flatMap((p) => p.sourceIds))]).map((source) => (
                <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{basis === 'model' ? 'Model reference' : source.label}</a>
              ))
              : basis === 'model' ? 'No modeled reach' : 'No matching trial in these sources'}
          </p>
        ))}
      </figcaption>
    </figure>
  );
}

export function ArenaAct({ kind }: { kind: ArenaMode }) {
  const cloud = useMemo(() => cloudContenders(), []);
  const optical = useMemo(() => opticalContenders(), []);
  const cienaNews = useMemo(() => latestCienaNews(3), []);

  const [basis, setBasis] = useState<OpticalBasis>('model');
  const [cloudA, setCloudA] = useState('aws-m7i-2xlarge');
  const [cloudB, setCloudB] = useState('gcp-c3d-highcpu-8');
  const [optA, setOptA] = useState<string>('ciena');
  const [optB, setOptB] = useState<string>('nokia');

  const maxMulti = cloud[0]?.multiCore ?? 1;

  const aCloud = byInstance(cloud, cloudA);
  const bCloud = byInstance(cloud, cloudB);
  const aOpt = byVendor(optical, optA);
  const bOpt = byVendor(optical, optB);

  const rows = kind === 'cloud' ? compareCloud(aCloud, bCloud) : compareOptical(aOpt, bOpt, basis);
  const nameA = kind === 'cloud' ? `${aCloud.provider} ${aCloud.instance}` : aOpt.name;
  const nameB = kind === 'cloud' ? `${bCloud.provider} ${bCloud.instance}` : bOpt.name;

  // Two-tap VS setup: the next tap fills A, the tap after fills B, alternating.
  // (Setting A to the current B is allowed transiently; the verdict says to pick two.)
  const [pickStage, setPickStage] = useState<'a' | 'b'>('a');
  const pick = (id: string, setA: (v: string) => void, setB: (v: string) => void) => {
    if (pickStage === 'a') {
      setA(id);
      setPickStage('b');
    } else {
      setB(id);
      setPickStage('a');
    }
  };
  const pickCloud = (id: string) => pick(id, setCloudA, setCloudB);
  const pickOptical = (id: string) => pick(id, setOptA, setOptB);

  return (
    <section id="arena" className="arena" aria-labelledby="arena-title">
      <div className="arena-inner">
        <header className="arena-head">
          <p className="arena-kicker">03 / Test the tradeoff · Arena</p>
          <div className="arena-mast">
            <h2 id="arena-title" tabIndex={-1}>
              Compare two platforms at the same rate.
            </h2>
            <p className="arena-deck">
              Choose optical contenders and compare reach at matching line rates. Switch between planning estimates and reported terrestrial trials to see how the evidence differs.
            </p>
          </div>
        </header>

        <nav className="arena-toggle" aria-label="Arena contenders">
          <ExhibitLink hash="#arena-optical" aria-current={kind === 'optical' || undefined}>
            Optical platforms
          </ExhibitLink>
          <ExhibitLink hash="#arena-cloud" aria-current={kind === 'cloud' || undefined}>
            Cloud instances
          </ExhibitLink>
        </nav>

        <div className="arena-grid">
          {kind === 'cloud' ? (
            <article className="arena-panel" aria-labelledby="arena-board-title">
              <div className="arena-panel-head">
                <h3 id="arena-board-title">Cloud leaderboard</h3>
                <p>Geekbench 6 multi-core · best sourced run per instance</p>
              </div>
              <ol className="arena-board">
                {cloud.map((c, index) => (
                  <li key={c.instanceId}>
                    <button
                      type="button"
                      className={`arena-row${c.instanceId === cloudA ? ' is-a' : ''}${c.instanceId === cloudB ? ' is-b' : ''}`}
                      aria-label={`${c.provider} ${c.instance}, ${c.multiCore} multi-core points. Set as contender.`}
                      onClick={() => pickCloud(c.instanceId)}
                    >
                      <span className="arena-rank" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="arena-who">
                        <span className="arena-name">
                          <i
                            className="arena-dot"
                            style={{ background: PROVIDER_COLOR[c.provider] ?? '#6e675c' }}
                            aria-hidden="true"
                          />
                          {c.provider} {c.instance}
                          {index === 0 && <span className="arena-crown">Fastest</span>}
                        </span>
                        <span className="arena-sub">
                          {c.vcpu} vCPU · {c.memoryGb} GB · {formatUsdNano(c.hourlyNanoUsd)}/hr
                        </span>
                      </span>
                      <span className="arena-score">
                        <span className="arena-score-n">{c.multiCore.toLocaleString('en-US')}</span>
                        <span className="arena-bar" aria-hidden="true">
                          <span style={{ width: `${Math.max(4, (c.multiCore / maxMulti) * 100)}%` }} />
                        </span>
                        <span className="arena-sub">{c.pointsPerDollar.toLocaleString('en-US')} pts/$</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="arena-note">
                Only instances with a sourced Geekbench 6 run are ranked — the rest are priced in{' '}
                <ExhibitLink hash="#cost">02 / Cost</ExhibitLink> but never given an invented score.
              </p>
            </article>
          ) : (
            <article className="arena-panel" aria-labelledby="arena-board-title">
              <div className="arena-panel-head">
                <h3 id="arena-board-title">How far at a given rate?</h3>
                <p>Each mark is one rate and reach pair. A missing point is not zero reach.</p>
              </div>
              <div className="arena-picks arena-picks--optical">
                <label className="arena-pick">
                  <span>Contender A</span>
                  <select value={aOpt.id} onChange={(e) => { setOptA(e.target.value); setPickStage('b'); }}>
                    {optical.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <button type="button" className="arena-swap" aria-label="Swap contenders"
                  onClick={() => { setOptA(bOpt.id); setOptB(aOpt.id); }}>⇄</button>
                <label className="arena-pick">
                  <span>Contender B</span>
                  <select value={bOpt.id} onChange={(e) => { setOptB(e.target.value); setPickStage('a'); }}>
                    {optical.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
              </div>
              <div className="arena-toggle" role="group" aria-label="Optical evidence basis">
                <button type="button" aria-pressed={basis === 'model'} onClick={() => setBasis('model')}>Planning model</button>
                <button type="button" aria-pressed={basis === 'terrestrial'} onClick={() => setBasis('terrestrial')}>Reported trials</button>
              </div>
              <OpticalChart a={aOpt} b={bOpt} basis={basis} />
              <p className="arena-note">
                {basis === 'model'
                  ? 'Modeled reach uses CloudBench’s pricing inputs, not field measurements. Only this lens marks a farther reach at a matching rate.'
                  : 'Terrestrial trial figures are participant-reported. Equipment, fiber and conditions vary, so these rows award no wins. The Ciena point uses a Nano pluggable; the Cisco points use CIM 8.'}
              </p>
              <ExhibitLink className="exhibit-beat-link" hash="#optical-restoration">
                <span>04 / Learn</span> Take the operator seat <span aria-hidden="true">→</span>
              </ExhibitLink>
              <details className="arena-optical-roster">
                <summary>Choose from six optical contenders</summary>
                <ul className="arena-board">
                  {optical.map((c) => (
                    <li key={c.id}>
                      <button className={`arena-row${c.id === optA ? ' is-a' : ''}${c.id === optB ? ' is-b' : ''}`}
                        type="button" onClick={() => pickOptical(c.id)}>
                        <i className="arena-dot" style={{ background: VENDOR_COLOR[c.id] }} aria-hidden="true" />
                        <span>{c.name} <small>{c.platform}</small></span>
                        <strong>{rateLabel(c.maxGbps)} listed</strong>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            </article>
          )}

          <article className="arena-panel arena-vs" aria-labelledby="arena-vs-title">
            <div className="arena-panel-head">
              <h3 id="arena-vs-title">Head to head</h3>
              <p aria-live="polite">{kind === 'cloud' ? verdict(nameA, nameB, rows)
                : `${nameA} and ${nameB} · ${basis === 'model' ? 'modeled reach' : 'reported terrestrial trials'}`}</p>
            </div>

            {kind === 'cloud' && (
              <div className="arena-picks">
                  <label className="arena-pick">
                    <span>Contender A</span>
                    <select value={aCloud.instanceId} onChange={(e) => { setCloudA(e.target.value); setPickStage('b'); }}>
                      {cloud.map((c) => (
                        <option key={c.instanceId} value={c.instanceId}>
                          {c.provider} {c.instance}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="arena-swap"
                    aria-label="Swap contenders"
                    onClick={() => {
                      setCloudA(bCloud.instanceId);
                      setCloudB(aCloud.instanceId);
                    }}
                  >
                    ⇄
                  </button>
                  <label className="arena-pick">
                    <span>Contender B</span>
                    <select value={bCloud.instanceId} onChange={(e) => { setCloudB(e.target.value); setPickStage('a'); }}>
                      {cloud.map((c) => (
                        <option key={c.instanceId} value={c.instanceId}>
                          {c.provider} {c.instance}
                        </option>
                      ))}
                    </select>
                  </label>
              </div>
            )}

            <div className="arena-table-wrap" role="region" aria-label="Head-to-head specification compared" tabIndex={0}>
              <table className="arena-table">
                <thead>
                  <tr>
                    <th scope="col">{nameA}</th>
                    <th scope="col"><span className="visually-hidden">Specification</span></th>
                    <th scope="col">{nameB}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <td className={row.winner === 'a' ? 'is-win' : undefined}>
                        {row.a}
                        {row.winner === 'a' && <span className="arena-win" aria-label="(wins this row)"> ●</span>}
                      </td>
                      <th scope="row">{row.label}</th>
                      <td className={row.winner === 'b' ? 'is-win' : undefined}>
                        {row.winner === 'b' && <span className="arena-win" aria-label="(wins this row)">● </span>}
                        {row.b}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="arena-note">
              {kind === 'cloud'
                ? 'List prices are one-region US on-demand; network figures are published maximums. The full answer machine — use-case rankings and your own latency — is in '
                 : 'Top listed rates and reported records are context only. Platform sources and a broader evidence inventory are in '}
              <ExhibitLink hash={kind === 'cloud' ? '#bench' : '#field'}>
                {kind === 'cloud' ? '03 / Bench' : '05 / Field'}
              </ExhibitLink>
              .
            </p>
          </article>
        </div>

        {kind === 'optical' && (
          <nav className="exhibit-next" aria-label="Continue from Arena">
            <ExhibitLink hash="#atlas-trial-internet2-2104">Find a reported trial in Atlas</ExhibitLink>
            <ExhibitLink hash="#field">See all optical sources in Field</ExhibitLink>
          </nav>
        )}

        <section className="arena-watch" aria-labelledby="arena-watch-title">
          <div className="arena-watch-head">
            <h3 id="arena-watch-title">Ciena watch</h3>
            <p>
              Latest dated Ciena items in the{' '}
              <ExhibitLink hash="#story">08 / Story</ExhibitLink> radar.
            </p>
          </div>
          <ol className="arena-watch-list">
            {cienaNews.map((item) => (
              <li key={item.id} className="arena-watch-item">
                <p className="arena-watch-date">{readDate(item.date)}</p>
                <p className="arena-watch-title">{item.title}</p>
                <p className="arena-watch-summary">{item.summary}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </section>
  );
}
