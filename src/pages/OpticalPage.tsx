import { useMemo, useState } from 'react';
import { formatCents } from '../lib/money';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type {
  CienaSnapshot,
  OpticalVendor,
  OpticalVendorProfile,
  WireOffer,
} from '../types';
import { CienaDeepDive } from './CienaDeepDive';

const CAPACITIES = [400, 800, 1600, 3200, 6400];
const PRICED = new Set(['ciena', 'nokia', 'infinera']);

function rateLabel(gbps: number): string {
  return gbps >= 1000 ? `${(gbps / 1000).toFixed(1).replace(/\.0$/, '')}T` : `${gbps}G`;
}

export function OpticalPage({
  ciena,
  vendors,
  profiles,
  onOpenCloud,
}: {
  ciena: CienaSnapshot;
  vendors: OpticalVendor[];
  profiles: OpticalVendorProfile[];
  onOpenCloud: () => void;
}) {
  const [distance, setDistance] = useState(500);
  const [capacity, setCapacity] = useState(3200);
  const [protectedLine, setProtectedLine] = useState(false);
  const [selectedId, setSelectedId] = useState('ciena');

  const offers = useMemo(
    () =>
      compareWire(vendors, {
        distanceKm: Math.max(1, distance),
        capacityGbps: Math.max(1, capacity),
        protected: protectedLine,
        years: 3,
        transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
        fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
      }),
    [vendors, distance, capacity, protectedLine],
  );

  const selected = offers.find((offer) => offer.vendor.id === selectedId) ?? offers[0]!;
  const maxCost = Math.max(...offers.map((offer) => offer.monthlyCents), 1);
  const usedChannels = Math.min(selected.wavelengths, 96);

  return (
    <>
      <section className="optical-hero" id="route" aria-labelledby="hero-title">
        <div className="optical-hero-copy">
          <p className="eyebrow">The optical layer</p>
          <h1 id="hero-title">Who carries the light.</h1>
          <p className="optical-hero-lede">
            Six vendors. One route. Move it and watch the price change.
          </p>

          <div className="hero-controls">
            <label className="hero-control">
              <span>
                Distance <strong>{distance.toLocaleString('en-US')} km</strong>
              </span>
              <input
                type="range"
                min={100}
                max={6000}
                step={50}
                value={Math.min(6000, Math.max(100, distance))}
                aria-label="Route distance in kilometres"
                onChange={(event) => setDistance(Number(event.target.value))}
              />
            </label>

            <div className="hero-control">
              <span>Capacity</span>
              <div className="hero-seg" role="group" aria-label="Route capacity">
                {CAPACITIES.map((gbps) => (
                  <button
                    key={gbps}
                    type="button"
                    aria-pressed={gbps === capacity}
                    onClick={() => setCapacity(gbps)}
                  >
                    {rateLabel(gbps)}
                  </button>
                ))}
              </div>
            </div>

            <label className="hero-toggle">
              <input
                type="checkbox"
                checked={protectedLine}
                onChange={(event) => setProtectedLine(event.target.checked)}
              />
              <span>1+1 protection</span>
            </label>
          </div>
        </div>

        <div className="optical-hero-visual">
          <div className="route-badge">
            <span>{selected.vendor.name}</span>
            <strong>{formatCents(selected.monthlyCents)}</strong>
            <small>/mo</small>
          </div>
          <RouteDiagram offer={selected} distance={distance} capacity={capacity} />
        </div>
      </section>

      <div className="price-strip" aria-label="Price by platform">
        {offers.map((offer) => {
          const active = offer.vendor.id === selected.vendor.id;
          return (
            <button
              key={offer.vendor.id}
              type="button"
              className={`price-card${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => setSelectedId(offer.vendor.id)}
            >
              <span className="price-head">
                <span className="price-vendor">{offer.vendor.name}</span>
                <span className="price-rate">{rateLabel(offer.rate.gbps)}</span>
              </span>
              <span className="price-value">{formatCents(offer.monthlyCents)}</span>
              <span className="price-bar">
                <i style={{ width: `${(offer.monthlyCents / maxCost) * 100}%` }} />
              </span>
              <span className="price-meta">
                {offer.wavelengths} waves · {offer.regenerators} regen
              </span>
            </button>
          );
        })}
      </div>

      <div className="channel-strip">
        <div className="channel-head">
          <span>{selected.vendor.name} on this route</span>
          <strong>
            {selected.wavelengths} × {rateLabel(selected.rate.gbps)} · {selected.transponders}{' '}
            line-side units · {selected.transponders * 2} both ends
          </strong>
        </div>
        <div
          className="wg"
          role="img"
          aria-label={`${usedChannels} of 96 C-band channels used`}
        >
          {Array.from({ length: 96 }, (_, index) => (
            <span key={index} className={index < usedChannels ? 'wg-on' : undefined} />
          ))}
        </div>
        <p className="channel-note">
          {usedChannels} of a modelled 96 C-band channels at 50 GHz. The L-band adds about as many
          again.
        </p>
      </div>

      <section className="ciena-section" id="vendors" aria-labelledby="vendors-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">The market</p>
            <h2 id="vendors-title">Six vendors, one board.</h2>
          </div>
          <p className="ciena-intro">
            Fastest wavelength and the distance it holds. Three publish a full ladder and are
            priced above; the rest are compared on what they sell and what they have demonstrated.
          </p>
        </div>

        <div className="vendor-grid">
          {profiles.map((profile) => (
            <article className="vendor-card" key={profile.id}>
              <div className="vendor-card-top">
                <span className="vendor-logo">
                  <img src={`./logos/${profile.id}.svg`} alt={`${profile.name} logo`} />
                </span>
                <span className="vendor-card-tags">
                  {PRICED.has(profile.id) ? (
                    <span className="vendor-tag">priced</span>
                  ) : (
                    <span className="vendor-tag is-muted">not priced</span>
                  )}
                  {profile.id === 'ciena' && <span className="vendor-tag is-deep">deep dive</span>}
                </span>
              </div>

              <div className="vendor-card-name">
                <h3>{profile.name}</h3>
                <span>{profile.ownership}</span>
                <span>{profile.hq}</span>
              </div>

              <div className="vendor-numbers">
                <div>
                  <strong>{rateLabel(profile.maxGbps)}</strong>
                  <span>max λ</span>
                </div>
                <div>
                  <strong>
                    {profile.maxReachKm == null
                      ? '—'
                      : profile.maxReachKm.toLocaleString('en-US')}
                  </strong>
                  <span>{profile.maxReachKm == null ? 'km not published' : 'km at max'}</span>
                </div>
              </div>

              <p className="vendor-platform">{profile.platform}</p>

              <div className="vendor-chips">
                {profile.portfolio.split(', ').map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>

              <p className="vendor-record">{profile.record}</p>

              <a
                className="vendor-card-source"
                href={profile.source}
                target="_blank"
                rel="noreferrer"
              >
                Source ↗
              </a>
            </article>
          ))}
        </div>

        <details className="vendor-table-fold">
          <summary>See the numbers side by side</summary>
          <div className="table-wrap">
            <table className="wire-table vendor-table">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Platform</th>
                  <th className="num">Max λ</th>
                  <th className="num">Reach at max</th>
                  <th>What they sell</th>
                  <th>Record</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile) => (
                  <tr key={profile.id}>
                    <td>
                      <span className="vendor-name">{profile.name}</span>
                      <span className="vendor-meta">{profile.ownership}</span>
                    </td>
                    <td className="vendor-platform">{profile.platform}</td>
                    <td className="num vendor-rate">{rateLabel(profile.maxGbps)}</td>
                    <td className="num vendor-reach">
                      {profile.maxReachKm == null ? '—' : `${profile.maxReachKm} km`}
                    </td>
                    <td className="vendor-portfolio">{profile.portfolio}</td>
                    <td className="vendor-record">{profile.record}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>

      <CienaDeepDive ciena={ciena} />

      <div className="ciena-cta">
        <p>
          <strong>That is the supply side.</strong> The cloud bill is the demand side: the same
          workload on AWS, Azure and GCP, plus the circuit that connects it.
        </p>
        <button type="button" onClick={onOpenCloud}>
          Compare the cloud bill →
        </button>
      </div>
    </>
  );
}

/** The live span: two sites, the fibre between them, and the wavelengths on it. */
function RouteDiagram({
  offer,
  distance,
  capacity,
}: {
  offer: WireOffer;
  distance: number;
  capacity: number;
}) {
  const spans = offer.regenerators + 1;
  const segment = 480 / spans;
  const lines = Math.min(offer.wavelengths, 6);
  const mid = 110;

  return (
    <svg
      viewBox="0 0 640 220"
      className="route-svg"
      role="img"
      aria-label={`${offer.vendor.name}: ${distance} kilometres, ${capacity} gigabits, ${offer.wavelengths} wavelengths at ${rateLabel(offer.rate.gbps)}, ${offer.regenerators} regenerators`}
    >
      <rect x="16" y="76" width="60" height="68" rx="4" className="route-site" />
      <rect x="564" y="76" width="60" height="68" rx="4" className="route-site" />
      <text x="46" y="112" textAnchor="middle" className="route-site-name">
        A
      </text>
      <text x="594" y="112" textAnchor="middle" className="route-site-name">
        B
      </text>
      <text x="46" y="164" textAnchor="middle" className="route-site-label">
        SITE
      </text>
      <text x="594" y="164" textAnchor="middle" className="route-site-label">
        SITE
      </text>

      {Array.from({ length: lines }, (_, index) => {
        const offset = (index - (lines - 1) / 2) * 7;
        return (
          <path
            key={index}
            d={`M80 ${mid + offset} H560`}
            className="route-fibre"
            style={{ animationDelay: `${index * 0.12}s` }}
          />
        );
      })}

      {Array.from({ length: spans }, (_, index) => {
        const x = 80 + segment * (index + 0.5);
        return (
          <path
            key={`amp-${index}`}
            d={`M${x - 6} ${mid - 20} h12 l-6 -9 z`}
            className="route-amp"
          />
        );
      })}

      {Array.from({ length: spans - 1 }, (_, index) => {
        const x = 80 + segment * (index + 1);
        return (
          <g key={`regen-${index}`}>
            <rect
              x={x - 5}
              y={mid - 5}
              width="10"
              height="10"
              transform={`rotate(45 ${x} ${mid})`}
              className="route-regen"
            />
            <text x={x} y={mid + 30} textAnchor="middle" className="route-label">
              regen
            </text>
          </g>
        );
      })}

      <text x="320" y="44" textAnchor="middle" className="route-label is-strong">
        {offer.vendor.name} · {offer.regenerators}{' '}
        {offer.regenerators === 1 ? 'regenerator' : 'regenerators'}
      </text>
      <text x="320" y="198" textAnchor="middle" className="route-label">
        {distance.toLocaleString('en-US')} km · {rateLabel(capacity)} · {offer.wavelengths} ×{' '}
        {rateLabel(offer.rate.gbps)}
      </text>
    </svg>
  );
}
