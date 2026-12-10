import { reachSteps, topRates } from '../lib/compare';
import { formatRate } from '../lib/joins';
import type { OpticalVendor, OpticalVendorProfile } from '../types';
import { CHART } from './palette';
import './charts.css';

export const VENDOR_COLORS: Record<string, string> = {
  ciena: CHART.navy,
  nokia: CHART.amber,
  infinera: CHART.plum,
  huawei: CHART.rust,
  zte: CHART.teal,
  cisco: CHART.stone,
};

const W = 560;

/** Each platform's highest published rate for one beam of light, as bars. Ciena is outlined. */
export function SpeedBars({ profiles }: { profiles: OpticalVendorProfile[] }) {
  const rows = topRates(profiles);
  const max = Math.max(...rows.map((p) => p.maxGbps));
  const left = 96;
  const rowH = 38;
  return (
    <svg
      className="chart chart-bars"
      viewBox={`0 0 ${W} ${rows.length * rowH + 10}`}
      role="img"
      aria-label={`Highest published rate per beam: ${rows.map((p) => `${p.name} ${formatRate(p.maxGbps)}`).join(', ')}.`}
    >
      {rows.map((profile, i) => {
        const y = 6 + i * rowH;
        const w = ((W - left - 96) * profile.maxGbps) / max;
        return (
          <g key={profile.id}>
            <text x="0" y={y + 20} fontSize="15" fontWeight="700" fill={CHART.ink}>
              {profile.name}
            </text>
            <rect
              x={left}
              y={y + 4}
              width={w}
              height="22"
              rx="2"
              fill={VENDOR_COLORS[profile.id] ?? CHART.navy}
              stroke={profile.id === 'ciena' ? CHART.ink : 'none'}
              strokeWidth="2"
            />
            <text className="chart-mono" x={left + w + 10} y={y + 20} fontSize="13" fontWeight="600" fill={CHART.ink}>
              {formatRate(profile.maxGbps)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Rate against distance for the three vendors the cost model prices. Each line steps down as the route
 * gets longer. The ink line is the route you picked. Distance is drawn on a log scale so the short
 * routes are readable.
 */
export function ReachChart({ vendors, km }: { vendors: OpticalVendor[]; km: number }) {
  const H = 250;
  const left = 70;
  const bottom = 34;
  const minKm = 50;
  const maxKm = 5000;
  const x = (d: number) =>
    left + ((Math.log10(Math.max(d, minKm)) - Math.log10(minKm)) / (Math.log10(maxKm) - Math.log10(minKm))) * (W - left - 12);
  const y = (g: number) => 12 + (1 - g / 1700) * (H - bottom - 12);
  return (
    <svg
      className="chart chart-reach"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Rate against distance for ${vendors.map((v) => v.name).join(', ')}. Each line steps down as the route gets longer. A vertical line marks ${km.toLocaleString('en-US')} km.`}
    >
      {[400, 800, 1200, 1600].map((g) => (
        <g key={g}>
          <line x1={left} y1={y(g)} x2={W - 8} y2={y(g)} stroke={CHART.grid} strokeWidth="1" />
          <text className="chart-mono" x={left - 8} y={y(g) + 4} textAnchor="end" fontSize="11" fill={CHART.muted}>
            {formatRate(g)}
          </text>
        </g>
      ))}
      {[100, 300, 1000, 3000].map((d) => (
        <g key={d}>
          <line x1={x(d)} y1="10" x2={x(d)} y2={H - bottom} stroke={CHART.grid} strokeWidth="1" />
          <text className="chart-mono" x={x(d)} y={H - 12} textAnchor="middle" fontSize="11" fill={CHART.muted}>
            {d.toLocaleString('en-US')} km
          </text>
        </g>
      ))}
      {vendors.map((vendor, i) => {
        const steps = reachSteps(vendor);
        const top = [...vendor.rates].sort((a, b) => b.gbps - a.gbps)[0]!;
        const pts: string[] = [`${x(minKm)},${y(top.gbps)}`];
        steps.forEach((step, index) => {
          pts.push(`${x(step.km)},${y(step.gbps)}`);
          const next = steps[index + 1];
          pts.push(`${x(step.km)},${y(next ? next.gbps : 0)}`);
        });
        return (
          <polyline
            key={vendor.id}
            points={pts.join(' ')}
            fill="none"
            stroke={VENDOR_COLORS[vendor.id] ?? CHART.ink}
            strokeWidth={vendor.id === 'ciena' ? 4 : 3}
            strokeLinejoin="round"
            strokeDasharray={i === 2 ? '10 5' : i === 1 ? '3 3' : undefined}
            transform={`translate(0 ${(i - 1) * 3})`}
          />
        );
      })}
      <line x1={x(km)} y1="6" x2={x(km)} y2={H - bottom} stroke={CHART.ink} strokeWidth="2" />
    </svg>
  );
}
