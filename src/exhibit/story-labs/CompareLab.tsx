import { useState } from 'react';
import compareRaw from '../../data/learn-compare.json';
import opticalRaw from '../../data/optical.json';
import vendorsRaw from '../../data/vendors.json';
import { ReachChart, SpeedBars, VENDOR_COLORS } from '../../charts/CompareCharts';
import { carryTable, winnersAt } from '../../lib/compare';
import { formatRate } from '../../lib/joins';
import type { LearnCompareModule, OpticalVendor, VendorSnapshot } from '../../types';
import { LabHead, LabStatus, Seg, SourceLine } from './shared';
import { ProviderMark } from '../ProviderMark';

const data = compareRaw as unknown as LearnCompareModule;
const priced = opticalRaw as OpticalVendor[];
const snapshot = vendorsRaw as VendorSnapshot;
const profiles = snapshot.vendors;

type Question = 'speed' | 'distance' | 'box' | 'software';

const QUESTIONS: { value: Question; label: string; step: number }[] = [
  { value: 'speed', label: '1 · Speed', step: 0 },
  { value: 'distance', label: '2 · Distance', step: 1 },
  { value: 'box', label: '3 · The box', step: 2 },
  { value: 'software', label: '4 · Software', step: 3 },
];

const nameOf = (id: string) => profiles.find((profile) => profile.id === id)?.name ?? id;
const andList = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? 'nobody') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

function Swatch({ id }: { id: string }) {
  return <span className="lab-swatch" style={{ background: VENDOR_COLORS[id] }} aria-hidden="true" />;
}

/** The same four questions put to every vendor. Every figure is the vendor's own, or the cost model's, as labelled. */
export function CompareLab() {
  const [question, setQuestion] = useState<Question>('speed');
  const [km, setKm] = useState(500);
  const meta = QUESTIONS.find((item) => item.value === question)!;
  const step = data.steps[meta.step]!;

  const top = Math.max(...profiles.map((profile) => profile.maxGbps));
  const fastest = profiles.filter((profile) => profile.maxGbps === top).map((profile) => profile.name);
  const carry = carryTable(priced, km);
  const winningIds = winnersAt(priced, km);
  const winners = winningIds.map(nameOf);

  const status =
    question === 'speed'
      ? `${andList(fastest)} list the fastest single beam: ${formatRate(top)}.`
      : question === 'distance'
        ? winners.length
          ? `At ${km.toLocaleString('en-US')} km the fastest single beam in the model is ${andList(winners)}'s.`
          : `At ${km.toLocaleString('en-US')} km no priced platform reaches without regeneration.`
        : question === 'box'
          ? `${profiles.length} platforms, each on its maker's own page.`
          : `${Object.values(data.software).flat().length} control products across ${profiles.length} companies.`;

  return (
    <div className="lab lab--compare">
      <LabHead
        name="Four questions"
        madeUp={question === 'distance' ? 'Only the route length is invented: you set it. Rates and reach are each platform’s published or modelled figures.' : undefined}
      />
      <Seg label="Question" value={question} options={QUESTIONS} onChange={setQuestion} />

      <div className="lab-brief">
        <h4 className="lab-title">{step.title}</h4>
        <p className="lab-copy">{step.plain}</p>
        <SourceLine ids={step.sourceIds ?? []} sources={data.sources} />
      </div>

      {question === 'speed' ? (
        <div className="lab-stage">
          <dl className="lab-stats">
            <div className="lab-stat">
              <dt>fastest single beam</dt>
              <dd>{formatRate(top)}</dd>
            </div>
            <div className="lab-stat">
              <dt>companies at the top</dt>
              <dd>
                {fastest.length}
                <span className="lab-stat-of"> of {profiles.length}</span>
              </dd>
            </div>
            <div className="lab-stat">
              <dt>slowest top rate</dt>
              <dd>{formatRate(Math.min(...profiles.map((p) => p.maxGbps)))}</dd>
            </div>
          </dl>
          <figure className="lab-figure">
            <div className="lab-scroll">
              <SpeedBars profiles={profiles} />
            </div>
            <figcaption className="lab-figcap">
              Longer bar: more data in one beam. Each company’s own figure, read {snapshot.retrievedAt}.
            </figcaption>
          </figure>
        </div>
      ) : null}

      {question === 'distance' ? (
        <div className="lab-stage">
          <div className="lab-distance">
            <div className="lab-distance-chart">
              <div className="lab-scroll">
                <ReachChart vendors={priced} km={km} />
              </div>
              <ul className="chart-legend" aria-label="Chart key">
                {priced.map((vendor) => (
                  <li key={vendor.id}>
                    <span className="chart-swatch" style={{ background: VENDOR_COLORS[vendor.id] }} aria-hidden="true" />
                    <span>
                      <ProviderMark name={vendor.id} vendor />{' '}
                      <strong>{vendor.name}</strong> {vendor.platform}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <aside className="lab-distance-rail">
              <label className="lab-range">
                <span className="lab-label">
                  Route length <b>{km.toLocaleString('en-US')} km</b>
                </span>
                <input
                  type="range"
                  min={50}
                  max={4500}
                  step={50}
                  value={km}
                  onChange={(event) => setKm(Number(event.target.value))}
                />
              </label>
              <div className="lab-distance-verdict">
                <p className="lab-label">Fastest beam that reaches</p>
                <p className="lab-distance-rate">
                  {carry[0]?.gbps ? formatRate(carry[0].gbps) : 'none'}
                </p>
                <p className="lab-distance-who">
                  {winners.length ? `${andList(winners)}'s platform` : 'No priced platform reaches without a regenerator.'}
                </p>
              </div>
            </aside>
          </div>
          <table className="lab-table lab-table--carry">
            <caption>One beam over {km.toLocaleString('en-US')} km, no regenerator</caption>
            <thead>
              <tr>
                <th scope="col">Company</th>
                <th scope="col">Platform</th>
                <th scope="col">Fastest it carries</th>
              </tr>
            </thead>
            <tbody>
              {carry.map((row) => (
                <tr key={row.vendorId} className={winningIds.includes(row.vendorId) ? 'is-picked' : undefined}>
                  <td>{row.name}</td>
                  <td>{row.platform}</td>
                  <td className="lab-num">{row.gbps ? formatRate(row.gbps) : <span className="lab-fit is-bad">too far</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="lab-note">Only Ciena, Nokia and Infinera have a rate-and-reach table in the cost model.</p>
        </div>
      ) : null}

      {question === 'box' ? (
        <div className="lab-stage">
          <dl className="lab-stats">
            <div className="lab-stat">
              <dt>companies compared</dt>
              <dd>{profiles.length}</dd>
            </div>
            <div className="lab-stat">
              <dt>control products</dt>
              <dd>{Object.values(data.software).flat().length}</dd>
            </div>
          </dl>
          <ul className="lab-vendor-grid">
            {profiles.map((profile) => (
              <li key={profile.id} className="lab-vendor-card">
                <p className="lab-vendor-name">
                  <Swatch id={profile.id} /> <ProviderMark name={profile.id} vendor />
                  {profile.name}
                </p>
                <p className="lab-vendor-platform">{profile.platform}</p>
                <p className="lab-vendor-line">{profile.portfolio}</p>
                <a className="lab-ext" href={profile.source} target="_blank" rel="noreferrer">
                  {profile.name}'s page
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {question === 'software' ? (
        <div className="lab-stage">
          <dl className="lab-stats">
            <div className="lab-stat">
              <dt>control products</dt>
              <dd>{Object.values(data.software).flat().length}</dd>
            </div>
            <div className="lab-stat">
              <dt>across companies</dt>
              <dd>{profiles.length}</dd>
            </div>
          </dl>
          <ul className="lab-vendor-grid">
            {profiles.map((profile) => (
              <li key={profile.id} className="lab-vendor-card">
                <p className="lab-vendor-name">
                  <Swatch id={profile.id} /> <ProviderMark name={profile.id} vendor />
                  {profile.name}
                </p>
                {(data.software[profile.id] ?? []).map((product) => {
                  const source = data.sources.find((item) => item.id === product.sourceId);
                  return (
                    <p className="lab-vendor-line" key={product.name}>
                      <b>{product.name}.</b> {product.role}{' '}
                      {source ? (
                        <a className="lab-ext" href={source.url} target="_blank" rel="noreferrer">
                          source
                        </a>
                      ) : null}
                    </p>
                  );
                })}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <LabStatus>{status}</LabStatus>
    </div>
  );
}
