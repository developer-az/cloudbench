import { useMemo, useState } from 'react';
import {
  cloudContenders,
  compareCloud,
  compareOptical,
  opticalContenders,
  opticalRateComparisons,
  opticalReach,
  verdict,
} from '../lib/arena';
import type { CloudContender, OpticalBasis, OpticalContender } from '../lib/arena';
import { formatUsdNano } from '../lib/cloud-bench';
import { kmLabel, rateLabel, rateShort, sourceFor, sourcesFor } from '../lib/field-act';
import { ExhibitLink } from './nav';
import { ARENA_REACH_ID } from './router';
import './arena-act.css';

const PROVIDER_COLOR: Record<string, string> = {
  AWS: '#c2410c',
  Azure: '#1d4ed8',
  GCP: '#0f766e',
};


const byInstance = (list: CloudContender[], id: string) =>
  list.find((c) => c.instanceId === id) ?? list[0]!;
const byVendor = (list: OpticalContender[], id: string) =>
  list.find((c) => c.id === id) ?? list[0]!;

const opticalName = (contender: OpticalContender) =>
  contender.id === 'nokia' || contender.id === 'infinera'
    ? `${contender.name} ${contender.platform.split(' · ')[0]}`
    : contender.name;

const acquisitionSource = sourceFor('nokia-infinera');

function OpticalChart({ a, b, basis }: { a: OpticalContender; b: OpticalContender; basis: OpticalBasis }) {
  const points = opticalReach(basis);
  const x = (km: number) => 55 + 420 * km / maxKm;
  const y = (rate: number) => 169 - 134 * rate / maxRate;
  const maxKm = Math.ceil(Math.max(5000, ...points.map(({ km }) => km)) / 1000) * 1000;
  const maxRate = Math.max(1600, ...points.map(({ gbps }) => gbps));
  const aPoints = points.filter((p) => p.vendorId === a.id);
  const bPoints = points.filter((p) => p.vendorId === b.id);
  const comparisons = opticalRateComparisons(a, b, basis);
  const visible = comparisons.filter(({ av, bv }) => av.length || bv.length);
  const same = a.id === b.id;
  return (
    <figure className="arena-optical-chart">
      <div className="arena-plot signal-instrument">
        <div className="arena-plot-key">
          <span><i className="arena-key-a" aria-hidden="true" />{opticalName(a)}</span>
          <span><i className="arena-key-b" aria-hidden="true" />{opticalName(b)}</span>
        </div>
      <svg viewBox="0 0 510 224" role="img" aria-labelledby="arena-chart-title arena-chart-description">
        <title id="arena-chart-title">Rate per wavelength versus reach</title>
        <desc id="arena-chart-description">{opticalName(a)} uses circles; {opticalName(b)} uses diamonds. Exact reaches and the comparison are in the text beside the plot.</desc>
        <text x="55" y="15">Speed per color of light</text>
        {comparisons.map(({ rate }) => (
          <g key={rate}>
            <line x1="55" x2="475" y1={y(rate)} y2={y(rate)} />
            <text x="45" y={y(rate) + 4} textAnchor="end">{rateShort(rate)}</text>
          </g>
        ))}
        <path d="M55 24 V169 H475" />
        {[0, 1, 2, 3, 4, 5].map((step) => {
          const km = Math.round(step * maxKm / 5);
          return <text key={step} className={step === 1 || step === 3 ? 'arena-tick-extra' : undefined}
            x={step === 5 ? 496 : x(km)} y="190" textAnchor={step === 5 ? 'end' : 'middle'}>{km.toLocaleString('en-US')}</text>;
        })}
        <text x="265" y="210" textAnchor="middle">Reach (km)</text>
        {bPoints.map((p) => (
          <rect key={`${p.gbps}-${p.km}`} className="arena-mark-b" x={x(p.km) - 8} y={y(p.gbps) - 8}
            width="16" height="16" transform={`rotate(45 ${x(p.km)} ${y(p.gbps)})`} />
        ))}
        {aPoints.map((p) => <circle key={`${p.gbps}-${p.km}`} className="arena-mark-a" cx={x(p.km)} cy={y(p.gbps)} r="6" />)}
      </svg>
      </div>
      <figcaption>
        <div className="arena-reach-verdict" aria-live="polite">
          <h4>{basis === 'model' ? 'Modeled reach by rate' : 'Reported terrestrial trials'}</h4>
          {same && <p><strong>Same platform selected.</strong> Pick a different platform to compare reach.</p>}
          {basis === 'terrestrial' && <p><strong>No controlled winner.</strong> These trial outcomes were reported on different networks and equipment. Missing trials do not count against a platform.</p>}
          {visible.length === 0 && <p><strong>No comparable reach.</strong> Neither platform has a reach figure in this evidence.</p>}
          <ul>
            {visible.map(({ rate, av, bv, winner }) => (
              <li key={rate}>
                <strong>{rateLabel(rate)}</strong>
                <div>
                  {winner === 'tie' ? <p>Tie at {kmLabel(av[0]!.km)}.</p> : <>
                    {winner && <p>{opticalName(winner === 'a' ? a : b)} reaches {kmLabel(Math.abs(av[0]!.km - bv[0]!.km))} farther.</p>}
                    <small>{opticalName(a)}: {av.map(p => kmLabel(p.km, p.atLeast)).join(' / ') || (basis === 'model' ? 'Not modeled' : 'Not reported here')}</small>
                    <small>{opticalName(b)}: {bv.map(p => kmLabel(p.km, p.atLeast)).join(' / ') || (basis === 'model' ? 'Not modeled' : 'Not reported here')}</small>
                  </>}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <details className="arena-plot-sources">
          <summary>Reach sources</summary>
          {[{ contender: a, points: aPoints, side: 'A' }, { contender: b, points: bPoints, side: 'B' }].map((entry) => (
            <p key={entry.side}>
            <strong>{opticalName(entry.contender)}</strong>{' '}
            {entry.points.length
              ? sourcesFor([...new Set(entry.points.flatMap((p) => p.sourceIds))]).map((source) => (
                <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{basis === 'model' ? 'Model reference' : source.label}</a>
              ))
              : basis === 'model' ? 'No modeled reach' : 'No matching trial in these sources'}
            </p>
          ))}
        </details>
      </figcaption>
    </figure>
  );
}

export function ArenaAct({ kind }: { kind: 'optical' | 'cloud' }) {
  const cloud = useMemo(() => cloudContenders(), []);
  const optical = useMemo(() => opticalContenders(), []);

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
  const nameA = kind === 'cloud' ? `${aCloud.provider} ${aCloud.instance}` : opticalName(aOpt);
  const nameB = kind === 'cloud' ? `${bCloud.provider} ${bCloud.instance}` : opticalName(bOpt);

  // Two-tap VS setup: the next tap fills A, the tap after fills B, alternating.
  // (Setting A to the current B is allowed transiently; the verdict says to pick two.)
  const [pickStage, setPickStage] = useState<'a' | 'b'>('a');
  const pickCloud = (id: string) => {
    if (pickStage === 'a') {
      setCloudA(id);
      setPickStage('b');
    } else {
      setCloudB(id);
      setPickStage('a');
    }
  };

  return (
    <section id={kind === 'optical' ? 'arena' : 'arena-cloud'} className="arena" aria-labelledby="page-title">
      <div className="arena-inner page-inner">


        <div className={`arena-grid${kind === 'optical' ? ' arena-grid--optical' : ''}`}>
          {kind === 'cloud' ? (
            <article className="arena-panel" aria-labelledby="arena-cloud-title">
              <div className="arena-panel-head">
                <h3 id="arena-cloud-title">Fastest first</h3>
                <p>Geekbench 6 multi-core score · best sourced run for each server</p>
              </div>
              <ol className="arena-board">
                {cloud.map((c, index) => (
                  <li key={c.instanceId}>
                    <button
                      type="button"
                      className={`arena-row${c.instanceId === cloudA ? ' is-a' : ''}${c.instanceId === cloudB ? ' is-b' : ''}`}
                      aria-label={`${c.provider} ${c.instance}, ${c.multiCore} multi-core points. Add to the comparison.`}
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
                Only servers with a sourced Geekbench 6 run are ranked — the rest are priced in{' '}
                <ExhibitLink hash="#cloud-prices">All prices</ExhibitLink> but never given an invented score.
              </p>
            </article>
          ) : (
            <article className="arena-panel" id={ARENA_REACH_ID} aria-labelledby="arena-board-title">
              <div className="arena-panel-head">
                <h3 id="arena-board-title">How far does each go at the same speed?</h3>
              </div>
              <div className="arena-picks arena-picks--optical">
                <label className="arena-pick">
                  <span>First company</span>
                  <select value={aOpt.id} onChange={(e) => setOptA(e.target.value)}>
                     {optical.map((c) => <option key={c.id} value={c.id}>{opticalName(c)}</option>)}
                  </select>
                </label>
                <button type="button" className="arena-swap" aria-label="Swap sides"
                  onClick={() => { setOptA(bOpt.id); setOptB(aOpt.id); }}>⇄</button>
                <label className="arena-pick">
                  <span>Second company</span>
                  <select value={bOpt.id} onChange={(e) => setOptB(e.target.value)}>
                     {optical.map((c) => <option key={c.id} value={c.id}>{opticalName(c)}</option>)}
                  </select>
                </label>
              </div>
              <div className="arena-toggle choice-strip" role="group" aria-label="Type of evidence">
                <button type="button" aria-pressed={basis === 'model'} onClick={() => setBasis('model')}>Planning estimates</button>
                <button type="button" aria-pressed={basis === 'terrestrial'} onClick={() => setBasis('terrestrial')}>Reported trials</button>
              </div>
              <OpticalChart a={aOpt} b={bOpt} basis={basis} />
               <p className="arena-note">
                 {basis === 'model'
                  ? 'Modeled reach uses CloudBench’s pricing inputs, not field measurements. Only this view names which one reaches farther.'
                  : 'Terrestrial trial figures are participant-reported. Equipment, fiber and conditions vary, so these rows award no wins. The Ciena point uses a Nano pluggable; the Cisco points use CIM 8.'}
              </p>
               <details className="arena-optical-roster">
                 <summary>Platform specifications and reported claims</summary>
                 <div className="arena-vs arena-optical-facts signal-instrument">
                   <table className="arena-table">
                     <thead><tr><th scope="col">Specification</th><th scope="col">{nameA}</th><th scope="col">{nameB}</th></tr></thead>
                     <tbody>
                       {rows.filter(row => !row.label.startsWith('Reach at ')).map(row => (
                         <tr key={row.label}><th scope="row">{row.label}</th><td>{row.a}</td><td>{row.b}</td></tr>
                       ))}
                     </tbody>
                   </table>
                   <p className="arena-note">Top listed rates and reported records are context only. Sources are under <ExhibitLink hash="#field">All six</ExhibitLink>.</p>
                 </div>
               </details>
              <details className="arena-optical-roster arena-ownership">
                <summary>Why are Nokia and Infinera listed separately?</summary>
                <p className="arena-note">
                  <strong>Nokia owns Infinera.</strong> Nokia completed the acquisition on 28 February 2025.
                  PSE-6s (1830 PSS) and legacy Infinera ICE7 (GX G42) are separate platforms in this comparison.{' '}
                  <a href={acquisitionSource.url} target="_blank" rel="noreferrer">Nokia’s Form 6-K</a>
                </p>
              </details>
            </article>
          )}

          {kind === 'cloud' && <article className="arena-panel arena-vs signal-instrument" aria-labelledby="arena-vs-title">
            <div className="arena-panel-head">
              <h3 id="arena-vs-title">Side by side</h3>
              <p aria-live="polite">{verdict(nameA, nameB, rows)}</p>
            </div>

              <div className="arena-picks">
                  <label className="arena-pick">
                    <span>First server</span>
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
                    aria-label="Swap sides"
                    onClick={() => {
                      setCloudA(bCloud.instanceId);
                      setCloudB(aCloud.instanceId);
                    }}
                  >
                    ⇄
                  </button>
                  <label className="arena-pick">
                    <span>Second server</span>
                    <select value={bCloud.instanceId} onChange={(e) => { setCloudB(e.target.value); setPickStage('a'); }}>
                      {cloud.map((c) => (
                        <option key={c.instanceId} value={c.instanceId}>
                          {c.provider} {c.instance}
                        </option>
                      ))}
                    </select>
                  </label>
              </div>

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
              List prices are one-region US on-demand; network figures are published maximums. To rank clouds by what you are building, use <ExhibitLink hash="#bench">Pick a cloud for a job</ExhibitLink>.
            </p>
          </article>}
        </div>


      </div>
    </section>
  );
}
