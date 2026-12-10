import { useId } from 'react';
import { formatRate, type Equipment, type Report } from '../lib/joins';
import { CHART, ON_PATH, PATH_COLORS } from './palette';
import './charts.css';

const W = 540;

/**
 * Two bars drawn to the same scale: the capacity the boxes really have, and the capacity a report adds
 * up. Each box has its own color, and a repeated box is hatched and marked "copy", so the overcount is
 * something you can see and not just read.
 */
export function FanOut({ equipment, result, picked }: { equipment: Equipment[]; result: Report; picked: number | null }) {
  const hatchId = `fan-hatch-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const real = equipment.reduce((sum, box) => sum + box.capacityG, 0);
  const scale = W / Math.max(real, result.total, 1);
  const indexOf = (id: number) => equipment.findIndex((box) => box.id === id) % PATH_COLORS.length;
  const siteOf = (id: number) => equipment.find((box) => box.id === id)?.site ?? '';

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
  const copies = blocks.filter((block) => block.copy).length;

  return (
    <svg
      className="chart chart-fanout"
      viewBox={`0 0 ${W + 4} 172`}
      role="img"
      aria-label={`The report adds up to ${formatRate(result.total)}${copies ? `, counting ${copies} ${copies === 1 ? 'box' : 'boxes'} again` : ''}. The capacity the boxes really have is ${formatRate(real)}.`}
    >
      <defs>
        <pattern id={hatchId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill="rgba(243,240,233,.55)" />
          <line x1="0" y1="0" x2="0" y2="7" stroke={CHART.ink} strokeWidth="2.4" />
        </pattern>
      </defs>

      <text x="0" y="17" fontSize="15" fill={CHART.ink} fontWeight="700">
        The boxes really carry: {formatRate(real)}
      </text>
      {realBlocks.map(({ x: bx, w, box }) => (
        <g key={box.id}>
          <rect x={bx + 1} y="26" width={Math.max(w - 2, 1)} height="34" rx="2" fill={PATH_COLORS[indexOf(box.id)]} />
          {w > 34 && (
            <text className="chart-mono" x={bx + w / 2} y="48" textAnchor="middle" fontSize="13" fontWeight="600" fill={ON_PATH[indexOf(box.id)]}>
              {box.site}
            </text>
          )}
        </g>
      ))}

      <text x="0" y="95" fontSize="15" fill={CHART.ink} fontWeight="700">
        The report says: {formatRate(result.total)}
      </text>
      {blocks.map(({ x: bx, w, row, copy, key }) => (
        <g key={key}>
          <rect
            x={bx + 1}
            y="104"
            width={Math.max(w - 2, 1)}
            height="34"
            rx="2"
            fill={PATH_COLORS[indexOf(row.equipmentId)]}
            stroke={picked === row.equipmentId ? CHART.ink : 'none'}
            strokeWidth="3"
          />
          {copy && <rect x={bx + 1} y="104" width={Math.max(w - 2, 1)} height="34" rx="2" fill={`url(#${hatchId})`} />}
          {w > 34 && (
            <text
              className="chart-mono"
              x={bx + w / 2}
              y="126"
              textAnchor="middle"
              fontSize="13"
              fontWeight="600"
              fill={copy ? CHART.ink : ON_PATH[indexOf(row.equipmentId)]}
              paintOrder="stroke"
              stroke={copy ? CHART.paper : 'none'}
              strokeWidth={copy ? 3 : 0}
            >
              {copy ? 'copy' : siteOf(row.equipmentId)}
            </text>
          )}
        </g>
      ))}
      <line x1={real * scale} y1="22" x2={real * scale} y2="148" stroke={CHART.ink} strokeWidth="1.5" strokeDasharray="5 4" />
      <text className="chart-mono" x={Math.min(real * scale + 6, W - 80)} y="166" fontSize="11" fill={CHART.muted}>
        real total
      </text>
    </svg>
  );
}
