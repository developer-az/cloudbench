import { formatRate, type Equipment, type Report } from '../lib/joins';
import { CHART, ON_PATH, PATH_COLORS } from './palette';
import './charts.css';

const W = 540;

/**
 * Two bars drawn to the same scale: the capacity the boxes really have, and the capacity a report adds
 * up. Each box has its own color, and a repeated box is drawn as a dashed, faded echo of its first
 * appearance and marked "copy", so the overcount is something you can see and not just read.
 */
export function FanOut({ equipment, result, picked }: { equipment: Equipment[]; result: Report; picked: number | null }) {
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
  const delta = result.total - real;
  const realX = real * scale;
  const totalX = Math.min(result.total * scale, W);
  const deltaX = Math.min(realX, totalX);
  const deltaW = Math.abs(totalX - realX);

  return (
    <svg
      className="chart chart-fanout"
      viewBox={`0 0 ${W + 4} 186`}
      role="img"
      aria-label={`The report adds up to ${formatRate(result.total)}${copies ? `, counting ${copies} ${copies === 1 ? 'box' : 'boxes'} again` : ''}. The capacity the boxes really have is ${formatRate(real)}.`}
    >
      <text x="0" y="17" fontSize="13.5" fill={CHART.ink} fontWeight="600">
        The boxes really carry: {formatRate(real)}
      </text>
      {realBlocks.map(({ x: bx, w, box }) => (
        <g key={box.id}>
          <rect x={bx + 1} y="26" width={Math.max(w - 2, 1)} height="34" rx="5" fill={PATH_COLORS[indexOf(box.id)]} />
          {w > 34 && (
            <text className="chart-mono" x={bx + w / 2} y="48" textAnchor="middle" fontSize="13" fontWeight="600" fill={ON_PATH[indexOf(box.id)]}>
              {box.site}
            </text>
          )}
        </g>
      ))}

      <text x="0" y="95" fontSize="13.5" fill={CHART.ink} fontWeight="600">
        The report says: {formatRate(result.total)}
      </text>
      {blocks.map(({ x: bx, w, row, copy, key }) => (
        <g key={key}>
          <rect
            x={bx + 1}
            y="104"
            width={Math.max(w - 2, 1)}
            height="34"
            rx="5"
            fill={PATH_COLORS[indexOf(row.equipmentId)]}
            fillOpacity={copy ? 0.3 : 1}
            stroke={picked === row.equipmentId ? CHART.amber : copy ? CHART.ink : 'none'}
            strokeOpacity={copy && picked !== row.equipmentId ? 0.55 : 1}
            strokeWidth={picked === row.equipmentId ? 2.5 : 1.5}
            strokeDasharray={copy ? '5 4' : undefined}
          />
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
              strokeWidth={copy ? 3.5 : 0}
              strokeLinejoin="round"
            >
              {copy ? 'copy' : siteOf(row.equipmentId)}
            </text>
          )}
        </g>
      ))}
      <line x1={realX} y1="22" x2={realX} y2="148" stroke={CHART.muted} strokeWidth="1.25" strokeDasharray="4 4" strokeOpacity="0.85" />
      <text
        className="chart-mono"
        x={Math.min(realX + 6, W - 110)}
        y="90"
        fontSize="10.5"
        fill={CHART.muted}
        paintOrder="stroke"
        stroke={CHART.paper}
        strokeWidth="3"
        strokeLinejoin="round"
      >
        real total {formatRate(real)}
      </text>
      {delta !== 0 ? (
        <g>
          <line x1={deltaX} y1="152" x2={deltaX + deltaW} y2="152" stroke={delta > 0 ? CHART.rust : CHART.amber} strokeWidth="1.75" />
          <line x1={deltaX} y1="147" x2={deltaX} y2="158" stroke={delta > 0 ? CHART.rust : CHART.amber} strokeWidth="1.75" />
          <line x1={deltaX + deltaW} y1="147" x2={deltaX + deltaW} y2="158" stroke={delta > 0 ? CHART.rust : CHART.amber} strokeWidth="1.75" />
          <text
            className="chart-mono"
            x={deltaW > 150 ? deltaX + deltaW / 2 : deltaX + deltaW + 8}
            y="168"
            textAnchor={deltaW > 150 ? 'middle' : 'start'}
            fontSize="11"
            fontWeight="600"
            fill={delta > 0 ? CHART.rust : CHART.amber}
          >
            {delta > 0 ? 'over by' : 'short by'} {formatRate(Math.abs(delta))}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
