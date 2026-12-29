import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import billRaw from '../data/bill.json';
import computeRaw from '../data/compute.json';
import opticalRaw from '../data/optical.json';
import scenariosRaw from '../data/scenarios.json';
import { compareWorkload } from '../lib/estimate';
import { centsToNano, formatCents, formatMonthly, formatPercent } from '../lib/money';
import {
  compareWire,
  DEFAULT_FIBER_PER_KM_CENTS,
  DEFAULT_TRANSPONDER_COST_CENTS,
} from '../lib/wire';
import type { BillExtras, ComputeSnapshot, OpticalVendor, Scenario } from '../types';
import { useAnimatedNumber } from './useAnimatedNumber';
import './cost-act.css';

const bill = billRaw as BillExtras;
const compute = computeRaw as ComputeSnapshot;
const vendors = opticalRaw as OpticalVendor[];
const scenarios = scenariosRaw as Scenario[];

const HOURS = 730;
const SERVERLESS = { requests: 5_000_000, durationMs: 200, memoryMb: 512 };

/** Display order, top of the stack to bottom: the biggest line sits on the base. */
type BandKey = 'compute' | 'storage' | 'egress' | 'functions' | 'postgres';

const BANDS: { key: BandKey; label: string; hue: string }[] = [
  { key: 'functions', label: 'Small on-demand jobs', hue: 'is-functions' },
  { key: 'storage', label: 'Disk storage', hue: 'is-storage' },
  { key: 'postgres', label: 'Database', hue: 'is-postgres' },
  { key: 'egress', label: 'Data sent out', hue: 'is-egress' },
  { key: 'compute', label: 'Server', hue: 'is-compute' },
];

function JobTotal({ nanoUsd }: { nanoUsd: number }) {
  const animated = useAnimatedNumber(nanoUsd);
  return <p className="cost-job-total">{formatMonthly(Math.round(animated))}</p>;
}

function JobSplitBar({ cloudShare }: { cloudShare: number }) {
  const cloudPct = useAnimatedNumber(cloudShare * 100);
  return (
    <div className="cost-job-bar" aria-hidden="true">
      <span className="cost-split-cloud" style={{ width: `${cloudPct}%` }} />
      <span className="cost-split-glass" style={{ width: `${100 - cloudPct}%` }} />
    </div>
  );
}

function BillKeyAmount({ nanoUsd }: { nanoUsd: number }) {
  const animated = useAnimatedNumber(nanoUsd);
  return <span className="cost-key-amount">{formatMonthly(Math.round(animated))}</span>;
}

function CostBand({
  hue,
  grow,
  active,
}: {
  hue: string;
  grow: number;
  active: boolean;
}) {
  const animatedGrow = useAnimatedNumber(grow);
  return (
    <span
      className={`cost-band ${hue}${active ? ' is-active' : ''}`}
      style={{ flexGrow: Math.max(animatedGrow, 1) }}
    />
  );
}

function Knob({
  id,
  label,
  value,
  unit,
  min,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  const fill = max > min ? ((value - min) / (max - min)) * 100 : 0;
  const animated = useAnimatedNumber(value);
  const shown = step >= 1 ? Math.round(animated) : animated;
  return (
    <div className="cost-knob">
      <label className="cost-knob-head" htmlFor={id}>
        <span className="cost-label">{label}</span>
        <span className="cost-knob-value">
          {shown.toLocaleString('en-US')}
          <i className={unit === 'GB' ? 'unit-case' : undefined}>{unit}</i>
        </span>
      </label>
      <input
        id={id}
        className="cost-range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--fill': `${fill}%` } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

export function CostAct() {
  const [vcpu, setVcpu] = useState(2);
  const [storageGb, setStorageGb] = useState(100);
  const [egressGb, setEgressGb] = useState(500);
  const [postgresGb, setPostgresGb] = useState(100);
  const [activeBand, setActiveBand] = useState<BandKey | null>(null);

  const offers = useMemo(
    () =>
      compareWorkload(compute, bill, {
        vcpu,
        memoryGb: vcpu * 4,
        hoursPerMonth: HOURS,
        storageGb,
        egressGb,
        serverless: SERVERLESS,
        postgres: { storageGb: postgresGb },
      }),
    [vcpu, storageGb, egressGb, postgresGb],
  );
  const cloud = offers[0] ?? null;

  // The route is fixed: it is the 500 km job the Light act measured, priced by the same model.
  const wire = useMemo(
    () =>
      compareWire(vendors, {
        distanceKm: 500,
        capacityGbps: 3200,
        protected: false,
        years: 3,
        transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
        fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
      }).find((offer) => offer.monthlyCents > 0) ?? null,
    [],
  );

  const values: Record<BandKey, number> = {
    compute: cloud?.computeNanoUsd ?? 0,
    storage: cloud?.storageNanoUsd ?? 0,
    egress: cloud?.egressNanoUsd ?? 0,
    functions: cloud?.serverlessNanoUsd ?? 0,
    postgres: cloud?.postgresNanoUsd ?? 0,
  };
  const cloudNano = cloud?.monthlyNanoUsd ?? 0;
  const glassNano = wire ? centsToNano(wire.monthlyCents) : 0;
  const totalNano = cloudNano + glassNano;
  const glassShare = totalNano > 0 ? glassNano / totalNano : 0;
  const animatedCloudNano = useAnimatedNumber(cloudNano);
  const animatedTotalNano = useAnimatedNumber(totalNano);
  const animatedGlassPct = useAnimatedNumber(glassShare * 100);

  const biggest = BANDS.reduce(
    (best, band) => (values[band.key] > values[best.key] ? band : best),
    BANDS[0]!,
  );

  const lineSentence: Record<BandKey, string> = {
    compute: `One instance that fits ${vcpu} vCPU and ${vcpu * 4} GB of memory, billed for ${HOURS} hours.`,
    storage: `${storageGb.toLocaleString('en-US')} GB of block storage, billed by the month.`,
    egress: `${egressGb.toLocaleString('en-US')} GB leaving for the internet, after the provider's free allowance.`,
    functions: '5M requests at 200 ms and 512 MB each, billed by the second.',
    postgres: `Managed Postgres: hourly compute plus ${postgresGb.toLocaleString('en-US')} GB stored.`,
  };

  const explain = activeBand
    ? `${lineSentence[activeBand]} ${formatMonthly(values[activeBand])} a month.`
    : `${biggest.label} is the largest line at ${formatMonthly(values[biggest.key])}, ${formatPercent(
        cloudNano > 0 ? values[biggest.key] / cloudNano : 0,
      )} of the cloud bill.`;

  // ── Three jobs, priced by the same two models ─────────────────────────────
  const jobs = useMemo(
    () =>
      scenarios.map((scenario) => {
        const jobCloud =
          compareWorkload(compute, bill, {
            vcpu: scenario.workload.vcpu,
            memoryGb: scenario.workload.vcpu * 4,
            hoursPerMonth: scenario.workload.hoursPerMonth,
            storageGb: scenario.workload.storageGb,
            egressGb: scenario.workload.egressGb,
            serverless: scenario.workload.serverless,
            postgres: { storageGb: scenario.workload.postgresGb },
          })[0] ?? null;
        const jobWire =
          compareWire(vendors, {
            ...scenario.wire,
            transponderCostCents: DEFAULT_TRANSPONDER_COST_CENTS,
            fiberPerKmMonthCents: DEFAULT_FIBER_PER_KM_CENTS,
          }).find((offer) => offer.monthlyCents > 0) ?? null;
        const cloudPart = jobCloud?.monthlyNanoUsd ?? 0;
        const glassPart = jobWire ? centsToNano(jobWire.monthlyCents) : 0;
        return {
          id: scenario.id,
          name: scenario.name,
          who: scenario.who,
          cloud: cloudPart,
          glass: glassPart,
          total: cloudPart + glassPart,
          cloudShare: cloudPart + glassPart > 0 ? cloudPart / (cloudPart + glassPart) : 0,
        };
      }),
    [],
  );

  return (
    <section id="exhibit-cost" className="cost" aria-labelledby="page-title">
      <div className="cost-inner page-inner">

        <div className="cost-split">
          <div className="cost-split-head">
            <div>
              <h3>Modeled monthly total</h3>
              <p className="cost-split-total">
                {formatMonthly(Math.round(animatedTotalNano))}
                <i>/mo</i>
              </p>
            </div>
            <p className="cost-split-lesson">
              Fiber is {formatPercent(animatedGlassPct / 100)} of this bill.
            </p>
          </div>

          <div
            className="cost-split-bar"
            role="img"
            aria-label={`Cloud ${formatMonthly(cloudNano)}, ${formatPercent(1 - glassShare)}. Fiber ${
              wire ? formatCents(wire.monthlyCents) : 'unavailable'
            }, ${formatPercent(glassShare)}.`}
          >
            <span className="cost-split-cloud" style={{ width: `${100 - animatedGlassPct}%` }} />
            <span className="cost-split-glass" style={{ width: `${animatedGlassPct}%` }} />
          </div>
          <div className="cost-split-legend">
            <span>
              <i className="cost-key-dot is-cloud" aria-hidden="true" />
              Cloud <b>{formatMonthly(Math.round(animatedCloudNano))}</b> · {formatPercent(1 - glassShare)}
            </span>
            <span>
              <i className="cost-key-dot is-glass" aria-hidden="true" />
              Private fiber <b>{wire ? formatCents(wire.monthlyCents) : '—'}</b> ·{' '}
              {formatPercent(glassShare)}
            </span>
          </div>
          <p className="cost-split-route">
            {wire ? (
              <>
                {wire.vendor.name} {wire.vendor.platform}
                {' · '}500 km · 3,200 Gb/s · 3 years · unprotected · {wire.rate.gbps}G × {wire.wavelengths}
              </>
            ) : (
              'No modeled fiber offer for this route.'
            )}
          </p>
        </div>

        <div className="cost-work">
          <div className="cost-knobs">
            <h3>Change the app</h3>
            <Knob id="cost-vcpu" label="Processor cores (vCPU)" value={vcpu} unit="cores" min={1} max={8} step={1} onChange={setVcpu} />
            <Knob
              id="cost-storage"
              label="Disk storage"
              value={storageGb}
              unit="GB"
              min={0}
              max={2000}
              step={50}
              onChange={setStorageGb}
            />
            <Knob
              id="cost-egress"
              label="Data sent out (egress)"
              value={egressGb}
              unit="GB"
              min={0}
              max={5000}
              step={100}
              onChange={setEgressGb}
            />
            <Knob
              id="cost-postgres"
              label="Database (Postgres)"
              value={postgresGb}
              unit="GB"
              min={0}
              max={1000}
              step={50}
              onChange={setPostgresGb}
            />
          </div>

          <div className="cost-bill">
            <div className="cost-bill-head">
              <div>
                <p className="cost-label">Cloud bill</p>
                <p className="cost-total">
                  {formatMonthly(Math.round(animatedCloudNano))}
                  <i>/mo</i>
                </p>
              </div>
              <p className="cost-provider">
                {cloud
                  ? <>Lowest modeled offer: <span>{cloud.provider} {cloud.instance}</span>, {cloud.region}.</>
                  : 'No modeled offer fits this app.'}
              </p>
            </div>

            <div className={`cost-bill-visual${activeBand ? ' is-focusing' : ''}`}>
              <div className="cost-stack" aria-hidden="true">
                {BANDS.map((band) => (
                  <CostBand
                    key={band.key}
                    hue={band.hue}
                    grow={values[band.key]}
                    active={activeBand === band.key}
                  />
                ))}
              </div>
              <ul className="cost-keys" aria-label="Cloud bill lines">
                {BANDS.map((band) => (
                  <li key={band.key} className="cost-key-wrap">
                    <button
                      type="button"
                      className={`cost-key${activeBand === band.key ? ' is-active' : ''}`}
                      onMouseEnter={() => setActiveBand(band.key)}
                      onMouseLeave={() => setActiveBand(null)}
                      onFocus={() => setActiveBand(band.key)}
                      onBlur={() => setActiveBand(null)}
                      aria-label={`${band.label}: ${formatMonthly(values[band.key])}, ${formatPercent(
                        cloudNano > 0 ? values[band.key] / cloudNano : 0,
                      )} of the cloud bill. ${lineSentence[band.key]}`}
                    >
                      <i className={`cost-key-dot ${band.hue}`} aria-hidden="true" />
                      <span className="cost-key-name">{band.label}</span>
                      <BillKeyAmount nanoUsd={values[band.key]} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <p className="cost-explain" aria-live="polite">{explain}</p>
          </div>
        </div>


        <details className="cost-examples">
          <summary>See the bill for three example businesses</summary>
        <div className="cost-jobs" role="list" aria-label="Three jobs, priced with the same models">
          {jobs.map((job) => (
            <article key={job.id} className="cost-job" role="listitem">
              <p className="cost-job-head">
                {job.name}
              </p>
              <p className="cost-job-who">{job.who}</p>
              <JobTotal nanoUsd={job.total} />
              <JobSplitBar cloudShare={job.cloudShare} />
              <p className="cost-job-meta">
                cloud {formatMonthly(job.cloud)} · fiber {formatMonthly(job.glass)}
              </p>
            </article>
          ))}
        </div>
        </details>

      </div>
    </section>
  );
}
