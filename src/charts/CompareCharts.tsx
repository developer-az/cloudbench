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
  const top = Math.ceil(max / 400) * 400;
  const left = 190;
  const right = 70;
  const rowH = 40;
  const topPad = 26;
  const ticks = Array.from({ length: top / 400 + 1 }, (_, i) => i * 400);
  return (
    <svg
      className="chart chart-bars"
      viewBox={`0 0 ${W} ${topPad + rows.length * rowH + 8}`}
      role="img"
      aria-label={`Highest published rate per beam: ${rows.map((p) => `${p.name} ${formatRate(p.maxGbps)}`).join(', ')}.`}
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={left + ((W - left - right) * tick) / top}
            x2={left + ((W - left - right) * tick) / top}
            y1={topPad - 6}
            y2={topPad + rows.length * rowH - 6}
            stroke={CHART.grid}
            strokeWidth="1"
            strokeOpacity={tick === 0 ? 0.9 : 0.5}
          />
          <text
            className="chart-mono"
            x={left + ((W - left - right) * tick) / top}
            y={topPad - 10}
            textAnchor={tick === 0 ? 'start' : 'middle'}
            fontSize="9.5"
            fill={CHART.muted}
          >
            {tick === 0 ? '0' : formatRate(tick)}
          </text>
        </g>
      ))}
      {rows.map((profile, i) => {
        const y = topPad + i * rowH;
        const w = Math.max(((W - left - right) * profile.maxGbps) / top, 2);
        const lead = profile.id === 'ciena';
        return (
          <g key={profile.id}>
            {i > 0 ? <line x1="0" x2={W} y1={y - 8} y2={y - 8} stroke={CHART.grid} strokeWidth="1" strokeOpacity="0.55" /> : null}
            <text x="0" y={y + 10} fontSize="14" fontWeight={lead ? 800 : 700} fill={CHART.ink}>
              {profile.name}
            </text>
            <text className="chart-mono" x="0" y={y + 23} fontSize="9.5" fill={CHART.muted}>
              {profile.platform}
            </text>
            <rect
              x={left}
              y={y}
              width={w}
              height="20"
              rx="4"
              fill={VENDOR_COLORS[profile.id] ?? CHART.navy}
              stroke={lead ? CHART.ink : 'none'}
              strokeOpacity={lead ? 0.55 : 1}
              strokeWidth="1.5"
            />
            <text className="chart-mono" x={left + w + 9} y={y + 14} fontSize="12.5" fontWeight="600" fill={CHART.ink}>
              {formatRate(profile.maxGbps)}
            </text>
          </g>
        );
      })}
      <text className="chart-mono" x="0" y={topPad + rows.length * rowH + 6} fontSize="9.5" fill={CHART.muted}>
        one beam, published tops
      </text>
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
      <text className="chart-mono" x={left} y={H - 1} fontSize="9.5" fill={CHART.muted} letterSpacing="0.06em">
        route length, log scale
      </text>
      {vendors.map((vendor, i) => {
        const steps = reachSteps(vendor);
        const top = [...vendor.rates].sort((a, b) => b.gbps - a.gbps)[0]!;
        const pts: string[] = [`${x(minKm)},${y(top.gbps)}`];
        const dots: { cx: number; cy: number }[] = [];
        steps.forEach((step, index) => {
          pts.push(`${x(step.km)},${y(step.gbps)}`);
          const next = steps[index + 1];
          pts.push(`${x(step.km)},${y(next ? next.gbps : 0)}`);
          dots.push({ cx: x(step.km), cy: y(step.gbps) });
        });
        const color = VENDOR_COLORS[vendor.id] ?? CHART.ink;
        return (
          <g key={vendor.id}>
            <polyline
              points={pts.join(' ')}
              fill="none"
              stroke={CHART.paper}
              strokeWidth={i === 0 ? 7 : 5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              transform={`translate(0 ${(i - 1) * 3})`}
            />
            <polyline
              points={pts.join(' ')}
              fill="none"
              stroke={color}
              strokeWidth={vendor.id === 'ciena' ? 3.5 : 2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={vendor.id === 'infinera' ? '10 5' : vendor.id === 'nokia' ? '3 3' : undefined}
              transform={`translate(0 ${(i - 1) * 3})`}
            />
            {dots.map((dot, index) => (
              <circle
                key={index}
                cx={dot.cx}
                cy={dot.cy + (i - 1) * 3}
                r="3"
                fill={CHART.paper}
                stroke={color}
                strokeWidth="2"
              />
            ))}
          </g>
        );
      })}
      <line x1={x(km)} y1="6" x2={x(km)} y2={H - bottom} stroke={CHART.ink} strokeWidth="2" />
      <text
        className="chart-mono"
        x={x(km) + (x(km) > W - 130 ? -6 : 6)}
        y="14"
        textAnchor={x(km) > W - 130 ? 'end' : 'start'}
        fontSize="10.5"
        fontWeight="600"
        fill={CHART.ink}
        paintOrder="stroke"
        stroke={CHART.paper}
        strokeWidth="3.5"
        strokeLinejoin="round"
      >
        {km.toLocaleString('en-US')} km
      </text>
    </svg>
  );
}
