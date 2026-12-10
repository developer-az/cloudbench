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
              stroke={!span.up ? CHART.rust : focused ? CHART.ink : '#a39a8c'}
              strokeWidth={focused ? 4 : 2.5}
              strokeDasharray={span.up ? undefined : '7 6'}
            />
            {!span.up && (
              <g>
                <circle cx={mx} cy={my} r="11" fill={CHART.rustWash} stroke={CHART.rust} strokeWidth="2" />
                <path d={`M${mx - 5} ${my - 5}l10 10M${mx + 5} ${my - 5}l-10 10`} stroke={CHART.rust} strokeWidth="2" />
              </g>
            )}
            <text
              className="chart-mono"
              x={mx}
              y={my + (span.up ? -8 : 26)}
              textAnchor="middle"
              fontSize="12.5"
              fill={span.up ? CHART.muted : CHART.rust}
            >
              {span.id} · {span.km} km{span.up ? '' : ' · cut'}
            </text>
          </g>
        );
      })}

      {lightpaths.map((lp, index) => {
        const nodes = pathNodes(network, lp.from, lp.path).map(node);
        const offset = (index - (lightpaths.length - 1) / 2) * 5;
        const points = nodes.map((n) => `${n.x + offset},${n.y + offset}`).join(' ');
        return (
          <polyline
            key={lp.id}
            points={points}
            fill="none"
            stroke={PATH_COLORS[index % PATH_COLORS.length]}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={lp.state === 'down' ? '2 8' : undefined}
            opacity={lp.state === 'down' ? 0.7 : 1}
          />
        );
      })}

      {network.nodes.map((site) => {
        const ringed = focusNodes.includes(site.id);
        return (
          <g key={site.id}>
            <circle
              cx={site.x}
              cy={site.y}
              r="21"
              fill={CHART.paper}
              stroke={ringed ? CHART.amber : CHART.navy}
              strokeWidth={ringed ? 5 : 2}
            />
            <text className="chart-mono" x={site.x} y={site.y + 4.5} textAnchor="middle" fontSize="12" fontWeight="600" fill={CHART.navy}>
              {site.id}
            </text>
            <text x={site.x} y={site.y + 40} textAnchor="middle" fontSize="15" fontWeight="600" fill={CHART.ink}>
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
