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
  const rowH = 40;
  const height = report.length * rowH + 52;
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
          <line x1={x(tick)} y1="20" x2={x(tick)} y2={height - 30} stroke={CHART.grid} strokeWidth="1" />
          <text className="chart-mono" x={x(tick)} y={height - 14} textAnchor="middle" fontSize="10" fill={CHART.muted}>
            {tick}
          </text>
        </g>
      ))}
      <text className="chart-mono" x={x(maxDb)} y={height - 2} textAnchor="end" fontSize="9.5" fill={CHART.muted} letterSpacing="0.06em">
        OSNR, dB
      </text>
      {/* The zone every channel has to stay out of, drawn before the bars. */}
      <rect x={left} y="20" width={x(requiredOsnrDb) - left} height={height - 50} fill={CHART.rustWash} fillOpacity="0.45" />
      <line
        x1={x(requiredOsnrDb)}
        y1="18"
        x2={x(requiredOsnrDb)}
        y2={height - 30}
        stroke={CHART.amber}
        strokeWidth="2"
        strokeDasharray="6 4"
        strokeLinecap="round"
      />
      <text
        className="chart-mono"
        x={x(requiredOsnrDb) + (x(requiredOsnrDb) > W - 140 ? -6 : 6)}
        y="13"
        textAnchor={x(requiredOsnrDb) > W - 140 ? 'end' : 'start'}
        fontSize="10"
        fontWeight="600"
        fill={CHART.amber}
        paintOrder="stroke"
        stroke={CHART.paper}
        strokeWidth="3.5"
        strokeLinejoin="round"
      >
        needs {requiredOsnrDb} dB
      </text>
      {report.map((line, row) => {
        const y = 26 + row * rowH;
        const ok = line.marginDb >= 0;
        const dots = readings.filter((r) => `${r.ne} ${r.port}` === line.channel);
        const endX = x(line.minOsnrDb);
        const maxDotX = dots.reduce((m, d) => Math.max(m, x(d.osnrDb)), left);
        const inside = ok && endX - left > 130;
        return (
          <g key={line.channel} opacity={traced && traced !== line.channel ? 0.4 : 1}>
            {row > 0 ? <line x1="0" x2={W - 10} y1={y - 8} y2={y - 8} stroke={CHART.grid} strokeWidth="1" strokeOpacity="0.7" /> : null}
            <text className="chart-mono" x="0" y={y + 11.5} fontSize="11" fill={CHART.ink} fontWeight="600">
              {line.channel}
            </text>
            <rect x={left} y={y} width={x(maxDb) - left} height="15" rx="7.5" fill={CHART.empty} />
            <rect
              x={left}
              y={y}
              width={Math.max(endX - left, 15)}
              height="15"
              rx="7.5"
              fill={ok ? CHART.navy : CHART.rust}
            />
            {dots.map((d) => (
              <circle key={`${d.file}-${d.line}`} cx={x(d.osnrDb)} cy={y + 7.5} r="4.5" fill={CHART.paper} stroke={CHART.ink} strokeWidth="1.5" />
            ))}
            <text
              className="chart-mono"
              x={inside ? left + 10 : Math.max(endX, maxDotX) + 10}
              y={y + 11.5}
              fontSize="11"
              fontWeight="600"
              fill={inside ? '#ffffff' : ok ? CHART.ink : CHART.rust}
            >
              {line.marginDb >= 0 ? '+' : ''}
              {line.marginDb} dB {ok ? 'margin' : 'failing'}
            </text>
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
            {/* The off-hours trough gives the workday bar something to sit in. */}
            <rect x={x(0)} y={y} width={x(24) - x(0)} height="22" rx="11" fill={CHART.empty} fillOpacity="0.6" />
            {spans.map(([a, b], i) => (
              <rect key={i} x={x(a!)} y={y} width={x(b!) - x(a!)} height="22" rx="11" fill={ZONE_COLORS[row % 2]} />
            ))}
          </g>
        );
      })}
      {pins.map((pin, i) => (
        <g key={pin.label}>
          <line x1={x(utcHour(pin.instant))} y1="10" x2={x(utcHour(pin.instant))} y2={base + 18} stroke={CHART.rust} strokeWidth="1.5" />
          <text
            className="chart-mono"
            x={x(utcHour(pin.instant)) + (x(utcHour(pin.instant)) > W - 150 ? -4 : 4)}
            y={base + 50 + (i % 2) * 12}
            textAnchor={x(utcHour(pin.instant)) > W - 150 ? 'end' : 'start'}
            fontSize="10"
            fill={CHART.rust}
            paintOrder="stroke"
            stroke={CHART.paper}
            strokeWidth="3"
            strokeLinejoin="round"
          >
            {pin.label}
          </text>
        </g>
      ))}
      <line x1={x(utcHour(now))} y1="6" x2={x(utcHour(now))} y2={base + 18} stroke={CHART.ink} strokeWidth="2.5" />
      <text
        className="chart-mono"
        x={x(utcHour(now))}
        y="6"
        textAnchor={x(utcHour(now)) > W - 40 ? 'end' : x(utcHour(now)) < 40 ? 'start' : 'middle'}
        fontSize="10"
        fill={CHART.ink}
        fontWeight="600"
        paintOrder="stroke"
        stroke={CHART.paper}
        strokeWidth="3.5"
        strokeLinejoin="round"
      >
        now
      </text>
      {people.map((person, row) => {
        const w = workdayUtc(now, person.zone);
        const y = 20 + row * 40;
        const spans =
          w.start < 0
            ? [[w.start + 24, 24], [0, w.end]]
            : w.end > 24
              ? [[w.start, 24], [0, w.end - 24]]
              : [[w.start, w.end]];
        const widest = spans.reduce((best, s) => (s[1]! - s[0]! > best[1]! - best[0]! ? s : best), spans[0]!);
        if (widest[1]! - widest[0]! < 3) return null;
        return (
          <text
            key={person.zone}
            className="chart-mono"
            x={(x(widest[0]!) + x(widest[1]!)) / 2}
            y={y + 15}
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fill={ON_ZONE[row % 2]}
            paintOrder="stroke"
            stroke={ZONE_COLORS[row % 2]}
            strokeWidth="4"
            strokeLinejoin="round"
          >
            at work
          </text>
        );
      })}
    </svg>
  );
}

/** "Mon 15:00" for the clock caption under the chart. */
export function clock(instant: string, zone: string): string {
  return `${weekdayIn(instant, zone).slice(0, 3)} ${localTime(instant, zone)}`;
}
