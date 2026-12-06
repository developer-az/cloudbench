import { commonFree, longestRun, slotRange, type Lightpath, type Network } from '../../lib/rwa';
import { PATH_COLORS } from './Topology';

const CELL = 15;
const LABEL = 62;
const ROW = 24;

/**
 * Spectrum drawn as a row of 50 GHz slots for each span of a route. Hatched slots are in use, colored
 * slots belong to a lightpath, and the bottom row shows which slots are free on every span at once,
 * which is the only place a wavelength can go.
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
  /** A slot range being chosen or already chosen, outlined across every row. */
  place?: { start: number; width: number } | null;
}) {
  const n = network.slotCount;
  const free = commonFree(network, path);
  const rows = common ? [...path, 'ALL'] : [...path];
  const width = LABEL + n * CELL + 4;
  const height = rows.length * ROW + 34;
  const owner = (spanId: string, slot: number) => {
    const index = lightpaths.findIndex((lp) => lp.path.includes(spanId) && slotRange(lp.start, lp.width).includes(slot));
    return index;
  };

  return (
    <svg
      className="learn-spectrum"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={
        common
          ? `Spectrum on ${path.join(' then ')}: ${free.filter(Boolean).length} of ${n} slots are free on every span, and the longest shared gap is ${longestRun(free)} slots.`
          : `Spectrum on spans ${path.join(', ')}: ${network.spans.map((s) => `${s.id} has ${s.occupied.length} of ${n} slots in use`).join('; ')}.`
      }
    >
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" fill="#173c5c" />
          <line x1="0" y1="0" x2="0" y2="5" stroke="#6f97b8" strokeWidth="1.6" />
        </pattern>
      </defs>
      {rows.map((id, row) => {
        const y = row * ROW + 4;
        const isAll = id === 'ALL';
        return (
          <g key={id}>
            <text x="0" y={y + 14} fontSize="11" fill="#ffffff" fontWeight={isAll ? 700 : 400}>
              {isAll ? 'Free on all' : id}
            </text>
            {Array.from({ length: n }, (_, slot) => {
              const x = LABEL + slot * CELL;
              if (isAll) {
                return <rect key={slot} x={x} y={y} width={CELL - 2} height={ROW - 6} rx="2" fill={free[slot] ? '#8be0a4' : '#0f2f4d'} stroke={free[slot] ? '#8be0a4' : '#2d5476'} strokeWidth="1" />;
              }
              const span = network.spans.find((s) => s.id === id)!;
              const o = owner(id, slot);
              const busy = span.occupied.includes(slot);
              const fill = !span.up ? '#4a1f1b' : o >= 0 ? PATH_COLORS[o % PATH_COLORS.length] : busy ? 'url(#hatch)' : '#0f2f4d';
              return <rect key={slot} x={x} y={y} width={CELL - 2} height={ROW - 6} rx="2" fill={fill} stroke={busy || o >= 0 ? '#6f97b8' : '#2d5476'} strokeWidth="1" />;
            })}
          </g>
        );
      })}
      {Array.from({ length: n / 4 }, (_, i) => (
        <text key={i} x={LABEL + i * 4 * CELL} y={rows.length * ROW + 16} fontSize="10" fill="#b9d6ee">{i * 4}</text>
      ))}
      <text x={LABEL} y={rows.length * ROW + 30} fontSize="10" fill="#b9d6ee">slot number (50 GHz each)</text>
      {place && (
        <rect
          x={LABEL + place.start * CELL - 2}
          y="1"
          width={place.width * CELL + 2}
          height={rows.length * ROW}
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.5"
          rx="3"
        />
      )}
    </svg>
  );
}

export function SpectrumKey() {
  return (
    <p className="learn-key">
      <span className="learn-key-hatch" aria-hidden="true" /> in use
      <span className="learn-key-free" aria-hidden="true" /> free on every span
      <span className="learn-key-box" aria-hidden="true" /> the slots a lightpath takes
    </p>
  );
}
