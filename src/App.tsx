import { useMemo, useState } from 'react';
import billRaw from './data/bill.json';
import raw from './data/compute.json';
import indexRaw from './data/index.json';
import latencyRaw from './data/latency.json';
import opticalRaw from './data/optical.json';
import scenariosRaw from './data/scenarios.json';
import { compareWorkload } from './lib/estimate';
import { centsToNano, formatCents, formatHourly, formatMonthly, formatPercent } from './lib/money';
import { compareWire, wireCurve, type CurvePoint } from './lib/wire';
import { IndexPage } from './pages/IndexPage';
import { MethodPage } from './pages/MethodPage';
import { ScenariosPage } from './pages/ScenariosPage';
import type {
  BillExtras,
  ComputeSnapshot,
  IndexSnapshot,
  LatencySnapshot,
  OpticalVendor,
  Provider,
  Scenario,
} from './types';

const snapshot = raw as ComputeSnapshot;
const bill = billRaw as BillExtras;
const vendors = opticalRaw as OpticalVendor[];
const scenarios = scenariosRaw as Scenario[];
const indexSnapshot = indexRaw as IndexSnapshot;
const latencySnapshot = latencyRaw as LatencySnapshot;

const TERMS = [1, 3, 5] as const;

const SHAPES = [
  { vcpu: 2, memoryGb: 8 },
  { vcpu: 4, memoryGb: 16 },
  { vcpu: 8, memoryGb: 32 },
] as const;

const MARKS: Record<Provider, string> = { AWS: 'aws', Azure: 'az', GCP: 'gcp' };

const readOn = new Date(`${snapshot.retrievedAt}T00:00:00Z`).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function App() {
  const [view, setView] = useState<'compare' | 'scenarios' | 'index' | 'method'>('compare');
  const [vcpu, setVcpu] = useState(2);
  const [hours, setHours] = useState(730);
  const [storageGb, setStorageGb] = useState(100);
  const [egressGb, setEgressGb] = useState(500);
  const [requestsM, setRequestsM] = useState(5);
  const [durationMs, setDurationMs] = useState(200);
  const [memoryMb, setMemoryMb] = useState(512);
  const [postgresOn, setPostgresOn] = useState(true);
  const [postgresGb, setPostgresGb] = useState(100);
  const [distance, setDistance] = useState(500);
  const [capacity, setCapacity] = useState(3200);
  const [protectedLine, setProtectedLine] = useState(false);
  const [term, setTerm] = useState(3);
  const [transponderCost, setTransponderCost] = useState(18_000);
  const [fiberCost, setFiberCost] = useState(2.5);

  const offers = useMemo(() => {
    const shape = SHAPES.find((s) => s.vcpu === vcpu) ?? SHAPES[0];
    return compareWorkload(snapshot, bill, {
      ...shape,
      hoursPerMonth: Math.max(1, hours),
      storageGb: Math.max(0, storageGb),
      egressGb: Math.max(0, egressGb),
      serverless: {
        requests: Math.max(0, requestsM) * 1_000_000,
        durationMs: Math.max(0, durationMs),
        memoryMb: Math.max(0, memoryMb),
      },
      postgres: postgresOn ? { storageGb: Math.max(0, postgresGb) } : undefined,
    });
  }, [vcpu, hours, storageGb, egressGb, requestsM, durationMs, memoryMb, postgresOn, postgresGb]);

  const wire = useMemo(
    () =>
      compareWire(vendors, {
        distanceKm: Math.max(1, distance),
        capacityGbps: Math.max(1, capacity),
        protected: protectedLine,
        years: term,
        transponderCostCents: Math.max(0, Math.round(transponderCost * 100)),
        fiberPerKmMonthCents: Math.max(0, Math.round(fiberCost * 100)),
      }),
    [distance, capacity, protectedLine, term, transponderCost, fiberCost],
  );

  const curve = useMemo(
    () =>
      wireCurve(vendors, {
        distanceKm: distance,
        capacityGbps: Math.max(1, capacity),
        protected: protectedLine,
        years: term,
        transponderCostCents: Math.max(0, Math.round(transponderCost * 100)),
        fiberPerKmMonthCents: Math.max(0, Math.round(fiberCost * 100)),
      }),
    [distance, capacity, protectedLine, term, transponderCost, fiberCost],
  );

  const cheapest = offers[0];
  const dearest = offers[offers.length - 1];
  const spread = cheapest && dearest ? dearest.monthlyNanoUsd - cheapest.monthlyNanoUsd : 0;
  const shape = SHAPES.find((s) => s.vcpu === vcpu) ?? SHAPES[0];
  const bestWire = wire[0];
  const runnerUp = wire[1];
  const wireNanoUsd = bestWire ? centsToNano(bestWire.monthlyCents) : 0;
  const totalNanoUsd = (cheapest?.monthlyNanoUsd ?? 0) + wireNanoUsd;
  const wireShare = totalNanoUsd > 0 ? wireNanoUsd / totalNanoUsd : 0;

  const jumpToWire = () => {
    setView('compare');
    window.setTimeout(() => {
      document.getElementById('wire')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const applyScenario = (scenario: Scenario) => {
    setVcpu(scenario.workload.vcpu);
    setHours(scenario.workload.hoursPerMonth);
    setStorageGb(scenario.workload.storageGb);
    setEgressGb(scenario.workload.egressGb);
    setDistance(scenario.wire.distanceKm);
    setCapacity(scenario.wire.capacityGbps);
    setProtectedLine(scenario.wire.protected);
    setTerm(scenario.wire.years);
    setView('compare');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="./">
            <Mark />
            <span>Cloudbench</span>
          </a>
          <nav className="view-nav" aria-label="Views">
            <button
              type="button"
              aria-current={view === 'compare' ? 'page' : undefined}
              onClick={() => setView('compare')}
            >
              Compare
            </button>
            <button
              type="button"
              aria-current={view === 'scenarios' ? 'page' : undefined}
              onClick={() => setView('scenarios')}
            >
              Scenarios
            </button>
            <button type="button" onClick={jumpToWire}>
              Wire
            </button>
            <button
              type="button"
              aria-current={view === 'index' ? 'page' : undefined}
              onClick={() => setView('index')}
            >
              Index
            </button>
          </nav>
          <span className="scope-label">Cloud · {snapshot.regionLabel}</span>
          <span className="stamp">
            Snapshot <time dateTime={snapshot.retrievedAt}>{readOn}</time>
          </span>
        </div>
      </header>

      <main className="page">
        {view === 'index' ? (
          <IndexPage index={indexSnapshot} latency={latencySnapshot} />
        ) : view === 'scenarios' ? (
          <ScenariosPage
            scenarios={scenarios}
            compute={snapshot}
            bill={bill}
            vendors={vendors}
            onApply={applyScenario}
          />
        ) : view === 'method' ? (
          <MethodPage
            compute={snapshot}
            index={indexSnapshot}
            latency={latencySnapshot}
            vendors={vendors}
          />
        ) : (
          <>
            <header className="masthead">
          <p className="eyebrow">On-demand compute</p>
          <h1>The same box, three clouds.</h1>
          <p className="lede">
            One workload on three clouds: the same vCPU, memory, hours, storage, egress and
            functions. Each provider is quoted on the smallest instance that fits, so this compares
            the work, not the marketing name. The wire — Ciena, Nokia and Infinera — is priced in
            the chapter below.
          </p>
        </header>

        <div className="layout">
          <aside className="controls" aria-label="Workload">
            <div className="field">
              <p className="field-label" id="shape-label">
                Shape
              </p>
              <div className="segmented" role="group" aria-labelledby="shape-label">
                {SHAPES.map((s) => (
                  <button
                    key={s.vcpu}
                    type="button"
                    aria-pressed={s.vcpu === vcpu}
                    onClick={() => setVcpu(s.vcpu)}
                  >
                    <strong>{s.vcpu}</strong> vCPU
                    <span>{s.memoryGb} GB</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span className="field-label" id="hours-label">
                Hours per month
              </span>
              <input
                className="hours"
                type="number"
                min={1}
                max={744}
                step={1}
                value={hours}
                aria-labelledby="hours-label"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setHours(Number.isFinite(next) ? Math.min(744, Math.max(1, next)) : 1);
                }}
              />
              <span className="field-hint">730 is always on. Fewer hours price a working day.</span>
            </label>

            <div className="pair-fields">
              <label className="field">
                <span className="field-label">Storage, GB</span>
                <input
                  className="hours"
                  type="number"
                  min={0}
                  step={50}
                  value={storageGb}
                  onChange={(e) => setStorageGb(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="field">
                <span className="field-label">Egress, GB</span>
                <input
                  className="hours"
                  type="number"
                  min={0}
                  step={50}
                  value={egressGb}
                  onChange={(e) => setEgressGb(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
            </div>

            <details className="more">
              <summary>
                Functions · {requestsM}M calls · {durationMs} ms · {memoryMb} MB
              </summary>
              <div className="more-grid">
                <label>
                  <span>Requests, M</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={requestsM}
                    onChange={(e) => setRequestsM(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Duration, ms</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={durationMs}
                    onChange={(e) => setDurationMs(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Memory, MB</span>
                  <input
                    type="number"
                    min={128}
                    step={128}
                    value={memoryMb}
                    onChange={(e) => setMemoryMb(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
              </div>
            </details>

            <details className="more" open>
              <summary>
                Managed Postgres · {postgresOn ? `${postgresGb} GB` : 'off'}
              </summary>
              <div className="more-grid two">
                <label className="check-line">
                  <input
                    type="checkbox"
                    checked={postgresOn}
                    onChange={(e) => setPostgresOn(e.target.checked)}
                  />
                  <span>Include</span>
                </label>
                <label>
                  <span>Storage, GB</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={postgresGb}
                    disabled={!postgresOn}
                    onChange={(e) => setPostgresGb(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
              </div>
            </details>

            <div className="field">
              <p className="field-label">Region</p>
              <p className="field-value">{snapshot.regionLabel}</p>
              <p className="field-hint">
                us-east-1 · eastus · us-east1. Same region class, different cities.
              </p>
            </div>

            <p className="controls-note">
              {shape.vcpu} vCPU and {shape.memoryGb} GB, on-demand Linux, one instance per
              provider.
            </p>
          </aside>

          <section className="results" aria-live="polite">
            {cheapest && dearest ? (
              <p className="verdict">
                <strong>{cheapest.provider}</strong> is cheapest at{' '}
                <strong>{formatMonthly(cheapest.monthlyNanoUsd)}</strong> a month
                {spread > 0 ? (
                  <>
                    {' '}
                    — <span className="save">{formatMonthly(spread)}</span> below{' '}
                    {dearest.provider}
                  </>
                ) : (
                  ' — all three agree'
                )}
                .
              </p>
            ) : (
              <p className="verdict">No provider publishes an instance this large.</p>
            )}

            <ul className="offers">
              {offers.map((offer) => {
                const isCheapest = offer === cheapest;
                return (
                  <li
                    key={offer.provider}
                    className={`offer${isCheapest ? ' is-cheapest' : ''}`}
                  >
                    <div className="offer-head">
                      <span className={`provider provider-${MARKS[offer.provider]}`}>
                        {offer.provider}
                      </span>
                      {isCheapest && <span className="tag">Cheapest</span>}
                    </div>

                    <p className="instance">{offer.instance}</p>

                    <p className="price">
                      {formatMonthly(offer.monthlyNanoUsd)}
                      <span>/mo</span>
                    </p>
                    <p className="rate mono">
                      {formatHourly(offer.hourlyNanoUsd)}/hr compute × {hours} h
                    </p>
                    <p className="breakdown">
                      {formatMonthly(offer.computeNanoUsd)} compute ·{' '}
                      {formatMonthly(offer.storageNanoUsd)} storage ·{' '}
                      {formatMonthly(offer.egressNanoUsd)} egress
                      {offer.serverlessNanoUsd > 0 && (
                        <> · {formatMonthly(offer.serverlessNanoUsd)} functions</>
                      )}
                      {offer.postgresNanoUsd > 0 && (
                        <> · {formatMonthly(offer.postgresNanoUsd)} postgres</>
                      )}
                    </p>

                    <div className="meter" aria-hidden="true">
                      <span style={{ width: `${Math.max(4, offer.shareOfMax * 100)}%` }} />
                    </div>

                    <p className="delta">
                      {isCheapest ? (
                        <>Baseline for this shape</>
                      ) : (
                        <>
                          +{formatMonthly(offer.vsCheapestNanoUsd)} vs {cheapest!.provider} ·{' '}
                          {formatPercent(
                            offer.monthlyNanoUsd / cheapest!.monthlyNanoUsd - 1,
                          )}{' '}
                          more
                        </>
                      )}
                    </p>

                    <div className="offer-foot">
                      <span className="mono">{offer.region}</span>
                      <a href={offer.source} target="_blank" rel="noreferrer">
                        List price ↗
                      </a>
                    </div>
                  </li>
                );
              })}
            </ul>

            {bestWire && (
              <a
                className="wire-jump"
                href="#wire"
                onClick={(e) => {
                  e.preventDefault();
                  document
                    .getElementById('wire')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                <span className="wire-jump-label">The wire</span>
                <span className="wire-jump-main">
                  {bestWire.vendor.name} · {formatCents(bestWire.monthlyCents)}/mo ·{' '}
                  {distance.toLocaleString('en-US')} km
                </span>
                <span className="wire-jump-arrow" aria-hidden="true">
                  ↓
                </span>
              </a>
            )}

            <p className="basis">
              <strong>What's in this number.</strong> On-demand Linux compute, block storage,
              internet egress, serverless functions and managed Postgres for this workload — no
              support, commitments or inter-region transfer.
            </p>
          </section>
        </div>

        <section className="wire" id="wire" aria-labelledby="wire-title">
          <div className="wire-head">
            <div className="wire-copy">
              <p className="eyebrow">The wire</p>
              <h2 id="wire-title">Connect it over {distance.toLocaleString('en-US')} km.</h2>
              <p className="wire-lede">
                A private optical build, asked the same question of every platform: the fastest
                wavelength it can carry over the route, the regenerators the reach forces, and the
                transponders that follow. Reach is the vendor's published distance at that rate.
              </p>
            </div>

            <div className="wire-inputs">
              <label>
                <span>Distance, km</span>
                <input
                  type="number"
                  min={1}
                  step={50}
                  value={distance}
                  onChange={(e) => setDistance(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
              <label>
                <span>Capacity, Gbps</span>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={capacity}
                  onChange={(e) => setCapacity(Math.max(1, Number(e.target.value) || 1))}
                />
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={protectedLine}
                  onChange={(e) => setProtectedLine(e.target.checked)}
                />
                <span>1+1 protection</span>
              </label>
            </div>
          </div>

          <p className="wire-why">
            Cloud prices stop at the region edge. The bytes still have to travel, and at this
            distance that path costs more than every cloud line combined — which is why the wire is
            in the bill, not an appendix.
          </p>

          <div className="compare-map">
            <div>
              <h3>What you are comparing</h3>
              <p>
                One route: {distance.toLocaleString('en-US')} km,{' '}
                {capacity.toLocaleString('en-US')} Gbps,{' '}
                {protectedLine ? '1+1 protected' : 'unprotected'}. Every platform is asked the same
                question — the fastest wavelength it can carry, the regenerators the reach forces,
                and the transponders that follow.
              </p>
            </div>
            <div>
              <h3>What it leaves out</h3>
              <p>
                Negotiated line-side prices, SLA, power and rack space. Transponders use the unit
                cost in Assumptions; capacity and reach are the vendors' published figures.
              </p>
            </div>
          </div>

          <div className="platforms" aria-label="Platform data">
            {vendors.map((vendor) => {
              const top = vendor.rates[0]!;
              return (
                <article key={vendor.id} className="plat-card">
                  <p className="plat-name">{vendor.name}</p>
                  <a
                    className="plat-link"
                    href={vendor.source}
                    target="_blank"
                    rel="noreferrer"
                    title={vendor.note}
                  >
                    {vendor.platform} ↗
                  </a>
                  <p className="plat-max">
                    {rateLabel(top.gbps)}
                    <span> max per wavelength</span>
                  </p>
                  <ul className="plat-rates">
                    {vendor.rates.map((rate) => (
                      <li key={rate.gbps}>
                        {rateLabel(rate.gbps)} · {rate.reachKm.toLocaleString('en-US')} km
                      </li>
                    ))}
                  </ul>
                  <p className="plat-role">{vendor.role}</p>
                </article>
              );
            })}
          </div>

          {wire.length === 0 ? (
            <p className="empty-wire">No platform in the set reaches this distance.</p>
          ) : (
            <div className="table-wrap">
              <table className="wire-table">
                <thead>
                  <tr>
                    <th>Platform</th>
                    <th>Wavelength</th>
                    <th className="num">Waves</th>
                    <th className="num">Regens/λ</th>
                    <th className="num">Transponders</th>
                    <th className="num">Per month</th>
                  </tr>
                </thead>
                <tbody>
                  {wire.map((offer) => (
                    <tr
                      key={offer.vendor.id}
                      className={offer === bestWire ? 'is-best' : undefined}
                    >
                      <td>
                        <span className="vendor-name">{offer.vendor.name}</span>
                        <a
                          className="platform"
                          href={offer.vendor.source}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {offer.vendor.platform} ↗
                        </a>
                      </td>
                      <td>
                        <span className="rate mono">{rateLabel(offer.rate.gbps)}</span>
                        <span className="reach">{offer.rate.reachKm.toLocaleString('en-US')} km reach</span>
                      </td>
                      <td className="num">{offer.wavelengths}</td>
                      <td className="num">{offer.regenerators}</td>
                      <td className="num">{offer.transponders}</td>
                      <td className="num monthly">
                        {offer === bestWire && <span className="tag">Best</span>}
                        {formatCents(offer.monthlyCents)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="wire-foot">
            <p>
              {bestWire ? (
                <>
                  <strong>{bestWire.vendor.name} wins this route.</strong> Its{' '}
                  {rateLabel(bestWire.rate.gbps)} rate reaches{' '}
                  {bestWire.rate.reachKm.toLocaleString('en-US')} km, so{' '}
                  {capacity.toLocaleString('en-US')} Gbps fits in {bestWire.wavelengths} wavelength
                  {bestWire.wavelengths === 1 ? '' : 's'} with{' '}
                  {bestWire.regenerators === 0
                    ? 'no regeneration'
                    : `${bestWire.regenerators} regenerator${bestWire.regenerators === 1 ? '' : 's'} per wavelength`}
                  . That needs {bestWire.transponders} transponder
                  {bestWire.transponders === 1 ? '' : 's'}, the fewest here
                  {runnerUp
                    ? `, against ${runnerUp.transponders} for ${runnerUp.vendor.name} at ${rateLabel(runnerUp.rate.gbps)}`
                    : ''}
                  . One-way latency is {bestWire.latencyMs.toFixed(1)} ms (
                  {(bestWire.latencyMs * 2).toFixed(1)} ms round trip).
                </>
              ) : (
                <>Pick a route within reach of at least one platform.</>
              )}
            </p>

            <details className="assumptions">
              <summary>Assumptions</summary>
              <div className="assumption-grid">
                <label>
                  <span>Transponder, $</span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={transponderCost}
                    onChange={(e) => setTransponderCost(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Fibre, $/km-month</span>
                  <input
                    type="number"
                    min={0}
                    step={0.5}
                    value={fiberCost}
                    onChange={(e) => setFiberCost(Math.max(0, Number(e.target.value) || 0))}
                  />
                </label>
                <label>
                  <span>Term</span>
                  <select value={term} onChange={(e) => setTerm(Number(e.target.value))}>
                    {TERMS.map((y) => (
                      <option key={y} value={y}>
                        {y} years
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="assumption-note">
                Line-side list prices are negotiated, so the transponder cost and fibre rate are
                inputs here, not vendor quotes. Capacity and reach are published platform figures.
              </p>
            </details>
          </div>

          <div className="scrub">
            <div className="scrub-head">
              <div>
                <p className="scrub-label">Cost by distance</p>
                <p className="scrub-value">
                  {distance.toLocaleString('en-US')} km ·{' '}
                  {bestWire ? `${formatCents(bestWire.monthlyCents)}/mo` : 'no route'}
                </p>
              </div>
              <input
                type="range"
                min={100}
                max={6000}
                step={100}
                value={Math.min(6000, Math.max(100, distance))}
                aria-label="Route distance"
                onChange={(e) => setDistance(Number(e.target.value))}
              />
            </div>
            <CurveChart
              points={curve}
              currentKm={distance}
              currentCents={bestWire?.monthlyCents ?? 0}
            />
            <p className="scrub-note">
              Each step is the point where the model changes: a wavelength rate that no longer
              reaches, or one more regenerator.
            </p>
          </div>

          <details className="model">
            <summary>How the wire is calculated</summary>
            <ol>
              <li>
                <strong>Wavelengths</strong> — capacity ÷ the fastest rate the platform can carry
                over the route, rounded up.
              </li>
              <li>
                <strong>Regenerators</strong> — distance ÷ the published reach at that rate, rounded
                up, minus one per wavelength.
              </li>
              <li>
                <strong>Transponders</strong> — wavelengths × spans × protection, so 1+1 doubles the
                line side.
              </li>
              <li>
                <strong>Monthly cost</strong> — transponders × unit cost ÷ term, plus fibre at the
                rate per km-month.
              </li>
            </ol>
            <p>
              The model picks the rate that needs the fewest transponders, not the fastest one
              available: at 2,500 km an 800G wavelength with one regenerator can beat 400G without
              one.
            </p>
          </details>
        </section>

        <section className="total" aria-label="Monthly total">
          <div className="total-parts">
            <div>
              <span className="total-label">Cloud bill</span>
              <strong>{formatMonthly(cheapest?.monthlyNanoUsd ?? 0)}</strong>
              <span className="total-sub">cheapest total on the left</span>
            </div>
            <div>
              <span className="total-label">The wire</span>
              <strong>{bestWire ? formatCents(bestWire.monthlyCents) : '—'}</strong>
              <span className="total-sub">
                {bestWire ? `${bestWire.vendor.name}, ${distance.toLocaleString('en-US')} km` : 'no route'}
              </span>
            </div>
            <div className="total-sum">
              <span className="total-label">Total</span>
              <strong>{formatMonthly(totalNanoUsd)}</strong>
              <span className="total-sub">per month, before tax and discounts</span>
            </div>
          </div>
          <div className="split" aria-hidden="true">
            <span className="split-cloud" style={{ width: `${(1 - wireShare) * 100}%` }} />
            <span className="split-wire" style={{ width: `${wireShare * 100}%` }} />
          </div>
          <p className="total-note">
            The wire is {formatPercent(wireShare)} of this workload's monthly cost. Compute is the
            small line item once it needs its own fibre.
          </p>
        </section>
          </>
        )}
      </main>

      <footer className="foot">
        <span>Cloudbench · a cost model, not a quote</span>
        <button type="button" onClick={() => setView('method')}>
          Method and sources
        </button>
        <a href="https://github.com/developer-az/cloudbench">Source</a>
      </footer>
    </div>
  );
}

function rateLabel(gbps: number): string {
  return gbps >= 1000 ? `${(gbps / 1000).toFixed(1).replace(/\.0$/, '')}T` : `${gbps}G`;
}

/** The cheapest wire price by distance, with the current route marked. */
function CurveChart({
  points,
  currentKm,
  currentCents,
}: {
  points: CurvePoint[];
  currentKm: number;
  currentCents: number;
}) {
  const W = 600;
  const H = 110;
  const pad = 6;
  const maxKm = 6000;
  const maxCents = Math.max(...points.map((p) => p.cents), 1);
  const x = (km: number) => pad + (Math.min(km, maxKm) / maxKm) * (W - pad * 2);
  const y = (cents: number) => H - pad - (cents / maxCents) * (H - pad * 2 - 12);
  const line = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.km).toFixed(1)},${y(p.cents).toFixed(1)}`)
    .join('');

  return (
    <svg
      className="curve"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Cheapest wire cost by route distance"
    >
      <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} className="curve-base" />
      <text x={pad} y={pad + 5} className="curve-axis">{formatCents(maxCents).replace('.00', '')}</text>
      <path d={line} className="curve-line" />
      <circle cx={x(currentKm)} cy={y(currentCents)} r="3.4" className="curve-dot" />
      <text x={pad} y={H - 1} className="curve-axis">
        0
      </text>
      <text x={x(3000)} y={H - 1} textAnchor="middle" className="curve-axis">
        3,000 km
      </text>
      <text x={W - pad} y={H - 1} textAnchor="end" className="curve-axis">
        6,000
      </text>
    </svg>
  );
}

/** A bench: the baseline every offer is measured against. */
function Mark() {
  return (
    <svg className="mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 20h20" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 20v-5M12 20v-9M19 20V7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="19" cy="7" r="2.4" fill="currentColor" />
    </svg>
  );
}
