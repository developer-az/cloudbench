import { localTime, weekdayIn, workdayUtc } from '../lib/handoff';
import type { ChannelLine, Reading } from '../lib/pipeline';
import { CHART } from './palette';
import './charts.css';

/**
 * OSNR for each channel: every reading as a dot, the weakest reading as a bar, and the OSNR the
 * channel needs as a line. A bar that stops short of the line is a failing channel.
 */
export function MarginChart({
  report,
  readings,
  requiredOsnrDb,
  traced,
}: {
  report: ChannelLine[];
  readings: Reading[];
  requiredOsnrDb: number;
  traced?: string | null;
}) {
  const W = 520;
  const left = 104;
  const maxDb = 30;
  const x = (db: number) => left + (Math.max(0, Math.min(db, maxDb)) / maxDb) * (W - left - 10);
  const rowH = 46;
  const height = report.length * rowH + 48;
  return (
    <svg
      className="chart chart-margin"
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={`OSNR by channel against the ${requiredOsnrDb} dB each channel needs: ${report
        .map((c) => `${c.channel} weakest ${c.minOsnrDb} dB, margin ${c.marginDb} dB`)
        .join('; ')}.`}
    >
      {[0, 10, 20, 30].map((tick) => (
        <g key={tick}>
          <line x1={x(tick)} y1="18" x2={x(tick)} y2={height - 26} stroke={CHART.grid} strokeWidth="1" />
          <text className="chart-mono" x={x(tick)} y={height - 10} textAnchor="middle" fontSize="10" fill={CHART.muted}>
            {tick} dB
          </text>
        </g>
      ))}
      <line
        x1={x(requiredOsnrDb)}
        y1="16"
        x2={x(requiredOsnrDb)}
        y2={height - 26}
        stroke={CHART.amber}
        strokeWidth="2"
        strokeDasharray="5 4"
      />
      <text className="chart-mono" x={x(requiredOsnrDb) + 5} y="12" fontSize="10" fill={CHART.amber}>
        needs {requiredOsnrDb} dB
      </text>
      {report.map((line, row) => {
        const y = 24 + row * rowH;
        const ok = line.marginDb >= 0;
        const dots = readings.filter((r) => `${r.ne} ${r.port}` === line.channel);
        return (
          <g key={line.channel} opacity={traced && traced !== line.channel ? 0.4 : 1}>
            <text className="chart-mono" x="0" y={y + 16} fontSize="11" fill={CHART.ink} fontWeight="600">
              {line.channel}
            </text>
            <rect
              x={left}
              y={y + 4}
              width={Math.max(x(line.minOsnrDb) - left, 1)}
              height="16"
              rx="2"
              fill={ok ? CHART.navy : CHART.rust}
            />
            <text
              className="chart-mono"
              x={Math.max(x(line.minOsnrDb), left) + 6}
              y={y + 16.5}
              fontSize="11"
              fontWeight="600"
              fill={ok ? CHART.ink : CHART.rust}
            >
              {line.marginDb >= 0 ? '+' : ''}
              {line.marginDb} dB {ok ? 'margin' : 'failing'}
            </text>
            {dots.map((d) => (
              <circle key={`${d.file}-${d.line}`} cx={x(d.osnrDb)} cy={y + 31} r="4" fill={CHART.paper} stroke={CHART.ink} strokeWidth="1.5" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

const ZONE_COLORS = [CHART.navy, CHART.amber];
const ON_ZONE = ['#ffffff', CHART.ink];

/**
 * A UTC day with each engineer's 9-to-5 workday on it, so you can see how little the two overlap.
 * Pins mark what happened by the current step, at the instants the story gives.
 */
export function TimeZones({
  people,
  now,
  pins,
}: {
  people: { name: string; city: string; zone: string }[];
  now: string;
  pins: { label: string; instant: string }[];
}) {
  const W = 520;
  const left = 96;
  const x = (hour: number) => left + (hour / 24) * (W - left - 8);
  const utcHour = (instant: string) => {
    const d = new Date(instant);
    return d.getUTCHours() + d.getUTCMinutes() / 60;
  };
  const base = people.length * 40;
  return (
    <svg
      className="chart chart-zones"
      viewBox={`0 0 ${W} ${base + 74}`}
      role="img"
      aria-label={`The two workdays on a UTC clock: ${people
        .map((p) => {
          const w = workdayUtc(now, p.zone);
          return `${p.name} in ${p.city} works ${((w.start + 24) % 24).toFixed(1)} to ${((w.end + 24) % 24).toFixed(1)} UTC`;
        })
        .join('; ')}.`}
    >
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h)} y1="14" x2={x(h)} y2={base + 18} stroke={CHART.grid} strokeWidth="1" />
          <text
            className="chart-mono"
            x={x(h)}
            y={base + 32}
            textAnchor={h === 24 ? 'end' : h === 0 ? 'start' : 'middle'}
            fontSize="10"
            fill={CHART.muted}
          >
            {String(h % 24).padStart(2, '0')}:00 UTC
          </text>
        </g>
      ))}
      {people.map((person, row) => {
        const w = workdayUtc(now, person.zone);
        const y = 20 + row * 40;
        const spans =
          w.start < 0
            ? [[w.start + 24, 24], [0, w.end]]
            : w.end > 24
              ? [[w.start, 24], [0, w.end - 24]]
              : [[w.start, w.end]];
        return (
          <g key={person.zone}>
            <text x="0" y={y + 12} fontSize="12" fill={CHART.ink} fontWeight="700">
              {person.name}
            </text>
            <text className="chart-mono" x="0" y={y + 25} fontSize="9.5" fill={CHART.muted}>
              {person.city}
            </text>
            {spans.map(([a, b], i) => (
              <rect key={i} x={x(a!)} y={y} width={x(b!) - x(a!)} height="22" rx="2" fill={ZONE_COLORS[row % 2]} />
            ))}
            <text className="chart-mono" x={x(spans[0]![0]!) + 6} y={y + 15} fontSize="10" fontWeight="600" fill={ON_ZONE[row % 2]}>
              at work
            </text>
          </g>
        );
      })}
      {pins.map((pin, i) => (
        <g key={pin.label}>
          <line x1={x(utcHour(pin.instant))} y1="10" x2={x(utcHour(pin.instant))} y2={base + 18} stroke={CHART.rust} strokeWidth="1.5" />
          <text className="chart-mono" x={x(utcHour(pin.instant)) + 3} y={base + 50 + (i % 2) * 12} fontSize="10" fill={CHART.rust}>
            {pin.label}
          </text>
        </g>
      ))}
      <line x1={x(utcHour(now))} y1="6" x2={x(utcHour(now))} y2={base + 18} stroke={CHART.ink} strokeWidth="2.5" />
      <text className="chart-mono" x={x(utcHour(now))} y="6" textAnchor="middle" fontSize="10" fill={CHART.ink} fontWeight="600">
        now
      </text>
    </svg>
  );
}

/** "Mon 15:00" for the clock caption under the chart. */
export function clock(instant: string, zone: string): string {
  return `${weekdayIn(instant, zone).slice(0, 3)} ${localTime(instant, zone)}`;
}
