import { formatRate, type Report, type Service } from '../../lib/joins';

const COLORS = ['#92d8ff', '#ffd37a', '#c3b1ff', '#8be0a4'];
const W = 520;

/**
 * Two bars drawn to the same scale: the bandwidth that was really sold, and the bandwidth a report
 * adds up. Each service has its own color, and a repeated service is hatched and marked "copy", so
 * the overcount is something you can see and not just read.
 */
export function FanOut({ services, result, picked }: { services: Service[]; result: Report; picked: number | null }) {
  const real = services.reduce((sum, service) => sum + service.rateG, 0);
  const scale = W / Math.max(real, result.total, 1);
  const colorOf = (serviceId: number) => COLORS[services.findIndex((s) => s.id === serviceId) % COLORS.length]!;

  let x = 0;
  const blocks = result.rows.map((row, index) => {
    const copy = result.rows.findIndex((other) => other.serviceId === row.serviceId) !== index;
    const block = { x, w: row.rateG * scale, row, copy, key: `${row.serviceId}-${index}` };
    x += block.w;
    return block;
  });
  let rx = 0;
  const realBlocks = services.map((service) => {
    const block = { x: rx, w: service.rateG * scale, service };
    rx += block.w;
    return block;
  });

  return (
    <svg
      className="learn-fanout"
      viewBox={`0 0 ${W + 4} 132`}
      role="img"
      aria-label={`The report adds up to ${formatRate(result.total)}. The bandwidth really sold is ${formatRate(real)}.`}
    >
      <defs>
        <pattern id="fan-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="rgba(11,41,69,.55)" />
          <line x1="0" y1="0" x2="0" y2="6" stroke="#0b2945" strokeWidth="2.2" />
        </pattern>
      </defs>

      <text x="0" y="12" fontSize="12" fill="#ffffff" fontWeight="700">Really sold: {formatRate(real)}</text>
      {realBlocks.map(({ x: bx, w, service }) => (
        <g key={service.id}>
          <rect x={bx + 1} y="18" width={Math.max(w - 2, 1)} height="26" rx="3" fill={colorOf(service.id)} />
          {w > 26 && <text x={bx + w / 2} y="35" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0b2945">S{service.id}</text>}
        </g>
      ))}

      <text x="0" y="72" fontSize="12" fill="#ffffff" fontWeight="700">The report says: {formatRate(result.total)}</text>
      {blocks.map(({ x: bx, w, row, copy, key }) => (
        <g key={key}>
          <rect x={bx + 1} y="78" width={Math.max(w - 2, 1)} height="26" rx="3" fill={colorOf(row.serviceId)} stroke={picked === row.serviceId ? '#ffffff' : 'none'} strokeWidth="3" />
          {copy && <rect x={bx + 1} y="78" width={Math.max(w - 2, 1)} height="26" rx="3" fill="url(#fan-hatch)" />}
          {w > 26 && (
            <text x={bx + w / 2} y="95" textAnchor="middle" fontSize="11" fontWeight="700" fill={copy ? '#ffffff' : '#0b2945'}>
              {copy ? 'copy' : `S${row.serviceId}`}
            </text>
          )}
        </g>
      ))}
      <line x1={real * scale} y1="14" x2={real * scale} y2="116" stroke="#ffffff" strokeWidth="1.5" strokeDasharray="4 4" />
      <text x={Math.min(real * scale + 4, W - 70)} y="126" fontSize="11" fill="#ffffff">real total</text>
    </svg>
  );
}
