import { commonFree, longestRun, slotRange, type Lightpath, type Network } from '../lib/rwa';
import { CHART, PATH_COLORS } from './palette';
import './charts.css';

const CELL = 15;
const LABEL = 74;
const ROW = 24;

/**
 * Spectrum drawn as a row of 50 GHz slots for each span of a route. Soft taupe slots are in use by
 * existing traffic, colored slots belong to a lightpath, and the bottom row shows which slots are
 * free on every span at once, which is the only place a wavelength can go. The slot range being
 * chosen or already lit is washed in amber across every row.
 */
export function Spectrum({
  network,
  path,
  lightpaths = [],
  place,
  common = true,
}: {
  network: Network;
  path: string[];
  lightpaths?: Lightpath[];
  /** Draw the bottom row of slots free on every span. Off for a whole-mesh overview. */
  common?: boolean;
  /** A slot range being chosen or already chosen, washed across every row. */
  place?: { start: number; width: number } | null;
}) {
  const n = network.slotCount;
  const free = commonFree(network, path);
  const rows = common ? [...path, 'ALL'] : [...path];
  const width = LABEL + n * CELL + 4;
  const height = rows.length * ROW + 42;
  const owner = (spanId: string, slot: number) =>
    lightpaths.findIndex((lp) => lp.path.includes(spanId) && slotRange(lp.start, lp.width).includes(slot));

  return (
    <svg
      className="chart chart-spectrum"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={
        common
          ? `Spectrum on ${path.join(' then ')}: ${free.filter(Boolean).length} of ${n} slots are free on every span, and the longest shared gap is ${longestRun(free)} slots.`
          : `Spectrum on spans ${path.join(', ')}: ${network.spans
              .filter((s) => path.includes(s.id))
              .map((s) => `${s.id} has ${s.occupied.length} of ${n} slots in use`)
              .join('; ')}.`
      }
    >
      {rows.map((id, row) => {
        const y = row * ROW + 4;
        const isAll = id === 'ALL';
        return (
          <g key={id}>
            {isAll ? (
              <line x1="0" x2={width - 4} y1={y - 4} y2={y - 4} stroke={CHART.grid} strokeWidth="1" />
            ) : null}
            <text className="chart-mono" x="0" y={y + 14} fontSize="11" fill={CHART.ink} fontWeight={isAll ? 600 : 400}>
              {isAll ? 'Free on all' : id}
            </text>
            {Array.from({ length: n }, (_, slot) => {
              const x = LABEL + slot * CELL;
              if (isAll) {
                return (
                  <rect
                    key={slot}
                    x={x}
                    y={y}
                    width={CELL - 2}
                    height={ROW - 6}
                    rx="2.5"
                    fill={free[slot] ? CHART.navy : CHART.empty}
                    stroke={free[slot] ? CHART.navy : CHART.grid}
                    strokeWidth="1"
                  />
                );
              }
              const span = network.spans.find((s) => s.id === id)!;
              const o = owner(id, slot);
              const busy = span.occupied.includes(slot);
              const fill = !span.up
                ? CHART.rustWash
                : o >= 0
                  ? PATH_COLORS[o % PATH_COLORS.length]
                  : busy
                    ? '#d9d0bd'
                    : CHART.paper;
              const stroke = !span.up ? CHART.rust : o >= 0 ? CHART.paper : CHART.grid;
              return <rect key={slot} x={x} y={y} width={CELL - 2} height={ROW - 6} rx="2.5" fill={fill} stroke={stroke} strokeWidth="1" />;
            })}
          </g>
        );
      })}
      {Array.from({ length: n / 4 }, (_, i) => (
        <g key={`tick-${i}`}>
          <line
            x1={LABEL + i * 4 * CELL - 1}
            x2={LABEL + i * 4 * CELL - 1}
            y1="2"
            y2={rows.length * ROW - 2}
            stroke={CHART.grid}
            strokeWidth="1"
            strokeOpacity={i === 0 ? 0 : 0.32}
          />
          <line x1={LABEL + i * 4 * CELL} x2={LABEL + i * 4 * CELL} y1={rows.length * ROW + 2} y2={rows.length * ROW + 6} stroke={CHART.muted} strokeWidth="1" />
          <text className="chart-mono" key={i} x={LABEL + i * 4 * CELL} y={rows.length * ROW + 20} fontSize="10" fill={CHART.muted}>
            {i * 4}
          </text>
        </g>
      ))}
      <text className="chart-mono" x={LABEL} y={rows.length * ROW + 34} fontSize="10" fill={CHART.muted}>
        slot number · 50 GHz each · {n} slots
      </text>
      {place && (
        <rect
          x={LABEL + place.start * CELL - 2}
          y="1"
          width={place.width * CELL + 2}
          height={rows.length * ROW}
          fill="#b8782c"
          fillOpacity="0.14"
          stroke={CHART.amber}
          strokeWidth="1.5"
          rx="4"
        />
      )}
    </svg>
  );
}

/** Three numbers the spectrum is really about, set as type rather than a sentence. */
export function SpectrumStats({ network, path, rateSlots }: { network: Network; path: string[]; rateSlots?: number }) {
  const n = network.slotCount;
  const free = commonFree(network, path);
  const freeCount = free.filter(Boolean).length;
  return (
    <dl className="chart-stats">
      <div className="chart-stat">
        <dt>in use somewhere</dt>
        <dd>
          {n - freeCount}
          <span className="chart-stat-of"> / {n}</span>
        </dd>
      </div>
      <div className="chart-stat">
        <dt>longest gap, free everywhere</dt>
        <dd>
          {longestRun(free)}
          <span className="chart-stat-of"> slots</span>
        </dd>
      </div>
      {rateSlots !== undefined ? (
        <div className="chart-stat">
          <dt>this rate needs</dt>
          <dd>
            {rateSlots}
            <span className="chart-stat-of"> slots</span>
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

export function SpectrumKey() {
  return (
    <p className="chart-key">
      <span className="chart-key-item">
        <span className="chart-key-swatch chart-key-busy" aria-hidden="true" /> in use
      </span>
      <span className="chart-key-item">
        <span className="chart-key-swatch chart-key-free" aria-hidden="true" /> free on every span
      </span>
      <span className="chart-key-item">
        <span className="chart-key-swatch chart-key-box" aria-hidden="true" /> highlighted slot range
      </span>
    </p>
  );
}
