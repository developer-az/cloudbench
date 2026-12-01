import { centsToNano, formatCents, formatMonthly, formatPercent } from '../lib/money';
import { compareWorkload } from '../lib/estimate';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type { BillExtras, ComputeSnapshot, OpticalVendor, Scenario } from '../types';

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
  return (
    <>
      <header className="masthead tool-masthead">
        <h1>Three jobs, three bills.</h1>
        <p className="lede">
          A software team, a film studio, and a bank all need to move data. See what they would pay
          for the cloud and the fiber link, then open an example to try your own numbers.
        </p>
      </header>

      <div className="scenarios">
        {scenarios.map((scenario) => {
          const offers = compareWorkload(compute, bill, {
            vcpu: scenario.workload.vcpu,
            memoryGb: scenario.workload.vcpu * 4,
            hoursPerMonth: scenario.workload.hoursPerMonth,
            storageGb: scenario.workload.storageGb,
            egressGb: scenario.workload.egressGb,
            serverless: scenario.workload.serverless,
            postgres: { storageGb: scenario.workload.postgresGb },
          });
          const cloud = offers[0]?.monthlyNanoUsd ?? 0;
          const wireOffers = compareWire(vendors, {
            ...scenario.wire,
            transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
            fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
          });
          const wireCents = wireOffers[0]?.monthlyCents ?? 0;
          const wire = centsToNano(wireCents);
          const total = cloud + wire;
          const share = total > 0 ? wire / total : 0;

          return (
            <article className="scenario" key={scenario.id}>
              <div className="scenario-story">
                <h2 className="scenario-name">{scenario.name}</h2>
                <p className="scenario-meta">
                  {scenario.wire.distanceKm.toLocaleString('en-US')} km ·{' '}
                  {scenario.wire.capacityGbps / 1000} Tb/s · {scenario.workload.vcpu} vCPU
                  {scenario.wire.protected ? ' · Backup equipment' : ''}
                </p>
                <p className="scenario-who">{scenario.who}</p>
                <p className="scenario-lesson">{scenario.lesson}</p>
              </div>

              <div className="scenario-bill">
              <dl className="scenario-costs">
                <div>
                  <dt>Cloud</dt>
                  <dd>{formatMonthly(cloud)}</dd>
                </div>
                <div>
                  <dt>Fiber route</dt>
                  <dd>{formatCents(wireCents)}</dd>
                </div>
                <div className="scenario-total">
                  <dt>Monthly total</dt>
                  <dd>{formatMonthly(total)}</dd>
                </div>
              </dl>

              <p className="scenario-share">
                The fiber route is {formatPercent(share)} of this bill.
              </p>
              <div className="scenario-share-track" aria-hidden="true">
                <span style={{ width: `${share * 100}%` }} />
              </div>
              </div>

              <button type="button" className="scenario-button" onClick={() => onApply(scenario)}>
                Try this in the calculator
              </button>
            </article>
          );
        })}
      </div>

      <section className="glossary" aria-labelledby="glossary-title">
        <h2 id="glossary-title">What the terms mean</h2>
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
