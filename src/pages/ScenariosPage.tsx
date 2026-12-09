import { useMemo, useState } from 'react';
import { centsToNano, formatCents, formatMonthly, formatPercent } from '../lib/money';
import { compareWorkload } from '../lib/estimate';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type { BillExtras, ComputeSnapshot, OpticalVendor, Scenario } from '../types';
import './scenarios-view.css';

const GLOSSARY = [
  ['vCPU', 'A virtual core, billed by the hour. Two vCPU on one provider is the same amount of work as two on another, which is why the comparison matches on it.'],
  ['Egress', 'Data leaving the provider for the public internet. Ingress is usually free; egress is where the bill hides.'],
  ['Free allowance', 'The monthly egress each provider gives away before per-GB billing: 100 GB at AWS and Azure, 1 GiB at GCP, then each provider steps down through its own tier table.'],
  ['On-ramp', 'A dedicated circuit into a cloud — Direct Connect, ExpressRoute or Interconnect — instead of sending the same bytes over the public internet.'],
  ['Break-even', 'The monthly volume where a circuit\'s fixed fee plus its cheaper per-gigabyte rate falls below internet egress for the same bytes.'],
  ['Block storage tier', 'Azure bills disks in fixed sizes — a 100 GB volume costs the 128 GB price. AWS and GCP bill the provisioned size.'],
  ['Wavelength', 'One colour of light on a fibre pair, carrying a fixed line rate. Capacity ÷ rate gives the number of wavelengths.'],
  ['Regenerator', 'Equipment that reshapes a signal before it fades. Reach ÷ distance decides how many a route needs.'],
  ['Transponder', 'The line-side box that puts a client signal onto a wavelength. It is the unit the wire cost is built from.'],
  ['1+1 protection', 'Two paths carrying the same traffic at once, so a cut does not take the service down. It doubles the line side.'],
  ['p95', 'The value 95% of samples fall below. A better guide to what users feel than an average.'],
] as const;

/** The six lines the stage can inspect, in stack order. */
type ScenarioLineKey = 'compute' | 'storage' | 'egress' | 'functions' | 'postgres' | 'wire';

const LINE_LABELS: Record<ScenarioLineKey, string> = {
  compute: 'Compute',
  storage: 'Block storage',
  egress: 'Egress',
  functions: 'Functions',
  postgres: 'Postgres',
  wire: 'Fiber route',
};

const LINE_ORDER: ScenarioLineKey[] = [
  'compute',
  'storage',
  'egress',
  'functions',
  'postgres',
  'wire',
];

export function ScenariosPage({
  scenarios,
  compute,
  bill,
  vendors,
  onApply,
}: {
  scenarios: Scenario[];
  compute: ComputeSnapshot;
  bill: BillExtras;
  vendors: OpticalVendor[];
  onApply: (scenario: Scenario) => void;
}) {
  const [selectedId, setSelectedId] = useState(scenarios[0]?.id ?? '');
  const [inspectLine, setInspectLine] = useState<ScenarioLineKey | null>(null);

  const scenario = scenarios.find((item) => item.id === selectedId) ?? scenarios[0];

  // One priced job at a time: the rail swaps the job, everything below reads from this.
  const priced = useMemo(() => {
    if (!scenario) return null;

    const offers = compareWorkload(compute, bill, {
      vcpu: scenario.workload.vcpu,
      memoryGb: scenario.workload.vcpu * 4,
      hoursPerMonth: scenario.workload.hoursPerMonth,
      storageGb: scenario.workload.storageGb,
      egressGb: scenario.workload.egressGb,
      serverless: scenario.workload.serverless,
      postgres: { storageGb: scenario.workload.postgresGb },
    });
    const cloud = offers[0] ?? null;

    const wireOffers = compareWire(vendors, {
      ...scenario.wire,
      transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
      fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
    });
    const wireOffer = wireOffers.find((offer) => offer.monthlyCents > 0) ?? null;

    const values: Record<ScenarioLineKey, number | null> = {
      compute: cloud ? cloud.computeNanoUsd : null,
      storage: cloud ? cloud.storageNanoUsd : null,
      egress: cloud ? cloud.egressNanoUsd : null,
      functions: cloud ? cloud.serverlessNanoUsd : null,
      postgres: cloud ? cloud.postgresNanoUsd : null,
      wire: wireOffer ? centsToNano(wireOffer.monthlyCents) : null,
    };

    const cloudSubtotal = LINE_ORDER.reduce(
      (sum, key) => sum + (key === 'wire' ? 0 : values[key] ?? 0),
      0,
    );
    const total = cloud && wireOffer ? cloudSubtotal + values.wire! : null;
    const denominator = total && total > 0 ? total : cloudSubtotal;

    return { cloud, wireOffer, values, total, denominator };
  }, [scenario, compute, bill, vendors]);

  const selectJob = (id: string) => {
    setSelectedId(id);
    setInspectLine(null);
  };

  const clearInspect = () => setInspectLine(null);

  const totalText = priced?.total != null ? formatMonthly(priced.total) : 'Unavailable';

  const totalShareLabel = priced?.total != null ? 'of combined total' : 'of cloud subtotal';

  const assumptions = scenario
    ? [
        ['vCPU', `${scenario.workload.vcpu}`],
        ['Hours/month', scenario.workload.hoursPerMonth.toLocaleString('en-US')],
        ['Block storage', `${scenario.workload.storageGb.toLocaleString('en-US')} GB`],
        ['Egress', `${scenario.workload.egressGb.toLocaleString('en-US')} GB`],
        [
          'Functions',
          `${(scenario.workload.serverless.requests / 1_000_000).toLocaleString('en-US', {
            maximumFractionDigits: 1,
          })}M runs · ${scenario.workload.serverless.durationMs} ms · ${scenario.workload.serverless.memoryMb} MB`,
        ],
        ['Postgres', `${scenario.workload.postgresGb.toLocaleString('en-US')} GB`],
        ['Route distance', `${scenario.wire.distanceKm.toLocaleString('en-US')} km`],
        ['Route capacity', `${scenario.wire.capacityGbps / 1000} Tb/s`],
        ['Protection', scenario.wire.protected ? '1+1' : 'None'],
        ['Term', `${scenario.wire.years} years`],
      ]
    : [];

  return (
    <>
      <header className="masthead tool-masthead">
        <h1>Three jobs, three bills.</h1>
        <p className="lede">
          A software team, a film studio, and a bank all need to move data. See what they would pay
          for the cloud and the fiber link, then open an example to try your own numbers.
        </p>
      </header>

      <section className="job-switcher" aria-label="Scenario jobs">
        <div className="job-rail" role="group" aria-label="Choose a job">
          {scenarios.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={item.id === selectedId}
              onClick={() => selectJob(item.id)}
            >
              {item.name}
            </button>
          ))}
        </div>

        {scenario && priced && (
          <article className="job-stage" aria-labelledby={`job-title-${scenario.id}`}>
            <div className="job-context">
              <div className="job-identity">
                <h2 className="job-name" id={`job-title-${scenario.id}`}>
                  {scenario.name}
                </h2>
                <p className="job-who">{scenario.who}</p>
                <p className="job-lesson">{scenario.lesson}</p>
              </div>
              <p className="job-truth">
                <span className="job-truth-row">
                  <span className="job-truth-label">Lowest modeled cloud offer</span>
                  <strong>{priced.cloud?.provider ?? 'No cloud offer'}</strong>
                  {priced.cloud && <span className="job-truth-detail">{priced.cloud.instance}</span>}
                </span>
                <span className="job-truth-row">
                  <span className="job-truth-label">Wire route</span>
                  {priced.wireOffer ? (
                    <>
                      <strong>{priced.wireOffer.vendor.name}</strong>
                      <span className="job-truth-detail">
                        {priced.wireOffer.vendor.platform} · {priced.wireOffer.rate.gbps}G
                      </span>
                    </>
                  ) : (
                    <strong>No priced wire offer</strong>
                  )}
                </span>
              </p>
            </div>

            <div
              className="job-stack"
              aria-hidden="true"
              data-inspecting={inspectLine ?? undefined}
              onMouseLeave={clearInspect}
            >
              {LINE_ORDER.map((key) => {
                const nano = priced.values[key];
                const share =
                  nano != null && priced.denominator > 0 ? nano / priced.denominator : 0;
                return (
                  <span
                    key={key}
                    className="job-stack-part"
                    data-line={key}
                    data-active={inspectLine === key ? '' : undefined}
                    style={{ width: `${share * 100}%` }}
                    onMouseEnter={() => setInspectLine(key)}
                  />
                );
              })}
            </div>

            <div className="job-bill">
              <dl className="job-receipt">
                {LINE_ORDER.map((key) => {
                  const nano = priced.values[key];
                  const amountText =
                    nano == null
                      ? '—'
                      : key === 'wire' && priced.wireOffer
                        ? formatCents(priced.wireOffer.monthlyCents)
                        : formatMonthly(nano);
                  const percentText =
                    nano == null || priced.denominator <= 0
                      ? '—'
                      : formatPercent(nano / priced.denominator);

                  return (
                    <div
                      key={key}
                      className="job-receipt-row"
                      data-line={key}
                      data-active={inspectLine === key ? '' : undefined}
                      tabIndex={0}
                      aria-label={`${LINE_LABELS[key]}: ${amountText}, ${percentText} ${totalShareLabel}`}
                      onMouseEnter={() => setInspectLine(key)}
                      onFocus={() => setInspectLine(key)}
                      onMouseLeave={clearInspect}
                      onBlur={clearInspect}
                    >
                      <dt>{LINE_LABELS[key]}</dt>
                      <dd>
                        <span className="job-receipt-amount">{amountText}</span>
                        <span className="job-receipt-percent">{percentText}</span>
                      </dd>
                    </div>
                  );
                })}
                <div className="job-receipt-row job-receipt-row-total">
                  <dt>Monthly total</dt>
                  <dd>
                    <span className="job-receipt-amount">{totalText}</span>
                    <span className="job-receipt-percent" aria-hidden="true" />
                  </dd>
                </div>
              </dl>

              {priced.total == null && (
                <p className="job-note">
                  {priced.cloud
                    ? 'No priced wire offer for this route'
                    : priced.wireOffer
                      ? 'No modeled cloud offer for this workload'
                      : 'No modeled cloud offer for this workload and no priced wire offer for this route'}
                  , so the combined monthly total is unavailable.
                </p>
              )}

              <button type="button" className="job-apply" onClick={() => onApply(scenario)}>
                Try this in the calculator
              </button>
              <p className="job-handoff-note">
                The calculator keeps the provider you already picked if it has an offer for this
                workload; this job&apos;s price uses the lowest modeled offer.
              </p>
            </div>

            <dl className="job-assumptions" aria-label="Workload and route basis">
              {assumptions.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>

            <p className="job-status" role="status" aria-live="polite">
              {scenario.name} selected: {totalText} a month, wire at{' '}
              {priced.wireOffer?.vendor.name ?? 'no offer'}.
            </p>
          </article>
        )}
      </section>

      <section className="glossary" aria-labelledby="glossary-title">
        <h2 id="glossary-title" tabIndex={-1}>What the terms mean</h2>
        <dl>
          {GLOSSARY.map(([term, definition]) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{definition}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
