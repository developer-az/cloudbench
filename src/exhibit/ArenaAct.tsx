import { useMemo, useState } from 'react';
import {
  cloudContenders,
  compareCloud,
  compareOptical,
  latestCienaNews,
  opticalContenders,
  opticalContendersFor,
  opticalRateComparisons,
  opticalReach,
  verdict,
} from '../lib/arena';
import type { CloudContender, OpticalBasis, OpticalContender } from '../lib/arena';
import { formatUsdNano } from '../lib/cloud-bench';
import { kmLabel, rateLabel, rateShort, sourceFor, sourcesFor } from '../lib/field-act';
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { CloudMarkSources, ProviderMark } from './ProviderMark';
import { ARENA_REACH_ID } from './router';
import type { ArenaMode } from './router';
import './arena-act.css';

const PROVIDER_COLOR: Record<string, string> = {
  AWS: '#c2410c',
  Azure: '#1d4ed8',
  GCP: '#0f766e',
};

const VENDOR_COLOR: Record<string, string> = {
  ciena: '#1f3a68',
  nokia: '#4a63c9',
  infinera: '#7c6cc4',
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

const opticalName = (contender: OpticalContender) =>
  contender.id === 'nokia' || contender.id === 'infinera'
    ? `${contender.name} ${contender.platform.split(' · ')[0]}`
    : contender.name;

const acquisitionSource = sourceFor('nokia-infinera');

/** Width over height of each maker's logo file. */
const LOGO_RATIO: Record<string, number> = { ciena: 3.15, nokia: 4.25, infinera: 4.78, cisco: 1.89, huawei: 6.17, zte: 2.79 };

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
          <span><i className="arena-key-a" aria-hidden="true" /><ProviderMark name={a.id} vendor />{opticalName(a)}</span>
          <span><i className="arena-key-b" aria-hidden="true" /><ProviderMark name={b.id} vendor />{opticalName(b)}</span>
        </div>
      <svg viewBox="0 0 510 224" role="img" aria-labelledby="arena-chart-title arena-chart-description">
        <title id="arena-chart-title">Rate per wavelength versus reach</title>
        <desc id="arena-chart-description">{opticalName(a)} uses circles; {opticalName(b)} uses diamonds. Each mark carries its maker’s logo. Exact reaches and the comparison are in the text beside the plot.</desc>
        <text x="55" y="15">Rate per wavelength</text>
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
        {/* Each reach as light down its own fiber, A above and B below, with the maker's logo riding at the end of it. */}
        {[{ side: 'a', vendor: a.id, points: aPoints, dy: -9 }, { side: 'b', vendor: b.id, points: bPoints, dy: 9 }].map(({ side, vendor, points: reaches, dy }) => {
          const wide = Math.min(38, 11 * (LOGO_RATIO[vendor] ?? 3));
          return reaches.map((p) => {
            const [px, py] = [x(p.km), y(p.gbps) + dy];
            const left = px + wide + 20 > 508 ? px - wide - 18 : px + 8;
            return <g key={`${side}-${p.gbps}-${p.km}`}>
              <line className={`arena-beam-${side}`} x1="55" x2={px} y1={py} y2={py} />
              {side === 'a' ? <circle className="arena-mark-a" cx={px} cy={py} r="4.5" />
                : <rect className="arena-mark-b" x={px - 4.5} y={py - 4.5} width="9" height="9" transform={`rotate(45 ${px} ${py})`} />}
              <rect className="arena-logo" x={left} y={py - 7.5} width={wide + 8} height="15" rx="4" />
              <image href={`${import.meta.env.BASE_URL}logos/${vendor}.svg`} x={left + 4} y={py - 5.5} width={wide} height="11" />
            </g>;
          });
        })}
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
                    <small><ProviderMark name={a.id} vendor />{opticalName(a)}: {av.map(p => kmLabel(p.km, p.atLeast)).join(' / ') || (basis === 'model' ? 'Not modeled' : 'Not reported here')}</small>
                    <small><ProviderMark name={b.id} vendor />{opticalName(b)}: {bv.map(p => kmLabel(p.km, p.atLeast)).join(' / ') || (basis === 'model' ? 'Not modeled' : 'Not reported here')}</small>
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

export function ArenaAct({ kind }: { kind: ArenaMode }) {
  const cloud = useMemo(() => cloudContenders(), []);
  const optical = useMemo(() => opticalContenders(), []);
  const cienaNews = useMemo(() => latestCienaNews(3), []);

  const [basis, setBasis] = useState<OpticalBasis>('model');
  const [cloudA, setCloudA] = useState('aws-m7i-2xlarge');
  const [cloudB, setCloudB] = useState('gcp-c3d-highcpu-8');
  const [opticalPairs, setOpticalPairs] = useState<Record<OpticalBasis, { a: string; b: string }>>({
    model: { a: 'ciena', b: 'nokia' },
    terrestrial: { a: 'ciena', b: 'cisco' },
  });
  const eligible = opticalContendersFor(basis);
  const eligibilityNote = basis === 'model' ? 'No planning model' : 'No terrestrial trial in these sources';
  const pair = opticalPairs[basis];
  const setPair = (next: typeof pair) => setOpticalPairs((current) => ({ ...current, [basis]: next }));

  const maxMulti = cloud[0]?.multiCore ?? 1;

  const aCloud = byInstance(cloud, cloudA);
  const bCloud = byInstance(cloud, cloudB);
  const aOpt = byVendor(eligible, pair.a);
  const bOpt = byVendor(eligible, pair.b);

  const rows = kind === 'cloud' ? compareCloud(aCloud, bCloud) : compareOptical(aOpt, bOpt, basis);
  const nameA = kind === 'cloud' ? `${aCloud.provider} ${aCloud.instance}` : opticalName(aOpt);
  const nameB = kind === 'cloud' ? `${bCloud.provider} ${bCloud.instance}` : opticalName(bOpt);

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
  const pickOptical = (id: string) => {
    if (!eligible.some((c) => c.id === id)) return;
    setPair({ ...pair, [pickStage]: id });
    setPickStage(pickStage === 'a' ? 'b' : 'a');
  };

  return (
    <section id="arena" className="arena" aria-labelledby="arena-title">
      <div className="arena-inner">
        <header className="arena-head">
          <SectionLabel id="arena" className="arena-kicker" note={kind === 'optical' ? 'Optical platforms' : 'Cloud instances'} />
          <div className="arena-mast">
            <h2 id="arena-title" tabIndex={-1}>
              {kind === 'optical' ? 'Compare reach at the same rate.' : 'Compare two cloud instances.'}
            </h2>
            <p className="arena-deck">
              {kind === 'optical'
                ? 'Choose two platforms, then switch between planning estimates and reported terrestrial (on land) trials. Rate is speed; reach is how far a signal goes before equipment must rebuild it.'
                : 'Use the Geekbench leaderboard to pick two instances and compare their sourced performance and pricing.'}
            </p>
          </div>
        </header>

        <nav className="arena-toggle choice-strip" aria-label="Arena contenders">
          <ExhibitLink hash="#arena-optical" aria-current={kind === 'optical' || undefined}>
            Optical platforms
          </ExhibitLink>
          <ExhibitLink hash="#arena-cloud" aria-current={kind === 'cloud' || undefined}>
            Cloud instances
          </ExhibitLink>
        </nav>

        <div className={`arena-grid${kind === 'optical' ? ' arena-grid--optical' : ''}`}>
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
                            style={{ background: PROVIDER_COLOR[c.provider] ?? '#535d70' }}
                            aria-hidden="true"
                          />
                          <ProviderMark name={c.provider} />{c.provider} {c.instance}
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
                <ExhibitLink hash="#cost">Cloud and fiber cost</ExhibitLink> but never given an invented score.
              </p>
              <CloudMarkSources />
            </article>
          ) : (
            <article className="arena-panel" id={ARENA_REACH_ID} aria-labelledby="arena-board-title">
              <div className="arena-panel-head">
                <h3 id="arena-board-title">How far at a given rate?</h3>
              </div>
              <div className="arena-toggle choice-strip" role="group" aria-label="Optical evidence basis">
                <button type="button" aria-pressed={basis === 'model'} onClick={() => setBasis('model')}>Planning model</button>
                <button type="button" aria-pressed={basis === 'terrestrial'} onClick={() => setBasis('terrestrial')}>Reported trials</button>
              </div>
              <div className="arena-picks arena-picks--optical">
                <label className="arena-pick">
                  <span>Contender A</span>
                  <select value={aOpt.id} aria-describedby="arena-eligibility" onChange={(e) => { setPair({ ...pair, a: e.target.value }); setPickStage('b'); }}>
                     {eligible.map((c) => <option key={c.id} value={c.id}>{opticalName(c)}</option>)}
                  </select>
                </label>
                <button type="button" className="arena-swap" aria-label="Swap contenders"
                  onClick={() => setPair({ a: bOpt.id, b: aOpt.id })}>⇄</button>
                <label className="arena-pick">
                  <span>Contender B</span>
                  <select value={bOpt.id} aria-describedby="arena-eligibility" onChange={(e) => { setPair({ ...pair, b: e.target.value }); setPickStage('a'); }}>
                     {eligible.map((c) => <option key={c.id} value={c.id}>{opticalName(c)}</option>)}
                  </select>
                </label>
              </div>
              <p id="arena-eligibility" className="arena-note">
                {basis === 'model'
                  ? 'Only Ciena, Nokia and Infinera have planning tables. Cisco is available under Reported trials.'
                  : 'Only Ciena and Cisco have terrestrial trial reach figures in these sources.'}{' '}
                All six platforms have sourced profiles in <ExhibitLink hash="#field">Equipment makers</ExhibitLink>.
              </p>
              <OpticalChart a={aOpt} b={bOpt} basis={basis} />
               <ExhibitLink className="exhibit-beat-link" hash="#cost">
                 Next: what the link costs <span aria-hidden="true">→</span>
               </ExhibitLink>{' '}
               <ExhibitLink className="arena-drill-link" hash="#optical-restoration">Run the drill again <span aria-hidden="true">↑</span></ExhibitLink>
               <p className="arena-note">
                 {basis === 'model'
                  ? 'Modeled reach uses CloudBench’s pricing inputs, not field measurements. Only this lens marks a farther reach at a matching rate.'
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
                   <p className="arena-note">Top listed rates and reported records are context only. Find platform sources in <ExhibitLink hash="#field">Field</ExhibitLink>.</p>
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
              <details className="arena-optical-roster">
                <summary>Six optical platforms · availability by evidence</summary>
                <ul className="arena-board">
                  {optical.map((c) => {
                    const available = eligible.some((item) => item.id === c.id);
                    return (
                      <li key={c.id}>
                        <button className={`arena-row${c.id === aOpt.id ? ' is-a' : ''}${c.id === bOpt.id ? ' is-b' : ''}`}
                          type="button" disabled={!available} onClick={() => pickOptical(c.id)}>
                          <i className="arena-dot" style={{ background: VENDOR_COLOR[c.id] }} aria-hidden="true" />
                          <span><ProviderMark name={c.id} vendor /> {opticalName(c)} <small>{c.platform}</small>{!available && <small> · {eligibilityNote}</small>}</span>
                          <strong>{rateLabel(c.maxGbps)} listed</strong>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            </article>
          )}

          {kind === 'cloud' && <article className="arena-panel arena-vs signal-instrument" aria-labelledby="arena-vs-title">
            <div className="arena-panel-head">
              <h3 id="arena-vs-title">Head to head</h3>
              <p aria-live="polite">{verdict(nameA, nameB, rows)}</p>
            </div>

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

            <div className="arena-table-wrap" role="region" aria-label="Head-to-head specification compared" tabIndex={0}>
              <table className="arena-table">
                <thead>
                  <tr>
                    <th scope="col"><ProviderMark name={aCloud.provider} /> {nameA}</th>
                    <th scope="col"><span className="visually-hidden">Specification</span></th>
                    <th scope="col"><ProviderMark name={bCloud.provider} /> {nameB}</th>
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
              List prices are one-region US on-demand; network figures are published maximums. Find use-case rankings and your own latency in <ExhibitLink hash="#bench">Bench</ExhibitLink>.
            </p>
          </article>}
        </div>

        {kind === 'optical' && (
          <nav className="exhibit-next" aria-label="Continue from Arena">
            <ExhibitLink hash="#atlas-trial-internet2-2104">Find a reported trial in Atlas</ExhibitLink>
            <ExhibitLink hash="#field">See all optical sources in Equipment makers</ExhibitLink>
          </nav>
        )}

        <section className="arena-watch" aria-labelledby="arena-watch-title">
          <div className="arena-watch-head">
            <h3 id="arena-watch-title">Ciena watch</h3>
            <p>
              Latest dated Ciena items in the{' '}
              <ExhibitLink hash="#news">Ciena news</ExhibitLink>.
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
