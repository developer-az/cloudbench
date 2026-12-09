import { useEffect, useMemo, useState } from 'react';
import { BENCH_MAX_KM, BENCH_MIN_KM } from '../lib/bench';
import {
  buildCurveSamples,
  buildCurveSteps,
  rateWords,
  sandboxRoute,
  thinCurveSamples,
} from '../lib/method-curve';
import { formatCents } from '../lib/money';
import { compareWire } from '../lib/wire';
import type {
  ComputeSnapshot,
  IndexSnapshot,
  InterconnectSnapshot,
  LatencySnapshot,
  OpticalVendor,
} from '../types';
import './method-view.css';

const date = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const SOURCES = [
  ['AWS compute', 'EC2 on-demand price list, us-east-1', 'https://aws.amazon.com/ec2/pricing/on-demand/'],
  ['Azure compute', 'Retail Prices API and the VM pricing calculator data, East US', 'https://azure.microsoft.com/en-us/pricing/details/virtual-machines/linux/'],
  ['GCP compute', 'General-purpose machine type pricing, us-central1', 'https://cloud.google.com/products/compute/pricing/general-purpose'],
  ['Storage', 'gp3, Azure Standard SSD tiers, pd-balanced', 'https://aws.amazon.com/ebs/pricing/'],
  ['Internet egress', 'Full tier table per provider, after the free allowance', 'https://cloud.google.com/vpc/network-pricing'],
  ['Cloud interconnect', 'Direct Connect, ExpressRoute Standard, Dedicated Interconnect — 1, 10 and 100 Gbps', 'https://cloud.google.com/network-connectivity/docs/interconnect/pricing'],
  ['Functions', 'Lambda, Functions Consumption, Cloud Run functions', 'https://cloud.google.com/functions/pricing'],
  ['Managed Postgres', 'RDS, Flexible Server Ddsv5, Cloud SQL', 'https://cloud.google.com/sql/pricing'],
  ['Optical platforms', 'WaveLogic 6 Extreme, PSE-6s, ICE7 datasheets', 'https://www.ciena.com/products/wavelogic/wavelogic-6/wavelogic-6-extreme'],
  ['Measurements', 'TLS handshakes from one workstation', 'https://github.com/developer-az/cloudbench/tree/main/scripts'],
] as const;

const ASSUMPTIONS = [
  ['One region per provider', 'The calculator uses us-east-1, East US and us-east1; the index uses us-central1 for GCP. Same region class, different cities; latency differences are not priced.'],
  ['Smallest instance that fits', 'vCPU and memory are the matching criteria. An instance with more of either is allowed when nothing fits exactly.'],
  ['730 hours a month', 'The default for always-on. The hours control changes compute and database compute, not storage or egress.'],
  ['Azure disk tiers', 'Azure bills disks in 128 GB increments, so 100 GB costs the 128 GB price. AWS and GCP bill the provisioned size.'],
  ['Egress allowance', '100 GB free at AWS and Azure, 1 GiB at GCP, then the first paid tier. Above the allowance each provider steps down through its own tier table.'],
  ['Postgres shape', 'Two vCPU and 8 GB with 100 GB of storage. The database is priced separately from the application instances.'],
  ['Circuit sizing', 'The port or circuit plus the gateway or attachment that size needs. Azure pairs a 1 Gbps circuit with a Standard gateway and a 10 Gbps circuit with an Ultra Performance gateway.'],
  ['Circuit utilisation', '80% of line rate at peak, 730 hours a month. A 10 Gbps circuit carries 2,628 TB before a second circuit is added.'],
  ['Gigabytes and gibibytes', 'The page works in decimal GB. GCP publishes in GiB, so volume is converted (1 GiB = 1.0737 GB) before its rate is applied; the same conversion applies to its internet egress tiers.'],
  ['On-ramp break-even', 'The volume where internet egress equals circuit plus transfer, solved numerically because adding a second circuit steps the fee up. A provider that does not sell the chosen circuit size is shown, not guessed at.'],
  ['Optical vendor comparison', 'Six vendors are compared on published platform claims. Only Ciena, Nokia and Infinera enter the cost model, using a table of rates and reaches that mixes published figures, trial results and conservative modeling assumptions; Huawei, ZTE and Cisco are compared on portfolio and record, not priced.'],
  ['Transponder cost', '$18,000 per 800G-class line-side unit, amortized over the chosen term. A model input, not a vendor quote.'],
  ['Fibre cost', '$2.50 per route-kilometre per month. A model input; dark fibre and right-of-way vary by route.'],
  ['Regeneration', 'Reach is the modeled distance at each wavelength rate. Spans = distance ÷ reach; transponders = wavelengths × spans × protection.'],
  ['Latency', '5 microseconds per kilometre, one way. Fibre propagation, not measured network latency.'],
] as const;

const EXCLUDED = [
  'Cross-connects, carrier and partner fees, and your own router ports at the on-ramp',
  'ExpressRoute Direct and GCP Partner Interconnect, which are priced differently from the circuits here',
  'Support plans, tax, and negotiated or committed discounts',
  'Spot, preemptible, reserved and savings-plan pricing',
  'Windows, GPU and SQL Server licensing',
  'Power, cooling and rack space for the optical build',
  'SLAs, availability and migration costs',
  'Multi-region or multi-cloud replication',
] as const;

const usdWhole = (cents: number) => `$${Math.round(cents / 100).toLocaleString('en-US')}`;
const usdRate = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usdShort = (cents: number) => {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(2)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}k`;
  return `$${Math.round(dollars)}`;
};
const signedCents = (cents: number) => `${cents > 0 ? '+' : ''}${formatCents(cents)}`;
const termWords = (years: number) => `${years} ${years === 1 ? 'year' : 'years'}`;

const CURVE_WIDTH = 640;
const CURVE_HEIGHT = 300;
const CURVE_PAD = { left: 50, right: 14, top: 18, bottom: 30 };
const CURVE_X_TICKS = [0, 1500, 3000, 4500, BENCH_MAX_KM];

function MethodSandbox({ vendors }: { vendors: OpticalVendor[] }) {
  const [transponderCents, setTransponderCents] = useState(1_800_000);
  const [fiberCents, setFiberCents] = useState(250);
  const [term, setTerm] = useState<1 | 3 | 5>(3);
  const [km, setKm] = useState(500);
  const [hoverKm, setHoverKm] = useState<number | null>(null);

  // The axis never rescales with the controls: a moving ceiling would hide the change.
  const ceiling = useMemo(() => {
    const offers = compareWire(vendors, sandboxRoute(BENCH_MAX_KM, 1, 3_600_000, 500));
    return Math.max(1, offers[0]?.monthlyCents ?? 1);
  }, [vendors]);

  // Moving the distance only moves the probe, so this set is keyed to the prices and term.
  const samples = useMemo(
    () => buildCurveSamples(vendors, term, transponderCents, fiberCents),
    [vendors, transponderCents, fiberCents, term],
  );

  const offers = useMemo(
    () => compareWire(vendors, sandboxRoute(km, term, transponderCents, fiberCents)),
    [vendors, km, term, transponderCents, fiberCents],
  );
  const cheapest = offers[0];
  const tied = cheapest ? offers.filter((offer) => offer.monthlyCents === cheapest.monthlyCents) : [];
  const hoverOffer =
    hoverKm == null
      ? null
      : compareWire(vendors, sandboxRoute(hoverKm, term, transponderCents, fiberCents))[0];

  const steps = useMemo(() => buildCurveSteps(samples), [samples]);

  const plotW = CURVE_WIDTH - CURVE_PAD.left - CURVE_PAD.right;
  const plotH = CURVE_HEIGHT - CURVE_PAD.top - CURVE_PAD.bottom;
  const plotBottom = CURVE_PAD.top + plotH;
  const xOf = (value: number) =>
    CURVE_PAD.left + (Math.min(BENCH_MAX_KM, Math.max(0, value)) / BENCH_MAX_KM) * plotW;
  const yOf = (cents: number) =>
    plotBottom - Math.min(1, Math.max(0, cents / ceiling)) * plotH;

  const polyline = thinCurveSamples(samples)
    .map((sample) => `${xOf(sample.km).toFixed(1)},${yOf(sample.cents).toFixed(1)}`)
    .join(' ');
  const probeX = xOf(km);
  const probeY = cheapest ? yOf(cheapest.monthlyCents) : plotBottom;

  const onPlotMove = (event: React.MouseEvent<SVGRectElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width === 0) return;
    const fraction = (event.clientX - bounds.left) / bounds.width;
    setHoverKm(Math.min(BENCH_MAX_KM, Math.max(BENCH_MIN_KM, Math.round(fraction * BENCH_MAX_KM))));
  };

  const yTicks = [0, ceiling / 2, ceiling];

  return (
    <section className="method-sandbox" aria-labelledby="method-sandbox">
      <h2 id="method-sandbox" tabIndex={-1}>
        Try the model
      </h2>

      <div className="method-stage">
        <div className="method-controls">
          <label className="method-control">
            <span className="method-control-label">
              <span>Transponder</span>
              <b>{usdWhole(transponderCents)} each</b>
            </span>
            <input
              type="range"
              min={0}
              max={3_600_000}
              step={50_000}
              value={transponderCents}
              onChange={(event) => setTransponderCents(Number(event.target.value))}
            />
          </label>

          <label className="method-control">
            <span className="method-control-label">
              <span>Fibre</span>
              <b>{usdRate(fiberCents)} /km-month</b>
            </span>
            <input
              type="range"
              min={0}
              max={500}
              step={50}
              value={fiberCents}
              onChange={(event) => setFiberCents(Number(event.target.value))}
            />
          </label>

          <label className="method-control">
            <span className="method-control-label">
              <span>Term</span>
              <b>{termWords(term)}</b>
            </span>
            <select
              value={term}
              onChange={(event) => setTerm(Number(event.target.value) as 1 | 3 | 5)}
            >
              <option value={1}>1 year</option>
              <option value={3}>3 years</option>
              <option value={5}>5 years</option>
            </select>
          </label>

          <label className="method-control">
            <span className="method-control-label">
              <span>Distance</span>
              <b>{km.toLocaleString('en-US')} km</b>
            </span>
            <input
              type="range"
              min={BENCH_MIN_KM}
              max={BENCH_MAX_KM}
              step={1}
              value={km}
              onChange={(event) => setKm(Number(event.target.value))}
            />
          </label>
        </div>

        <div className="method-plot">
          <svg
            className="method-curve"
            viewBox={`0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}`}
            role="presentation"
            aria-hidden="true"
            focusable="false"
          >
            {yTicks.map((value) => (
              <g key={`y-${value}`}>
                <line
                  className="method-curve-grid"
                  x1={CURVE_PAD.left}
                  x2={CURVE_WIDTH - CURVE_PAD.right}
                  y1={yOf(value)}
                  y2={yOf(value)}
                />
                <text
                  className="method-curve-tick"
                  x={CURVE_PAD.left - 8}
                  y={yOf(value) + 4}
                  textAnchor="end"
                >
                  {usdShort(value)}
                </text>
              </g>
            ))}
            {CURVE_X_TICKS.map((value) => (
              <g key={`x-${value}`}>
                <line
                  className="method-curve-tick-line"
                  x1={xOf(value)}
                  x2={xOf(value)}
                  y1={CURVE_PAD.top}
                  y2={plotBottom}
                />
                <text
                  className="method-curve-tick"
                  x={xOf(value)}
                  y={CURVE_HEIGHT - 10}
                  textAnchor={value === 0 ? 'start' : value === BENCH_MAX_KM ? 'end' : 'middle'}
                >
                  {value.toLocaleString('en-US')} km
                </text>
              </g>
            ))}
            <polyline className="method-curve-line" points={polyline} />
            <line
              className="method-probe-line"
              x1={probeX}
              x2={probeX}
              y1={CURVE_PAD.top}
              y2={plotBottom}
            />
            <circle className="method-probe-dot" cx={probeX} cy={probeY} r={4} />
            {hoverKm != null && hoverOffer ? (
              <g className="method-hover">
                <line
                  x1={xOf(hoverKm)}
                  x2={xOf(hoverKm)}
                  y1={CURVE_PAD.top}
                  y2={plotBottom}
                />
                <circle cx={xOf(hoverKm)} cy={yOf(hoverOffer.monthlyCents)} r={3} />
                <text
                  className="method-hover-text"
                  x={CURVE_PAD.left + 10}
                  y={CURVE_PAD.top + 12}
                >
                  {hoverKm.toLocaleString('en-US')} km · {formatCents(hoverOffer.monthlyCents)}/mo
                </text>
              </g>
            ) : null}
            <rect
              className="method-hit"
              x={CURVE_PAD.left}
              y={CURVE_PAD.top}
              width={plotW}
              height={plotH}
              onMouseMove={onPlotMove}
              onMouseLeave={() => setHoverKm(null)}
            />
          </svg>
        </div>

        <aside className="method-probe" aria-label="Probed route">
          <p className="method-probe-head">
            Probe <b>{km.toLocaleString('en-US')} km</b> · {term}-year term
          </p>
          {cheapest ? (
            <dl className="method-readout">
              <div>
                <dt>Cheapest</dt>
                <dd>
                  {tied.map((offer) => offer.vendor.name).join(', ')}
                  {tied.length > 1 ? <span className="method-tie">tied</span> : null}
                </dd>
              </div>
              <div>
                <dt>Wavelength</dt>
                <dd>{rateWords(cheapest.rate.gbps)}</dd>
              </div>
              <div>
                <dt>Reach</dt>
                <dd>{cheapest.rate.reachKm.toLocaleString('en-US')} km</dd>
              </div>
              <div>
                <dt>Regenerators</dt>
                <dd>{cheapest.regenerators}</dd>
              </div>
              <div>
                <dt>Transponders</dt>
                <dd>{cheapest.transponders}</dd>
              </div>
              <div>
                <dt>Equipment / mo</dt>
                <dd>{formatCents(cheapest.monthlyCapexCents)}</dd>
              </div>
              <div>
                <dt>Fibre / mo</dt>
                <dd>{formatCents(cheapest.monthlyFiberCents)}</dd>
              </div>
              <div className="method-readout-total">
                <dt>Total / mo</dt>
                <dd>{formatCents(cheapest.monthlyCents)}</dd>
              </div>
            </dl>
          ) : (
            <p className="method-readout-empty">No vendor reaches this route.</p>
          )}
        </aside>
      </div>

      <details className="method-samples">
        <summary>Steps in the plotted curve</summary>
        {steps.length > 0 ? (
          <div className="table-wrap">
            <table className="method-samples-table">
              <caption>
                The largest steps in the plotted curve: monthly cost before and after each change.
              </caption>
              <thead>
                <tr>
                  <th scope="col">Km</th>
                  <th scope="col">Before</th>
                  <th scope="col">After</th>
                  <th scope="col">Change</th>
                  <th scope="col">What changed</th>
                </tr>
              </thead>
              <tbody>
                {steps.map((step) => (
                  <tr key={`${step.km}-${step.after}`}>
                    <td>{step.km.toLocaleString('en-US')}</td>
                    <td>{formatCents(step.before)}</td>
                    <td>{formatCents(step.after)}</td>
                    <td>{signedCents(step.delta)}</td>
                    <td>{step.what}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="method-samples-empty">No equipment steps at these settings.</p>
        )}
      </details>
    </section>
  );
}

export function MethodPage({
  compute,
  index,
  latency,
  vendors,
  vendorDate,
  interconnect,
}: {
  compute: ComputeSnapshot;
  index: IndexSnapshot;
  latency: LatencySnapshot;
  vendors: OpticalVendor[];
  vendorDate: string;
  interconnect: InterconnectSnapshot;
}) {
  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  return (
    <>
      <header className="masthead tool-masthead">
        <h1>How we get the numbers.</h1>
        <p className="lede">
          Cloud prices come from published price lists. Fiber costs are estimates built from
          equipment specs and assumptions you can change. Use them to compare options before
          asking for a quote.
        </p>
      </header>
      <nav className="tool-chapters" aria-label="Method chapters">
        <a className="method-sandbox-link" href="#method-sandbox">Try the model</a>
        <a href="#sources-title">Published sources</a>
        <a href="#assumptions-title">Model assumptions</a>
        <a href="#excluded-title">What’s left out</a>
        <a href="#measure-title">Connection measurements</a>
      </nav>

      <MethodSandbox vendors={vendors} />

      <section className="method-block" aria-labelledby="sources-title">
        <h2 id="sources-title" tabIndex={-1}>Sources</h2>
        <p className="method-intro">
          Compute snapshot {date(compute.retrievedAt)} · index {date(index.builtAt)} · on-ramp prices{' '}
          {date(interconnect.retrievedAt)} · measurements {date(latency.measuredAt)} · optical
          vendor profiles {date(vendorDate)}.
        </p>
        <div className="table-wrap">
          <table className="wire-table method-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>What it covers</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {SOURCES.map(([name, what, url]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td>{what}</td>
                  <td>
                    <a href={url} target="_blank" rel="noreferrer">
                      {name} source ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="method-block" aria-labelledby="assumptions-title">
        <h2 id="assumptions-title" tabIndex={-1}>Assumptions</h2>
        <dl className="method-list">
          {ASSUMPTIONS.map(([term, text]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="method-block" aria-labelledby="excluded-title">
        <h2 id="excluded-title" tabIndex={-1}>Not in the model</h2>
        <ul className="method-excluded">
          {EXCLUDED.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      <section className="method-block" aria-labelledby="measure-title">
        <h2 id="measure-title" tabIndex={-1}>About the measurements</h2>
        <p className="method-intro">
          {latency.method}, {latency.samplesPerEndpoint} samples per endpoint, from{' '}
          {latency.vantage}. These are handshake times, not region round-trip times, and only AWS is
          measured: DynamoDB publishes a per-region endpoint, while Azure and GCP front their public
          endpoints at the nearest edge. A fair multi-cloud test needs a probe VM in each region.
        </p>
      </section>

      <p className="method-note">
        The optical comparison uses {vendors.map((v) => v.name).join(', ')} capacity and reach from
        their published material. Line-side list prices are negotiated, which is why the transponder
        cost is an input on the page rather than a number in this table.
      </p>

      <p className="method-note">
        The Optical view is the main comparison: six vendors on published claims, a route priced on
        the three in the cost model, and the Ciena hardware section underneath. The Ciena
        section is an explainer, not another price input; its company and product claims are sourced
        on that page, and the wire model still treats line-side cost as an input, not a quote.
      </p>
    </>
  );
}
