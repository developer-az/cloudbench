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
  signalLabels,
}: {
  network: Network;
  lightpaths?: Lightpath[];
  /** Span ids to draw in ink, for example the route being considered. */
  focus?: string[];
  /** Site ids to ring in amber, for example where a box sits. */
  focusNodes?: string[];
  label?: string;
  /** Fixed label positions for the drill schematic, where the same six spans are always present. */
  signalLabels?: { spans: Readonly<Record<string, readonly [number, number]>>; nodeLabelAbove: string };
}) {
  const node = (id: string) => network.nodes.find((item) => item.id === id)!;
  const cut = network.spans.filter((span) => !span.up).map((span) => span.id);
  const paper = signalLabels ? 'var(--instrument-bg)' : CHART.paper;
  const nodeText = signalLabels ? 'var(--on-scope)' : CHART.navy;
  const cutColor = signalLabels ? 'var(--signal-break)' : CHART.rust;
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
      className={`chart chart-map${signalLabels ? ' chart-map--signal' : ''}`}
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
        const spanColor = signalLabels ? '#758b81' : '#b3aa9a';
        const focusColor = signalLabels ? '#c5b794' : CHART.ink;
        return (
          <g key={span.id}>
            {signalLabels && !span.up ? (
              <path className="signal-line is-cut"
                d={`M${a.x} ${a.y} L${mx + (a.x - mx) * .15} ${my + (a.y - my) * .15} M${mx + (z.x - mx) * .15} ${my + (z.y - my) * .15} L${z.x} ${z.y}`} />
            ) : (
              <line
                x1={a.x}
                y1={a.y}
                x2={z.x}
                y2={z.y}
                stroke={!span.up ? cutColor : focused ? focusColor : spanColor}
                strokeWidth={focused ? 3 : 1.75}
                strokeLinecap="round"
                strokeDasharray={span.up ? undefined : '7 6'}
              />
            )}
            {!span.up && (
              <g>
                <circle cx={mx} cy={my} r={signalLabels ? 12 : 10} fill={signalLabels ? paper : CHART.rustWash}
                  stroke={cutColor} strokeWidth="1.75" />
                <path d={`M${mx - 5} ${my - 5}l10 10M${mx + 5} ${my - 5}l-10 10`}
                  stroke={cutColor} strokeWidth="2" strokeLinecap="round" />
              </g>
            )}
          </g>
        );
      })}

      {lightpaths.map((lp, index) => {
        const nodes = pathNodes(network, lp.from, lp.path).map(node);
        const points = offsetPoints(nodes, (index - (lightpaths.length - 1) / 2) * 4.5);
        const color = PATH_COLORS[index % PATH_COLORS.length];
        if (signalLabels) return lp.state === 'up' ? (
          <g key={`${lp.id}:${lp.path.join('-')}`}>
            <polyline className="signal-line" points={points} />
            <polyline className="signal-pulse" points={points} pathLength="100" />
          </g>
        ) : null;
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
        // Labels step off the line at a perpendicular, on whichever side is free, and sit above the routes.
        const gx = z.x - a.x;
        const gy = z.y - a.y;
        const len = Math.hypot(gx, gy) || 1;
        const side = index % 2 === 0 && index > 0 ? 1 : -1;
        // Far enough out that the whole label, not only its middle, clears the line.
        const halfWidth = `${span.id} · ${span.km} km`.length * 3.45;
        const off = (halfWidth * Math.abs(gy) + 7 * Math.abs(gx)) / len + 4;
        const lx = mx + (-gy / len) * off * side;
        const ly = my + (gx / len) * off * side;
        const labelPoint = signalLabels?.spans[span.id];
        return (
          <text
            key={`label-${span.id}`}
            className="chart-mono"
            x={labelPoint?.[0] ?? (span.up ? lx : mx)}
            y={labelPoint?.[1] ?? (span.up ? ly + 4 : my + 28)}
            textAnchor="middle"
            fontSize={signalLabels ? 15 : 11.5}
            fill={!span.up ? cutColor : signalLabels ? 'var(--instrument-dim)' : CHART.muted}
            paintOrder="stroke"
            stroke={paper}
            strokeWidth={signalLabels ? 8 : 4}
            strokeLinejoin="round"
          >
            {span.id} · {span.km} km{span.up ? '' : ' · cut'}
          </text>
        );
      })}

      {network.nodes.map((site) => {
        const ringed = focusNodes.includes(site.id);
        const ringColor = signalLabels ? 'var(--signal-core)' : CHART.amber;
        const outline = signalLabels ? 'var(--instrument-dim)' : CHART.navy;
        return (
          <g key={site.id}>
            <circle
              cx={site.x}
              cy={site.y}
              r="19"
              fill={paper}
              stroke={ringed ? ringColor : outline}
              strokeWidth={ringed ? 4 : 1.75}
            />
            <text className="chart-mono" x={site.x} y={site.y + 4.5} textAnchor="middle" fontSize={signalLabels ? 14 : 11.5} fontWeight="600" fill={nodeText}>
              {site.id}
            </text>
            <text
              x={site.x}
              y={site.y + (signalLabels?.nodeLabelAbove === site.id ? -31 : 38)}
              textAnchor="middle"
              fontSize={signalLabels ? 18 : 14.5}
              fontWeight="600"
              fill={signalLabels ? 'var(--on-scope)' : CHART.ink}
              paintOrder="stroke"
              stroke={paper}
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
