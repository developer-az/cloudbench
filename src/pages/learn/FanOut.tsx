import { formatRate, type Equipment, type Report } from '../../lib/joins';

const COLORS = ['#92d8ff', '#ffd37a', '#c3b1ff', '#8be0a4'];
const W = 540;

/**
 * Two bars drawn to the same scale: the capacity the boxes really have, and the capacity a report adds
 * up. Each box has its own color, and a repeated box is hatched and marked "copy", so the overcount is
 * something you can see and not just read.
 */
export function FanOut({ equipment, result, picked }: { equipment: Equipment[]; result: Report; picked: number | null }) {
  const real = equipment.reduce((sum, box) => sum + box.capacityG, 0);
  const scale = W / Math.max(real, result.total, 1);
  const siteOf = (id: number) => equipment.find((box) => box.id === id)?.site ?? '';
  const colorOf = (id: number) => COLORS[equipment.findIndex((box) => box.id === id) % COLORS.length]!;

  let x = 0;
  const blocks = result.rows.map((row, index) => {
    const copy = result.rows.findIndex((other) => other.equipmentId === row.equipmentId) !== index;
    const block = { x, w: row.capacityG * scale, row, copy, key: `${row.equipmentId}-${index}` };
    x += block.w;
    return block;
  });
  let rx = 0;
  const realBlocks = equipment.map((box) => {
    const block = { x: rx, w: box.capacityG * scale, box };
    rx += block.w;
    return block;
  });

  return (
    <svg
      className="learn-fanout"
      viewBox={`0 0 ${W + 4} 170`}
      role="img"
      aria-label={`The report adds up to ${formatRate(result.total)}. The capacity the boxes really have is ${formatRate(real)}.`}
    >
      <defs>
        <pattern id="fan-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill="rgba(11,41,69,.6)" />
          <line x1="0" y1="0" x2="0" y2="7" stroke="#0b2945" strokeWidth="3" />
        </pattern>
      </defs>

      <text x="0" y="18" fontSize="18" fill="#ffffff" fontWeight="700">The boxes really carry: {formatRate(real)}</text>
      {realBlocks.map(({ x: bx, w, box }) => (
        <g key={box.id}>
          <rect x={bx + 1} y="26" width={Math.max(w - 2, 1)} height="34" rx="4" fill={colorOf(box.id)} />
          {w > 34 && <text x={bx + w / 2} y="49" textAnchor="middle" fontSize="16" fontWeight="700" fill="#0b2945">{box.site}</text>}
        </g>
      ))}

      <text x="0" y="96" fontSize="18" fill="#ffffff" fontWeight="700">The report says: {formatRate(result.total)}</text>
      {blocks.map(({ x: bx, w, row, copy, key }) => (
        <g key={key}>
          <rect x={bx + 1} y="104" width={Math.max(w - 2, 1)} height="34" rx="4" fill={colorOf(row.equipmentId)} stroke={picked === row.equipmentId ? '#ffffff' : 'none'} strokeWidth="3" />
          {copy && <rect x={bx + 1} y="104" width={Math.max(w - 2, 1)} height="34" rx="4" fill="url(#fan-hatch)" />}
          {w > 34 && (
            <text x={bx + w / 2} y="127" textAnchor="middle" fontSize="16" fontWeight="700" fill={copy ? '#ffffff' : '#0b2945'}>
              {copy ? 'copy' : siteOf(row.equipmentId)}
            </text>
          )}
        </g>
      ))}
      <line x1={real * scale} y1="22" x2={real * scale} y2="146" stroke="#ffffff" strokeWidth="2" strokeDasharray="5 4" />
      <text x={Math.min(real * scale + 6, W - 96)} y="164" fontSize="16" fill="#ffffff">real total</text>
    </svg>
  );
}
