import opticalRaw from '../data/optical.json';
import { reachSteps } from '../lib/compare';
import { formatRate } from '../lib/joins';
import type { OpticalVendor } from '../types';

const vendors = opticalRaw as OpticalVendor[];
const ciena = vendors.find((v) => v.id === 'ciena')!;
const W = 320;
const H = 200;
const left = 52;
const bottom = 28;
const minKm = 50;
const maxKm = 5000;

const xScale = (d: number) =>
  left +
  ((Math.log10(Math.max(d, minKm)) - Math.log10(minKm)) / (Math.log10(maxKm) - Math.log10(minKm))) *
    (W - left - 8);
const yScale = (g: number) => 10 + (1 - g / 1700) * (H - bottom - 10);

function modeledReachAt(gbps: number): number {
  const match = [...ciena.rates].sort((a, b) => b.gbps - a.gbps).find((r) => r.gbps <= gbps);
  return match?.reachKm ?? ciena.rates[ciena.rates.length - 1]!.reachKm;
}

export function ExhibitReachChart({
  trialGbps,
  trialKm,
}: {
  trialGbps: number;
  trialKm: number;
}) {
  const modelKm = modeledReachAt(trialGbps);
  const delta = trialKm - modelKm;
  const sentence =
    delta >= 0
      ? `On one live network the trial reached ${trialKm.toLocaleString('en-US')} km at ${formatRate(trialGbps)}; the site's Ciena model plans ${modelKm.toLocaleString('en-US')} km at that rate—a ${Math.abs(delta).toLocaleString('en-US')} km difference on this planning chart.`
      : `The trial reported ${trialKm.toLocaleString('en-US')} km at ${formatRate(trialGbps)}, while the conservative model allows ${modelKm.toLocaleString('en-US')} km at that rate.`;

  const steps = reachSteps(ciena);
  const top = [...ciena.rates].sort((a, b) => b.gbps - a.gbps)[0]!;
  const pts: string[] = [`${xScale(minKm)},${yScale(top.gbps)}`];
  steps.forEach((step, index) => {
    pts.push(`${xScale(step.km)},${yScale(step.gbps)}`);
    const next = steps[index + 1];
    pts.push(`${xScale(step.km)},${yScale(next ? next.gbps : 0)}`);
  });

  return (
    <div className="crn-reach">
      <svg
        className="crn-reach-chart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Modeled Ciena reach versus ${formatRate(trialGbps)} at ${trialKm} km reported trial.`}
      >
        {[400, 800, 1200, 1600].map((g) => (
          <g key={g}>
            <line x1={left} y1={yScale(g)} x2={W - 4} y2={yScale(g)} stroke="#d4c9b4" strokeWidth="1" />
            <text x={left - 6} y={yScale(g) + 4} textAnchor="end" fontSize="10" fill="#6a6256">
              {formatRate(g)}
            </text>
          </g>
        ))}
        <polyline
          points={pts.join(' ')}
          fill="none"
          stroke="#0b3558"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <circle cx={xScale(trialKm)} cy={yScale(trialGbps)} r="5" fill="#b8782c" stroke="#14110d" strokeWidth="1.5" />
        <circle cx={xScale(modelKm)} cy={yScale(trialGbps)} r="4" fill="none" stroke="#0b3558" strokeWidth="1.5" strokeDasharray="3 2" />
      </svg>
      <p className="crn-reach-note">{sentence}</p>
    </div>
  );
}