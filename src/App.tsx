import { useMemo, useState } from 'react';
import raw from './data/compute.json';
import { compareCompute } from './lib/estimate';
import { formatHourly, formatMonthly, formatPercent } from './lib/money';
import type { ComputeSnapshot, Provider } from './types';

const snapshot = raw as ComputeSnapshot;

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
  const [vcpu, setVcpu] = useState(2);
  const [hours, setHours] = useState(730);

  const offers = useMemo(() => {
    const shape = SHAPES.find((s) => s.vcpu === vcpu) ?? SHAPES[0];
    return compareCompute(snapshot, { ...shape, hoursPerMonth: Math.max(1, hours) });
  }, [vcpu, hours]);

  const cheapest = offers[0];
  const dearest = offers[offers.length - 1];
  const spread = cheapest && dearest ? dearest.monthlyNanoUsd - cheapest.monthlyNanoUsd : 0;
  const shape = SHAPES.find((s) => s.vcpu === vcpu) ?? SHAPES[0];

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="./">
            <Mark />
            <span>Cloudbench</span>
          </a>
          <span className="scope-label">Compute · {snapshot.regionLabel}</span>
          <span className="stamp">
            Snapshot <time dateTime={snapshot.retrievedAt}>{readOn}</time>
          </span>
        </div>
      </header>

      <main className="page">
        <header className="masthead">
          <p className="eyebrow">On-demand compute</p>
          <h1>The same box, three clouds.</h1>
          <p className="lede">
            One shape, priced from each provider's public list. Every cloud is quoted on the
            smallest instance that fits, so this compares the work, not the marketing name.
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
                      {formatHourly(offer.hourlyNanoUsd)}/hr × {hours} h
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

            <p className="basis">
              <strong>What's in this number.</strong> On-demand Linux compute only — no storage,
              egress, support or commitments. The next slices add storage, egress, managed Postgres,
              serverless and the network that connects them.
            </p>
          </section>
        </div>
      </main>
    </div>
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
