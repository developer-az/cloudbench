import opticalRaw from '../data/optical.json';
import { reachSteps } from '../lib/compare';
import { formatRate } from '../lib/joins';
import type { OpticalVendor } from '../types';

const vendors = opticalRaw as OpticalVendor[];
const ciena = vendors.find((v) => v.id === 'ciena')!;
const minKm = 50;
const KM_TICKS = [100, 1000, 10000];

function modeledReachAt(gbps: number): number {
  const match = [...ciena.rates].sort((a, b) => b.gbps - a.gbps).find((r) => r.gbps <= gbps);
  return match?.reachKm ?? ciena.rates[ciena.rates.length - 1]!.reachKm;
}

const km = (value: number) => `${value.toLocaleString('en-US')} km`;

/**
 * Ciena's modeled rate-versus-reach steps with one reported point on top. `claimant` names whose point it
 * is: a trial by default, or a vendor whose published reach is drawn against Ciena's planning model.
 */
export function ExhibitReachChart({
  trialGbps,
  trialKm,
  claimant,
  compact = false,
}: {
  trialGbps: number;
  trialKm: number;
  claimant?: string;
  compact?: boolean;
}) {
  const W = compact ? 120 : 320;
  const H = compact ? 64 : 210;
  const left = compact ? 4 : 52;
  const bottom = compact ? 6 : 34;
  const top = compact ? 6 : 12;
  // A transoceanic trial outruns the terrestrial axis, so the axis grows to keep the point on the chart.
  const maxKm = Math.max(5000, niceCeil(trialKm * 1.15));
  const xScale = (d: number) =>
    left +
    ((Math.log10(Math.min(Math.max(d, minKm), maxKm)) - Math.log10(minKm)) / (Math.log10(maxKm) - Math.log10(minKm))) *
      (W - left - 8);
  const yScale = (g: number) => top + (1 - g / 1700) * (H - bottom - top);

  const modelKm = modeledReachAt(trialGbps);
  const delta = trialKm - modelKm;
  const rate = formatRate(trialGbps);
  const sentence = claimant
    ? `${claimant} lists ${km(trialKm)} at ${rate}; the site's Ciena model plans ${km(modelKm)} at that rate. A vendor-published figure, not an independent trial.`
    : delta >= 0
      ? `On one live network the trial reached ${km(trialKm)} at ${rate}; the site's Ciena model plans ${km(modelKm)} at that rate—a ${km(Math.abs(delta))} difference on this planning chart.`
      : `The trial reported ${km(trialKm)} at ${rate}, while the conservative model allows ${km(modelKm)} at that rate.`;
  const pointName = claimant ? `${claimant} claim` : 'Reported trial';

  const steps = reachSteps(ciena);
  const fastest = [...ciena.rates].sort((a, b) => b.gbps - a.gbps)[0]!;
  const pts: string[] = [`${xScale(minKm)},${yScale(fastest.gbps)}`];
  steps.forEach((step, index) => {
    pts.push(`${xScale(step.km)},${yScale(step.gbps)}`);
    const next = steps[index + 1];
    pts.push(`${xScale(step.km)},${yScale(next ? next.gbps : 0)}`);
  });

  const trialX = xScale(trialKm);
  const trialY = yScale(trialGbps);
  const labelAnchor = trialX > W * 0.62 ? 'end' : 'start';

  if (compact) {
    return (
      <svg className="nv-thumb-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <line x1={left} y1={H - bottom} x2={W - 4} y2={H - bottom} stroke="#d4c9b4" strokeWidth="1" />
        <polyline points={pts.join(' ')} fill="none" stroke="#0b3558" strokeWidth="2" strokeLinejoin="round" />
        <circle cx={trialX} cy={trialY} r="4" fill="#b8782c" stroke="#14110d" strokeWidth="1" />
      </svg>
    );
  }

  return (
    <div className="crn-reach">
      <svg
        className="crn-reach-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Modeled Ciena reach steps versus the ${pointName.toLowerCase()} of ${rate} at ${km(trialKm)}; the model plans ${km(modelKm)} at that rate.`}
      >
        {[400, 800, 1200, 1600].map((g) => (
          <g key={g}>
            <line x1={left} y1={yScale(g)} x2={W - 4} y2={yScale(g)} stroke="#d4c9b4" strokeWidth="1" />
            <text x={left - 6} y={yScale(g) + 4} textAnchor="end" fontSize="10" fill="#6a6256">
              {formatRate(g)}
            </text>
          </g>
        ))}
        {KM_TICKS.filter((tick) => tick <= maxKm).map((tick) => (
          <text
            key={tick}
            x={xScale(tick)}
            y={H - bottom + 16}
            textAnchor="middle"
            fontSize="10"
            fill="#6a6256"
          >
            {km(tick)}
          </text>
        ))}
        <polyline
          points={pts.join(' ')}
          fill="none"
          stroke="#0b3558"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <text x={left + 4} y={yScale(fastest.gbps) - 5} fontSize="10" fill="#0b3558">
          Ciena model
        </text>
        <circle cx={xScale(modelKm)} cy={trialY} r="4" fill="none" stroke="#0b3558" strokeWidth="1.5" strokeDasharray="3 2" />
        <circle cx={trialX} cy={trialY} r="5" fill="#b8782c" stroke="#14110d" strokeWidth="1.5" />
        <text
          x={labelAnchor === 'end' ? trialX - 8 : trialX + 8}
          y={trialY - 9}
          textAnchor={labelAnchor}
          fontSize="10"
          fontWeight="600"
          fill="#14110d"
        >
          {pointName}
        </text>
      </svg>
      <p className="crn-reach-note">{sentence}</p>
    </div>
  );
}

function niceCeil(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const steps = [1, 2, 5, 10];
  const step = steps.find((s) => s * magnitude >= value) ?? 10;
  return step * magnitude;
}
