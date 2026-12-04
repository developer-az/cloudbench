import { localTime, weekdayIn, workdayUtc } from '../../lib/handoff';
import type { ChannelLine, Reading } from '../../lib/pipeline';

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
  const left = 96;
  const maxDb = 30;
  const x = (db: number) => left + (Math.max(0, Math.min(db, maxDb)) / maxDb) * (W - left - 10);
  const rowH = 44;
  const height = report.length * rowH + 44;
  return (
    <svg
      className="learn-margin"
      viewBox={`0 0 ${W} ${height}`}
      role="img"
      aria-label={`OSNR by channel against the ${requiredOsnrDb} dB each channel needs: ${report.map((c) => `${c.channel} weakest ${c.minOsnrDb} dB, margin ${c.marginDb} dB`).join('; ')}.`}
    >
      {[0, 10, 20, 30].map((tick) => (
        <g key={tick}>
          <line x1={x(tick)} y1="6" x2={x(tick)} y2={height - 26} stroke="#2d5476" strokeWidth="1" />
          <text x={x(tick)} y={height - 10} textAnchor="middle" fontSize="10" fill="#b9d6ee">{tick} dB</text>
        </g>
      ))}
      <line x1={x(requiredOsnrDb)} y1="2" x2={x(requiredOsnrDb)} y2={height - 26} stroke="#ffd37a" strokeWidth="2" strokeDasharray="5 4" />
      <text x={x(requiredOsnrDb) + 4} y="12" fontSize="10" fill="#ffd37a">needs {requiredOsnrDb} dB</text>
      {report.map((line, row) => {
        const y = 22 + row * rowH;
        const ok = line.marginDb >= 0;
        const dots = readings.filter((r) => `${r.ne} ${r.port}` === line.channel);
        return (
          <g key={line.channel} opacity={traced && traced !== line.channel ? 0.45 : 1}>
            <text x="0" y={y + 16} fontSize="11" fill="#ffffff" fontWeight="700">{line.channel}</text>
            <rect x={left} y={y + 4} width={Math.max(x(line.minOsnrDb) - left, 1)} height="16" rx="3" fill={ok ? '#8be0a4' : '#ff9b8e'} />
            <text x={Math.max(x(line.minOsnrDb), left) + 6} y={y + 17} fontSize="11" fontWeight="700" fill="#ffffff">
              {line.marginDb >= 0 ? '+' : ''}{line.marginDb} dB {ok ? 'margin' : 'FAILING'}
            </text>
            {dots.map((d) => (
              <circle key={d.id} cx={x(d.osnrDb)} cy={y + 30} r="4" fill="#ffffff" stroke="#0b2945" strokeWidth="1.5" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

const ZONE_COLORS = ['#92d8ff', '#ffd37a'];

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
  return (
    <svg
      className="learn-zones"
      viewBox={`0 0 ${W} ${people.length * 40 + 70}`}
      role="img"
      aria-label={`The two workdays on a UTC clock: ${people
        .map((p) => { const w = workdayUtc(now, p.zone); return `${p.name} in ${p.city} works ${((w.start + 24) % 24).toFixed(1)} to ${((w.end + 24) % 24).toFixed(1)} UTC`; })
        .join('; ')}.`}
    >
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h)} y1="14" x2={x(h)} y2={people.length * 40 + 18} stroke="#2d5476" strokeWidth="1" />
          <text x={x(h)} y={people.length * 40 + 32} textAnchor="middle" fontSize="10" fill="#b9d6ee">{String(h % 24).padStart(2, '0')}:00 UTC</text>
        </g>
      ))}
      {people.map((person, row) => {
        const w = workdayUtc(now, person.zone);
        const y = 20 + row * 40;
        const spans = w.start < 0 ? [[w.start + 24, 24], [0, w.end]] : w.end > 24 ? [[w.start, 24], [0, w.end - 24]] : [[w.start, w.end]];
        return (
          <g key={person.zone}>
            <text x="0" y={y + 14} fontSize="11" fill="#ffffff" fontWeight="700">{person.name}</text>
            <text x="0" y={y + 27} fontSize="10" fill="#b9d6ee">{person.city}</text>
            {spans.map(([a, b], i) => (
              <rect key={i} x={x(a!)} y={y} width={x(b!) - x(a!)} height="22" rx="3" fill={ZONE_COLORS[row % 2]} />
            ))}
            <text x={x(spans[0]![0]!) + 5} y={y + 15} fontSize="10" fontWeight="700" fill="#0b2945">at work</text>
          </g>
        );
      })}
      {pins.map((pin, i) => (
        <g key={pin.label}>
          <line x1={x(utcHour(pin.instant))} y1="10" x2={x(utcHour(pin.instant))} y2={people.length * 40 + 18} stroke="#ff9b8e" strokeWidth="2" />
          <text x={x(utcHour(pin.instant)) + 3} y={people.length * 40 + 46 + (i % 2) * 11} fontSize="10" fill="#ffb9ae">{pin.label}</text>
        </g>
      ))}
      <line x1={x(utcHour(now))} y1="6" x2={x(utcHour(now))} y2={people.length * 40 + 18} stroke="#ffffff" strokeWidth="2.5" />
      <text x={x(utcHour(now))} y="5" textAnchor="middle" fontSize="10" fill="#ffffff" fontWeight="700">now</text>
    </svg>
  );
}

/** "Mon 15:00" for the clock caption under the chart. */
export function clock(instant: string, zone: string): string {
  return `${weekdayIn(instant, zone).slice(0, 3)} ${localTime(instant, zone)}`;
}
