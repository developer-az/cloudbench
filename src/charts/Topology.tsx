import { pathNodes, spanById, type Lightpath, type Network } from '../lib/rwa';
import { CHART, PATH_COLORS } from './palette';
import './charts.css';

export { PATH_COLORS };

const LABEL_AT = [0.5, 0.5, 0.42, 0.58, 0.74, 0.27];

/**
 * The optical mesh as a map. Spans are fiber, nodes are sites, and each lightpath is a colored line
 * laid along its route. The picture repeats facts that the tables beside it state in words.
 */
export function Topology({
  network,
  lightpaths = [],
  focus = [],
  focusNodes = [],
  label = 'Optical mesh',
}: {
  network: Network;
  lightpaths?: Lightpath[];
  /** Span ids to draw in ink, for example the route being considered. */
  focus?: string[];
  /** Site ids to ring in amber, for example where a box sits. */
  focusNodes?: string[];
  label?: string;
}) {
  const node = (id: string) => network.nodes.find((item) => item.id === id)!;
  const cut = network.spans.filter((span) => !span.up).map((span) => span.id);
  // Offset a route sideways along each segment's perpendicular, so parallel lightpaths follow the
  // corners of the route instead of trailing a diagonal shadow.
  const offsetPoints = (pts: { x: number; y: number }[], d: number) =>
    pts
      .map((p, i) => {
        const prev = pts[Math.max(0, i - 1)]!;
        const next = pts[Math.min(pts.length - 1, i + 1)]!;
        const gx = next.x - prev.x;
        const gy = next.y - prev.y;
        const len = Math.hypot(gx, gy) || 1;
        return `${p.x - (gy / len) * d},${p.y + (gx / len) * d}`;
      })
      .join(' ');
  return (
    <svg
      className="chart chart-map"
      viewBox="0 0 560 345"
      role="img"
      aria-label={`${label}: ${network.nodes.length} sites and ${network.spans.length} spans${cut.length ? `; ${cut.join(', ')} cut` : ''}${focus.length ? `; route ${focus.join(' then ')} highlighted` : ''}.`}
    >
      {network.spans.map((span, index) => {
        const a = node(span.a);
        const z = node(span.z);
        // Labels sit at different points along each span so crossing spans do not stack their text.
        const t = LABEL_AT[index % LABEL_AT.length]!;
        const mx = a.x + (z.x - a.x) * t;
        const my = a.y + (z.y - a.y) * t;
        const focused = focus.includes(span.id);
        return (
          <g key={span.id}>
            <line
              x1={a.x}
              y1={a.y}
              x2={z.x}
              y2={z.y}
              stroke={!span.up ? CHART.rust : focused ? CHART.ink : '#b3aa9a'}
              strokeWidth={focused ? 3 : 1.75}
              strokeLinecap="round"
              strokeDasharray={span.up ? undefined : '7 6'}
            />
            {!span.up && (
              <g>
                <circle cx={mx} cy={my} r="10" fill={CHART.rustWash} stroke={CHART.rust} strokeWidth="1.75" />
                <path d={`M${mx - 4.5} ${my - 4.5}l9 9M${mx + 4.5} ${my - 4.5}l-9 9`} stroke={CHART.rust} strokeWidth="1.75" strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      })}

      {lightpaths.map((lp, index) => {
        const nodes = pathNodes(network, lp.from, lp.path).map(node);
        const points = offsetPoints(nodes, (index - (lightpaths.length - 1) / 2) * 4.5);
        const color = PATH_COLORS[index % PATH_COLORS.length];
        return (
          <g key={lp.id} opacity={lp.state === 'down' ? 0.7 : 1}>
            {/* A paper casing keeps a colored route crisp where it crosses the gray fiber. */}
            <polyline points={points} fill="none" stroke={CHART.paper} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            <polyline
              points={points}
              fill="none"
              stroke={color}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={lp.state === 'down' ? '2 8' : undefined}
            />
          </g>
        );
      })}

      {network.spans.map((span, index) => {
        const a = node(span.a);
        const z = node(span.z);
        const t = LABEL_AT[index % LABEL_AT.length]!;
        const mx = a.x + (z.x - a.x) * t;
        const my = a.y + (z.y - a.y) * t;
        // Labels step off the line at a perpendicular, alternating sides, and sit above the routes.
        const gx = z.x - a.x;
        const gy = z.y - a.y;
        const len = Math.hypot(gx, gy) || 1;
        const side = index % 2 === 0 ? 1 : -1;
        const lx = mx + (-gy / len) * 14 * side;
        const ly = my + (gx / len) * 14 * side;
        return (
          <text
            key={`label-${span.id}`}
            className="chart-mono"
            x={span.up ? lx : mx}
            y={span.up ? ly + 4 : my + 28}
            textAnchor="middle"
            fontSize="11.5"
            fill={span.up ? CHART.muted : CHART.rust}
            paintOrder="stroke"
            stroke={CHART.paper}
            strokeWidth="4"
            strokeLinejoin="round"
          >
            {span.id} · {span.km} km{span.up ? '' : ' · cut'}
          </text>
        );
      })}

      {network.nodes.map((site) => {
        const ringed = focusNodes.includes(site.id);
        return (
          <g key={site.id}>
            <circle
              cx={site.x}
              cy={site.y}
              r="19"
              fill={CHART.paper}
              stroke={ringed ? CHART.amber : CHART.navy}
              strokeWidth={ringed ? 4 : 1.75}
            />
            <text className="chart-mono" x={site.x} y={site.y + 4.5} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={CHART.navy}>
              {site.id}
            </text>
            <text
              x={site.x}
              y={site.y + 38}
              textAnchor="middle"
              fontSize="14.5"
              fontWeight="600"
              fill={CHART.ink}
              paintOrder="stroke"
              stroke={CHART.paper}
              strokeWidth="3.5"
              strokeLinejoin="round"
            >
              {site.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** A color key that pairs each lightpath's line with its id, rate and route in words. */
export function PathLegend({ lightpaths, network }: { lightpaths: Lightpath[]; network: Network }) {
  if (lightpaths.length === 0) return null;
  return (
    <ul className="chart-legend" aria-label="Lightpaths on the map">
      {lightpaths.map((lp, index) => {
        const names = pathNodes(network, lp.from, lp.path).map((id) => network.nodes.find((n) => n.id === id)!.name);
        const km = lp.path.reduce((sum, id) => sum + spanById(network, id).km, 0);
        return (
          <li key={lp.id}>
            <span className="chart-swatch" style={{ background: PATH_COLORS[index % PATH_COLORS.length] }} aria-hidden="true" />
            <span>
              <strong>{lp.id}</strong> {lp.gbps >= 1000 ? `${lp.gbps / 1000} Tb/s` : `${lp.gbps} Gb/s`} · {names.join(' to ')} ·{' '}
              {lp.path.join(' + ')} · {km} km ·{' '}
              <span className={lp.state === 'down' ? 'chart-legend-down' : undefined}>{lp.state}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
