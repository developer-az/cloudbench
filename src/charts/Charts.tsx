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

/**
 * A UTC day with each engineer's 9-to-5 workday on it, so you can see how little the two overlap.
 * Drawn at phone width, with names above their bars, so the words stay readable on a small screen.
 */
export function TimeZones({ people, pin }: {
  people: { name: string; city: string; zone: string }[];
  pin: { label: string; instant: string };
}) {
  const W = 350;
  const ROW = 54;
  const x = (hour: number) => (hour / 24) * W;
  const base = 26 + people.length * ROW;
  const at = new Date(pin.instant);
  const pinX = x(at.getUTCHours() + at.getUTCMinutes() / 60);
  const works = people.map((person) => {
    const { start, end } = workdayUtc(pin.instant, person.zone);
    return { ...person, start, end };
  });
  const hours = (value: number) => ((value + 24) % 24).toFixed(1);
  return (
    <svg
      className="chart chart-zones"
      viewBox={`0 0 ${W} ${base + 42}`}
      role="img"
      aria-label={`The two workdays on a UTC clock: ${works
        .map((p) => `${p.name} in ${p.city} works ${hours(p.start)} to ${hours(p.end)} UTC`)
        .join('; ')}. ${pin.label} is marked.`}
    >
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h)} y1="26" x2={x(h)} y2={base} stroke={CHART.grid} strokeWidth="1" />
          <text className="chart-mono" x={x(h)} y={base + 18} fontSize="13" fill={CHART.muted}
            textAnchor={h === 24 ? 'end' : h === 0 ? 'start' : 'middle'}>
            {String(h % 24).padStart(2, '0')}:00
          </text>
        </g>
      ))}
      {works.map((person, row) => {
        const y = 26 + row * ROW;
        const parts = person.start < 0 ? [[person.start + 24, 24], [0, person.end]]
          : person.end > 24 ? [[person.start, 24], [0, person.end - 24]] : [[person.start, person.end]];
        return (
          <g key={person.zone}>
            <text x="0" y={y + 16} fontSize="14" fontWeight="700" fill={CHART.ink} paintOrder="stroke" stroke={CHART.paper} strokeWidth="4">
              {person.name}, {person.city}, at work
            </text>
            <rect x="0" y={y + 24} width={W} height="20" rx="10" fill={CHART.empty} fillOpacity="0.6" />
            {parts.map(([a, b], i) => (
              <rect key={i} x={x(a!)} y={y + 24} width={x(b!) - x(a!)} height="20" rx="10" fill={ZONE_COLORS[row % 2]} />
            ))}
          </g>
        );
      })}
      {works.map((person, row) => (
        <line key={person.zone} x1={pinX} y1={26 + row * ROW + 21} x2={pinX} y2={26 + row * ROW + 47} stroke={CHART.rust} strokeWidth="3" />
      ))}
      <text x="0" y={base + 36} fontSize="13" fill={CHART.muted}>Hours in UTC</text>
      <line x1={pinX} y1="18" x2={pinX} y2="26" stroke={CHART.rust} strokeWidth="3" />
      <text x={pinX} y="14" fontSize="13" fontWeight="700" fill={CHART.rust}
        textAnchor={pinX > W * .7 ? 'end' : pinX < W * .3 ? 'start' : 'middle'}>
        {pin.label} · now
      </text>
    </svg>
  );
}

/** "Mon 15:00" for the clock caption under the chart. */
export function clock(instant: string, zone: string): string {
  return `${weekdayIn(instant, zone).slice(0, 3)} ${localTime(instant, zone)}`;
}
