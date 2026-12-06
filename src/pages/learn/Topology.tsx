import { pathNodes, spanById, type Lightpath, type Network } from '../../lib/rwa';

export const PATH_COLORS = ['#92d8ff', '#ffd37a', '#c3b1ff', '#8be0a4'];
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
  /** Span ids to draw in white, for example the route being considered. */
  focus?: string[];
  /** Site ids to ring in gold, for example where a box sits. */
  focusNodes?: string[];
  label?: string;
}) {
  const node = (id: string) => network.nodes.find((item) => item.id === id)!;
  return (
    <svg className="learn-map" viewBox="0 0 560 345" role="img" aria-label={`${label}: ${network.nodes.length} sites and ${network.spans.length} spans`}>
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
              x1={a.x} y1={a.y} x2={z.x} y2={z.y}
              stroke={!span.up ? '#ff9b8e' : focused ? '#ffffff' : '#759dbb'}
              strokeWidth={focused ? 4 : 2.5}
              strokeDasharray={span.up ? undefined : '7 6'}
            />
            {!span.up && (
              <g>
                <circle cx={mx} cy={my} r="11" fill="#5a1d17" stroke="#ff9b8e" strokeWidth="2" />
                <path d={`M${mx - 5} ${my - 5}l10 10M${mx + 5} ${my - 5}l-10 10`} stroke="#ffb9ae" strokeWidth="2" />
              </g>
            )}
            <text x={mx} y={my + (span.up ? -8 : 26)} textAnchor="middle" fontSize="14" fill="#ffffff">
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
            opacity={lp.state === 'down' ? 0.65 : 1}
          />
        );
      })}

      {network.nodes.map((site) => (
        <g key={site.id}>
          <circle cx={site.x} cy={site.y} r="21" fill="#0b2945" stroke={focusNodes.includes(site.id) ? '#ffd37a' : '#92d8ff'} strokeWidth={focusNodes.includes(site.id) ? 5 : 2.5} />
          <text x={site.x} y={site.y + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffffff">{site.id}</text>
          <text x={site.x} y={site.y + 40} textAnchor="middle" fontSize="16" fill="#ffffff">{site.name}</text>
        </g>
      ))}
    </svg>
  );
}

/** A color key that pairs each lightpath's line with its id, rate and route in words. */
export function PathLegend({ lightpaths, network }: { lightpaths: Lightpath[]; network: Network }) {
  if (lightpaths.length === 0) return null;
  return (
    <ul className="learn-legend" aria-label="Lightpaths on the map">
      {lightpaths.map((lp, index) => {
        const names = pathNodes(network, lp.from, lp.path).map((id) => network.nodes.find((n) => n.id === id)!.name);
        return (
          <li key={lp.id}>
            <span className="learn-swatch" style={{ background: PATH_COLORS[index % PATH_COLORS.length] }} aria-hidden="true" />
            <strong>{lp.id}</strong> {lp.gbps >= 1000 ? `${lp.gbps / 1000} Tb/s` : `${lp.gbps} Gb/s`}: {names.join(' to ')} ({lp.path.join(' + ')}, {lp.path.reduce((s, id) => s + spanById(network, id).km, 0)} km), {lp.state}
          </li>
        );
      })}
    </ul>
  );
}
