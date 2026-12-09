import { useMemo, useState } from 'react';
import { BENCH_MAX_KM, BENCH_MIN_KM } from '../lib/bench';
import { formatCents } from '../lib/money';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type { CienaSnapshot, OpticalVendor, OpticalVendorProfile } from '../types';
import { CienaDeepDive } from './CienaDeepDive';
import { CienaDevelopments } from './CienaDevelopments';
import { OpticalBench } from './OpticalBench';
import { OpticalStory } from './OpticalStory';
import { RouteScene } from './RouteScene';
import './optical-story.css';
import './optical-interaction.css';

const CAPACITIES = [400, 800, 1600, 3200, 6400];
const PRICED = new Set(['ciena', 'nokia', 'infinera']);
const VENDOR_SUMMARIES: Record<string, string> = {
  ciena: 'Builds equipment for carrying data as light and software for running those networks.',
  nokia: 'Sells fiber equipment as part of a wider business that also includes mobile networks and internet routers.',
  infinera: 'Makes equipment for connecting data centers and for sending data over long distances. Now part of Nokia.',
  huawei: 'Sells fiber equipment alongside a wide range of telecom and computing products.',
  zte: 'Builds equipment for telecom providers, from mobile networks to long-distance fiber links.',
  cisco: 'Sells routers and switches, plus plug-in optics and systems for connecting those devices over fiber.',
};

function rateLabel(gbps: number): string {
  return gbps >= 1000 ? `${gbps / 1000} Tb/s` : `${gbps} Gb/s`;
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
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
  const bestCents = Math.min(...offers.map((offer) => offer.monthlyCents));
  const bestOffers = offers.filter((offer) => offer.monthlyCents === bestCents);
  const tied = bestOffers.length > 1;
  const bestNames = bestOffers.map((offer) => offer.vendor.name);

  return (
    <div className="optical-story optical-page">
      <OpticalStory
        bench={
          <OpticalBench
            vendors={vendors}
            distanceKm={distance}
            capacityGbps={capacity}
            onPickDistance={(km) => {
              setDistance(Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, km)));
              const heading = document.getElementById('budget-title');
              heading?.scrollIntoView({ block: 'start' });
              heading?.focus({ preventScroll: true });
            }}
          />
        }
      />
      <section className="story-budget" id="route" aria-labelledby="budget-title">
        <header className="story-section-head">
          <h2 id="budget-title" tabIndex={-1}>What does the trip cost?</h2>
          <p>Try a longer route or send more data at once. Compare the estimated monthly costs for the same job.</p>
        </header>
      <div className="optical-hero" data-ui>
        <div className="optical-hero-copy">
          <div className="hero-controls">
            <label className="hero-control">
              <span>
                Distance <strong>{distance.toLocaleString('en-US')} km</strong>
              </span>
              <input
                type="range"
                min={BENCH_MIN_KM}
                max={BENCH_MAX_KM}
                step={50}
                value={Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, distance))}
                aria-label="Route distance in kilometres"
                onChange={(event) => setDistance(Number(event.target.value))}
              />
            </label>

            <div className="hero-control">
              <span>How much data per second?</span>
              <div className="hero-seg" role="group" aria-label="Route capacity" aria-describedby="route-rate-note">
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
              <p className="story-model-note" id="route-rate-note">Gb/s and Tb/s measure how much data can move each second. 1 Tb/s = 1,000 Gb/s.</p>
            </div>

            <label className="hero-toggle">
              <input
                type="checkbox"
                checked={protectedLine}
                onChange={(event) => setProtectedLine(event.target.checked)}
              />
              <span>Add a backup connection</span>
            </label>
          </div>
        </div>

        <div className="optical-hero-visual">
          <div className="route-head">
            <span className="route-kicker">Sample route</span>
            <span className="route-badge">
              <span>{selected.vendor.name}</span>
              <strong>{formatCents(selected.monthlyCents)}</strong>
              <small>/mo</small>
            </span>
          </div>
          <div className="route-drawing" aria-hidden="true">
            <RouteScene offer={selected} distance={distance} capacity={capacity} />
          </div>
          <div className="route-caption">
            <span>{distance.toLocaleString('en-US')} km</span>
            <span>{rateLabel(capacity)} total capacity</span>
            <span>
              {selected.wavelengths} light channels at {rateLabel(selected.rate.gbps)} each
            </span>
            <span>{selected.regenerators + 1} span{selected.regenerators === 0 ? '' : 's'}</span>
            <span>{selected.regenerators} signal rebuild {selected.regenerators === 1 ? 'stop' : 'stops'}</span>
          </div>
        </div>
      </div>

      <div className="price-strip" role="group" aria-label="Estimated monthly cost by platform" data-ui>
        {offers.map((offer) => {
          const active = offer.vendor.id === selected.vendor.id;
          const best = offer.monthlyCents === bestCents;
          return (
            <button
              key={offer.vendor.id}
              type="button"
              className={`price-card${best ? ' is-best' : ''}${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => setSelectedId(offer.vendor.id)}
            >
              <span className="price-head">
                <span className="price-vendor">
                  {offer.vendor.name}{' '}
                  {best && <span className="price-best">{tied ? 'Tied lowest' : 'Lowest cost'}</span>}
                </span>
                <span className="price-rate">{rateLabel(offer.rate.gbps)}</span>
              </span>
              <span className="price-value">{formatCents(offer.monthlyCents)}</span>
              <span className="price-bar">
                <i style={{ width: `${(offer.monthlyCents / maxCost) * 100}%` }} />
              </span>
              <span className="price-meta">
                {active ? 'Showing on the route' : 'Show on the route'}
              </span>
            </button>
          );
        })}
      </div>

      {tied && (
        <p className="price-note">
          {listNames(bestNames)} tie at <strong>{formatCents(bestCents)}</strong>/mo on this route.
        </p>
      )}

      <p className="story-model-note">Planning estimates, not vendor quotes. The tool uses the same fiber and equipment costs for every platform, with equipment spread over three years.</p>
      <details className="story-disclosure" data-ui>
        <summary>Open the capacity and equipment details</summary>
        <p>
          A wavelength is one light channel. The model assumes {formatCents(DEFAULT_FIBER_PER_KM_CENTS)} per
          kilometer per month for fiber and {formatCents(DEFAULT_TRANSPONDER_COST_CENTS)} per modeled
          line-side unit. Backup doubles the modeled equipment count, with no extra fiber charge.
          Installation, staffing and other site costs are outside this estimate.
        </p>
        <p>The route drawing is a sketch. It shows estimated signal rebuild stops; amplifier locations are illustrative.</p>
        <p>
          For {selected.vendor.name}, that’s {formatCents(selected.monthlyFiberCents)} per month
          for fiber and {formatCents(selected.monthlyCapexCents)} per month for equipment.
          {' '}<a href={selected.vendor.source}>See the platform source ↗</a>
        </p>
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
          {usedChannels} of 96 channels on an illustrative 50 GHz C-band grid. Real channel spacing
          and usable capacity depend on the equipment and route.
        </p>
      </div>
      </details>
      </section>

      <section className="ciena-section" id="vendors" aria-labelledby="vendors-title">
        <header className="story-section-head">
          <h2 id="vendors-title">Who builds the network?</h2>
          <p>Compare six platforms. Only three have enough published speed and distance examples for this cost model. Infinera is part of Nokia and appears separately here as a platform.</p>
        </header>

        <div className="vendor-grid story-vendor-list">
          {profiles.map((profile) => (
            <article className="vendor-card" key={profile.id}>
              <div className="vendor-card-top">
                <span className="vendor-logo">
                  <img src={`./logos/${profile.id}.svg`} alt={`${profile.name} logo`} />
                </span>
                <span className="vendor-card-tags">
                  {PRICED.has(profile.id) ? (
                    <span className="vendor-tag">In the budget tool</span>
                  ) : (
                    <span className="vendor-tag is-muted">Specs only</span>
                  )}
                </span>
              </div>

              <div className="vendor-card-name">
                <h3>{profile.name}</h3>
                <p>{VENDOR_SUMMARIES[profile.id] ?? profile.portfolio}</p>
              </div>

              <div className="vendor-numbers">
                <div>
                  <strong>{rateLabel(profile.maxGbps)}</strong>
                  <span>Top speed per light channel</span>
                </div>
                <div>
                  <strong>
                    {profile.maxReachKm == null
                      ? '—'
                      : profile.maxReachKm.toLocaleString('en-US')}
                  </strong>
                  <span>{profile.maxReachKm == null ? 'Distance not published' : 'km at that speed'}</span>
                </div>
              </div>

              <p className="vendor-platform">{profile.platform}</p>

              <details className="story-disclosure">
                <summary>Portfolio and published results</summary>
                <p>{profile.ownership} · {profile.hq}</p>
                <p>{profile.portfolio}</p>
                <p>{profile.record}</p>

              <a
                className="vendor-card-source"
                href={profile.source}
                target="_blank"
                rel="noreferrer"
              >
                Read the source ↗
              </a>
              </details>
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
      <CienaDevelopments />

      <div className="ciena-cta">
        <p>
          <strong>What will the whole job cost?</strong> Compare the same work on AWS, Azure and
          Google Cloud, including the connection.
        </p>
        <button type="button" onClick={onOpenCloud}>
          Compare the cloud bill →
        </button>
      </div>
    </div>
  );
}
