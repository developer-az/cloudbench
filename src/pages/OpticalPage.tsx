import { useMemo, useState } from 'react';
import { formatCents } from '../lib/money';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type { CienaSnapshot, OpticalVendor, OpticalVendorProfile } from '../types';
import { CienaDeepDive } from './CienaDeepDive';

const CAPACITIES = [400, 800, 1600, 3200, 6400];
const PRICED = new Set(['ciena', 'nokia', 'infinera']);

function rateLabel(gbps: number): string {
  return gbps >= 1000 ? `${(gbps / 1000).toFixed(1).replace(/\.0$/, '')}T` : `${gbps}G`;
}

/**
 * The landing page: the optical market first, then the route, then the hardware inside Ciena.
 * The cost model only prices vendors with a full published rate/reach ladder; the others are
 * compared on what they sell and what they have demonstrated.
 */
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

  const wireOffers = useMemo(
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

  const cienaOffer = wireOffers.find((offer) => offer.vendor.id === 'ciena') ?? null;
  const bestOffer = wireOffers[0] ?? null;
  const wavelengthCount = cienaOffer?.wavelengths ?? 0;
  const usedChannels = Math.min(wavelengthCount, 96);

  return (
    <>
      <header className="masthead">
        <p className="eyebrow">The optical layer</p>
        <h1>Who actually carries the light.</h1>
        <p className="lede">
          Six vendors build the optical layer that connects data centres, cities and continents.
          Compare what each one sells, how fast a wavelength goes and how far it reaches. Price a
          route on the three platforms with a full published ladder. Then open up the hardware
          inside Ciena — the platform this model started with.
        </p>
      </header>

      <nav className="ciena-nav" aria-label="On this page">
        <a href="#vendors">Vendors</a>
        <a href="#route">Route</a>
        <a href="#ciena">Ciena</a>
        <a href="#hardware">Hardware</a>
        <a href="#software">Software</a>
        <a href="#qam">Modulation</a>
        <a href="#glossary">Glossary</a>
        <a href="#ciena-sources">Sources</a>
      </nav>

      <section className="ciena-section" id="vendors" aria-labelledby="vendors-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">The market</p>
            <h2 id="vendors-title">Six vendors, six positions.</h2>
          </div>
          <p className="ciena-intro">
            A wavelength is a colour of light carrying a stream of data. The fastest wavelength and
            the distance it survives are the two numbers that decide a route. The rest is what the
            company can sell around it.
          </p>
        </div>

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
                <tr
                  key={profile.id}
                  className={profile.id === 'ciena' ? 'vendor-is-ciena' : undefined}
                >
                  <td>
                    <a
                      className="vendor-name"
                      href={profile.source}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {profile.name} ↗
                    </a>
                    <span className="vendor-meta">{profile.ownership}</span>
                    <span className="vendor-meta">{profile.hq}</span>
                    <span className="vendor-tags">
                      {PRICED.has(profile.id) && <span className="vendor-tag">priced</span>}
                      {profile.id === 'ciena' && (
                        <span className="vendor-tag is-deep">deep dive</span>
                      )}
                    </span>
                  </td>
                  <td className="vendor-platform">
                    {profile.platform}
                    <span className="vendor-sub">{profile.maxNote}</span>
                  </td>
                  <td className="num vendor-rate">{rateLabel(profile.maxGbps)}</td>
                  <td className="num vendor-reach">
                    {profile.maxReachKm == null
                      ? '—'
                      : `${profile.maxReachKm.toLocaleString('en-US')} km`}
                  </td>
                  <td className="vendor-portfolio">{profile.portfolio}</td>
                  <td className="vendor-record">{profile.record}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table-hint">Scroll the table sideways for reach and portfolio →</p>
        <p className="table-note">
          <strong>Max λ</strong> is the fastest single wavelength the vendor publishes;{' '}
          <strong>reach</strong> is the distance at that rate. A dash means the vendor does not
          publish a reach at that rate, so it is not priced below. “Priced” marks the three
          platforms with a complete rate-and-reach ladder.
        </p>
      </section>

      <section className="ciena-section" id="route" aria-labelledby="route-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">The route</p>
            <h2 id="route-title">Same kilometres, three price tags.</h2>
          </div>
          <p className="ciena-intro">
            Move the distance and capacity. The model asks every priced platform the same question:
            which wavelength rate needs the fewest line-side units, and what does that cost per
            month?
          </p>
        </div>

        <div className="ciena-lab">
          <div className="lab-controls">
            <label className="lab-field">
              <span>Distance, km</span>
              <input
                type="number"
                min={1}
                max={12000}
                step={50}
                value={distance}
                onChange={(event) => setDistance(Math.max(1, Number(event.target.value) || 1))}
              />
              <input
                type="range"
                min={100}
                max={6000}
                step={50}
                value={Math.min(6000, Math.max(100, distance))}
                aria-label="Route distance"
                onChange={(event) => setDistance(Number(event.target.value))}
              />
              <small>How far the fibre runs between the two sites.</small>
            </label>

            <label className="lab-field">
              <span>Capacity, Gbps</span>
              <select value={capacity} onChange={(event) => setCapacity(Number(event.target.value))}>
                {CAPACITIES.map((gbps) => (
                  <option key={gbps} value={gbps}>
                    {rateLabel(gbps)}
                  </option>
                ))}
              </select>
              <small>Total bandwidth you want between the sites.</small>
            </label>

            <label className="lab-check">
              <input
                type="checkbox"
                checked={protectedLine}
                onChange={(event) => setProtectedLine(event.target.checked)}
              />
              <span>
                1+1 protection
                <small>Two copies on separate paths; roughly doubles the line side.</small>
              </span>
            </label>
          </div>

          <div className="lab-output" aria-live="polite">
            <div className="table-wrap">
              <table className="wire-table route-table">
                <thead>
                  <tr>
                    <th>Platform</th>
                    <th>Rate</th>
                    <th className="num">Waves</th>
                    <th className="num">Regens/λ</th>
                    <th className="num">Units</th>
                    <th className="num">Per month</th>
                  </tr>
                </thead>
                <tbody>
                  {wireOffers.map((offer, index) => (
                    <tr key={offer.vendor.id} className={index === 0 ? 'is-best' : undefined}>
                      <td>
                        <span className="vendor-name">{offer.vendor.name}</span>
                        <span className="vendor-sub">{offer.vendor.platform}</span>
                      </td>
                      <td className="mono">{rateLabel(offer.rate.gbps)}</td>
                      <td className="num">{offer.wavelengths}</td>
                      <td className="num">{offer.regenerators}</td>
                      <td className="num">{offer.transponders}</td>
                      <td className="num monthly">
                        {index === 0 && <span className="tag">Best</span>}
                        {formatCents(offer.monthlyCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {bestOffer && (
              <p className="lab-plain">
                At {distance.toLocaleString('en-US')} km and {rateLabel(capacity)},{' '}
                <strong>{bestOffer.vendor.name}</strong> is the cheapest fit at{' '}
                {formatCents(bestOffer.monthlyCents)} a month using{' '}
                {bestOffer.wavelengths} × {rateLabel(bestOffer.rate.gbps)} wavelengths
                {bestOffer.regenerators > 0
                  ? `, with ${bestOffer.regenerators} regenerator${bestOffer.regenerators === 1 ? '' : 's'} per wavelength.`
                  : ', with no regeneration.'}
              </p>
            )}
          </div>
        </div>

        {cienaOffer && (
          <div className="ciena-route">
            <div className="ciena-route-head">
              <p className="scrub-label">Ciena on this route</p>
              <p className="ciena-route-title">
                {rateLabel(cienaOffer.rate.gbps)} per wavelength ·{' '}
                {cienaOffer.wavelengths} wave{cienaOffer.wavelengths === 1 ? '' : 's'}
              </p>
            </div>

            <dl className="lab-stats">
              <div>
                <dt>Wavelengths</dt>
                <dd>{cienaOffer.wavelengths}</dd>
              </div>
              <div>
                <dt>Regenerators / wave</dt>
                <dd>{cienaOffer.regenerators}</dd>
              </div>
              <div>
                <dt>Line-side units</dt>
                <dd>{cienaOffer.transponders}</dd>
              </div>
              <div>
                <dt>Both ends</dt>
                <dd>{cienaOffer.transponders * 2}</dd>
              </div>
              <div>
                <dt>Model cost</dt>
                <dd>{formatCents(cienaOffer.monthlyCents)}</dd>
              </div>
            </dl>

            <div className="wg-wrap">
              <div
                className="wg"
                role="img"
                aria-label={`${usedChannels} of 96 C-band channels used`}
              >
                {Array.from({ length: 96 }, (_, index) => (
                  <span key={index} className={index < usedChannels ? 'wg-on' : undefined} />
                ))}
              </div>
              <p className="wg-note">
                {usedChannels} of a modelled 96 C-band channels at 50 GHz. The L-band adds about as
                many again on the same fibre.
              </p>
            </div>

            <p className="lab-plain">
              The model counts {cienaOffer.transponders} line-side unit
              {cienaOffer.transponders === 1 ? '' : 's'} along the route; a live two-end service
              needs {cienaOffer.transponders * 2}, plus mux/ROADM ports, amplifiers and software
              that are not in this number.
            </p>
          </div>
        )}

        <div className="lab-stack" aria-label="Hardware implied by the Ciena route">
          <div className="stack-node">
            <span>Client</span>
            <strong>Router</strong>
            <small>8192 / 5164</small>
          </div>
          <span className="stack-arrow" aria-hidden="true">
            →
          </span>
          <div className="stack-node is-active">
            <span>Line side</span>
            <strong>
              {wavelengthCount} × {cienaOffer ? rateLabel(cienaOffer.rate.gbps) : '—'}
            </strong>
            <small>WaveLogic 6</small>
          </div>
          <span className="stack-arrow" aria-hidden="true">
            →
          </span>
          <div className="stack-node">
            <span>Photonic</span>
            <strong>Mux / ROADM</strong>
            <small>6500 or RLS</small>
          </div>
          <span className="stack-arrow" aria-hidden="true">
            →
          </span>
          <div className="stack-node is-fibre">
            <span>{distance.toLocaleString('en-US')} km</span>
            <strong>Fibre</strong>
            <small>{wavelengthCount} wavelengths</small>
          </div>
          <span className="stack-arrow" aria-hidden="true">
            →
          </span>
          <div className="stack-node">
            <span>Far end</span>
            <strong>ROADM + DSP</strong>
            <small>same parts</small>
          </div>
        </div>

        <p className="lab-caveat">
          This is a cost model, not a network design. It counts one line-side unit per wavelength
          per span; it does not size amplifiers, ROADM degrees, shelf slots, client ports, or the
          second end. Huawei, ZTE and Cisco publish a top rate but not a full reach ladder, so they
          are compared above rather than priced here. A real quote starts with a fibre route survey
          and a planner.
        </p>
      </section>

      <CienaDeepDive ciena={ciena} />

      <div className="ciena-cta">
        <p>
          <strong>This is the supply side.</strong> The cloud bill is the demand side: the same
          workload priced on AWS, Azure and GCP, with the circuit that connects it.
        </p>
        <button type="button" onClick={onOpenCloud}>
          Compare the cloud bill →
        </button>
      </div>
    </>
  );
}
