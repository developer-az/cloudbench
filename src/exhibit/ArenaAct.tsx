import { useMemo, useState } from 'react';
import {
  cloudContenders,
  compareCloud,
  compareOptical,
  latestCienaNews,
  opticalContenders,
  verdict,
} from '../lib/arena';
import type { CloudContender, OpticalContender } from '../lib/arena';
import { formatUsdNano } from '../lib/cloud-bench';
import { rateLabel } from '../lib/field-act';
import { ExhibitLink } from './nav';
import './arena-act.css';

type ArenaKind = 'cloud' | 'optical';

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

export function ArenaAct() {
  const cloud = useMemo(() => cloudContenders(), []);
  const optical = useMemo(() => opticalContenders(), []);
  const cienaNews = useMemo(() => latestCienaNews(3), []);

  const [kind, setKind] = useState<ArenaKind>('cloud');
  const [cloudA, setCloudA] = useState('aws-m7i-2xlarge');
  const [cloudB, setCloudB] = useState('gcp-c3d-highcpu-8');
  const [optA, setOptA] = useState<string>('ciena');
  const [optB, setOptB] = useState<string>('nokia');

  const maxMulti = cloud[0]?.multiCore ?? 1;
  const maxRate = optical[0]?.maxGbps ?? 1;

  const aCloud = byInstance(cloud, cloudA);
  const bCloud = byInstance(cloud, cloudB);
  const aOpt = byVendor(optical, optA);
  const bOpt = byVendor(optical, optB);

  const rows = kind === 'cloud' ? compareCloud(aCloud, bCloud) : compareOptical(aOpt, bOpt);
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
          <p className="arena-kicker">Benchmarks · head to head</p>
          <div className="arena-mast">
            <h2 id="arena-title" tabIndex={-1}>
              Pick two. See who wins.
            </h2>
            <p className="arena-deck">
              The same sourced tests for every contender — Geekbench scores and list prices for cloud
              instances, top rate and reach for optical platforms. Tap a row to set it as A, then B.
            </p>
          </div>
        </header>

        <div className="arena-toggle" role="group" aria-label="Arena contenders">
          <button
            type="button"
            aria-pressed={kind === 'cloud'}
            className={kind === 'cloud' ? 'is-on' : ''}
            onClick={() => setKind('cloud')}
          >
            Cloud instances
          </button>
          <button
            type="button"
            aria-pressed={kind === 'optical'}
            className={kind === 'optical' ? 'is-on' : ''}
            onClick={() => setKind('optical')}
          >
            Optical platforms
          </button>
        </div>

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
                <h3 id="arena-board-title">Optical leaderboard</h3>
                <p>Top published rate per wavelength</p>
              </div>
              <ol className="arena-board">
                {optical.map((c, index) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      className={`arena-row${c.id === optA ? ' is-a' : ''}${c.id === optB ? ' is-b' : ''}`}
                      aria-label={`${c.name}, top rate ${rateLabel(c.maxGbps)}. Set as contender.`}
                      onClick={() => pickOptical(c.id)}
                    >
                      <span className="arena-rank" aria-hidden="true">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="arena-who">
                        <span className="arena-name">
                          <i
                            className="arena-dot"
                            style={{ background: VENDOR_COLOR[c.id] ?? '#6e675c' }}
                            aria-hidden="true"
                          />
                          {c.name}
                          {index === 0 && <span className="arena-crown">Fastest</span>}
                        </span>
                        <span className="arena-sub">{c.platform}</span>
                      </span>
                      <span className="arena-score">
                        <span className="arena-score-n">{rateLabel(c.maxGbps)}</span>
                        <span className="arena-bar" aria-hidden="true">
                          <span style={{ width: `${Math.max(4, (c.maxGbps / maxRate) * 100)}%` }} />
                        </span>
                        <span className="arena-sub">
                          {c.maxReachKm !== null ? `${c.maxReachKm.toLocaleString('en-US')} km at top rate` : 'reach not published'}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="arena-note">
                Vendor-published rates and model reaches, each traced to its source in{' '}
                <ExhibitLink hash="#field">05 / Field</ExhibitLink>. A missing reach scores no win.
              </p>
            </article>
          )}

          <article className="arena-panel arena-vs" aria-labelledby="arena-vs-title">
            <div className="arena-panel-head">
              <h3 id="arena-vs-title">Head to head</h3>
              <p aria-live="polite">{verdict(nameA, nameB, rows)}</p>
            </div>

            <div className="arena-picks">
              {kind === 'cloud' ? (
                <>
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
                </>
              ) : (
                <>
                  <label className="arena-pick">
                    <span>Contender A</span>
                    <select value={aOpt.id} onChange={(e) => { setOptA(e.target.value); setPickStage('b'); }}>
                      {optical.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="arena-swap"
                    aria-label="Swap contenders"
                    onClick={() => {
                      setOptA(bOpt.id);
                      setOptB(aOpt.id);
                    }}
                  >
                    ⇄
                  </button>
                  <label className="arena-pick">
                    <span>Contender B</span>
                    <select value={bOpt.id} onChange={(e) => { setOptB(e.target.value); setPickStage('a'); }}>
                      {optical.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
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
              {kind === 'cloud'
                ? 'List prices are one-region US on-demand; network figures are published maximums. The full answer machine — use-case rankings and your own latency — is in '
                : 'Rates, reaches and records are each vendor’s own claim or the site model, never an independent measurement. The full chart and sources are in '}
              <ExhibitLink hash={kind === 'cloud' ? '#bench' : '#field'}>
                {kind === 'cloud' ? '03 / Bench' : '05 / Field'}
              </ExhibitLink>
              .
            </p>
          </article>
        </div>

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
