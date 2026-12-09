import { projectAtlasPoint, sitesInView, splitAtlasConnector } from '../lib/atlas';
import type { AtlasModel, AtlasSite, AtlasViewId } from '../lib/atlas';

// The six sites that share one Virginia/Maryland hit target in every view that holds all six.
export const ATLAS_CLUSTER_IDS = [
  'ciena-fulton',
  'ciena-hanover',
  'ashburn',
  'columbia',
  'aws-us-east-1',
  'azure-eastus',
] as const;

export type AtlasTarget = { kind: 'site' | 'link' | 'cluster'; id: string };

const VIEW_TITLE: Record<AtlasViewId, string> = {
  world: 'World',
  us: 'United States',
  pacific: 'Pacific',
};

const round = (n: number) => Math.round(n * 10) / 10;

interface LabelBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

// IBM Plex Mono at 15 units runs about 9.4 units a character.
const LABEL_CHAR = 9.4;

// Place a label beside its marker and pull it back inside the viewBox, so a long name near the
// Pacific edge or the top of the map stays readable instead of running off the frame.
function labelSpot(
  x: number,
  y: number,
  text: string,
  bounds: LabelBounds,
): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } {
  const pad = 10;
  const width = Math.min(text.length * LABEL_CHAR, bounds.right - bounds.left - pad * 2);
  const half = width / 2;
  let anchor: 'start' | 'middle' | 'end' = 'middle';
  let lx = x;

  if (x + half > bounds.right - pad) {
    anchor = 'end';
    lx = Math.min(x, bounds.right - pad);
    if (lx - width < bounds.left + pad) {
      anchor = 'start';
      lx = bounds.left + pad;
    }
  } else if (x - half < bounds.left + pad) {
    anchor = 'start';
    lx = Math.max(x, bounds.left + pad);
    if (lx + width > bounds.right - pad) {
      anchor = 'end';
      lx = bounds.right - pad;
    }
  }

  let ly = y - 14;
  if (y < bounds.top + 24) ly = y + 26;
  else if (y > bounds.bottom - 18) ly = y - 16;

  return { x: lx, y: ly, anchor };
}

function markerRadius(kind: AtlasSite['kind']): number {
  switch (kind) {
    case 'hq':
      return 6.5;
    case 'office':
      return 6;
    case 'cloud-region':
      return 5.5;
    case 'model-origin':
      return 8;
    default:
      return 8;
  }
}

function SiteMarker({
  site,
  x,
  y,
  bounds,
  selected,
  hovered,
  onEnter,
  onLeave,
  onSelect,
}: {
  site: AtlasSite;
  x: number;
  y: number;
  bounds: LabelBounds;
  selected: boolean;
  hovered: boolean;
  onEnter: () => void;
  onLeave: () => void;
  onSelect: () => void;
}) {
  const r = markerRadius(site.kind);
  const open = site.kind === 'office' || site.kind === 'model-origin' || site.kind === 'trial-proxy';
  const shapeClass = `atlas-marker-shape${open ? ' atlas-marker-shape--open' : ''}`;
  const label = labelSpot(x, y, site.label, bounds);

  let shape;
  if (site.kind === 'cloud-region') {
    shape = <rect className={shapeClass} x={x - r} y={y - r} width={r * 2} height={r * 2} />;
  } else if (site.kind === 'model-origin') {
    shape = <circle className={shapeClass} cx={x} cy={y} r={r} />;
  } else if (site.kind === 'measurement-vantage') {
    shape = (
      <polygon className={shapeClass} points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`} />
    );
  } else if (site.kind === 'trial-proxy') {
    shape = (
      <polygon className={shapeClass} points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`} />
    );
  } else {
    shape = <circle className={shapeClass} cx={x} cy={y} r={r} />;
  }

  return (
    <g
      className={`atlas-marker atlas-marker--${site.kind}${selected ? ' is-selected' : ''}${hovered ? ' is-hover' : ''}`}
      onClick={onSelect}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      <title>{site.label}</title>
      {selected && <circle className="atlas-marker-ring" cx={x} cy={y} r={r + 6} />}
      {shape}
      {(selected || hovered) && (
        <text className="atlas-marker-label" x={label.x} y={label.y} textAnchor={label.anchor}>
          {site.label}
        </text>
      )}
    </g>
  );
}

export function AtlasMap({
  view,
  model,
  selection,
  hover,
  onSelect,
  onHover,
}: {
  view: AtlasViewId;
  model: AtlasModel;
  selection: AtlasTarget | null;
  hover: AtlasTarget | null;
  onSelect: (target: AtlasTarget) => void;
  onHover: (target: AtlasTarget | null) => void;
}) {
  const geometry = model.geometry.views[view];
  const [x0, y0, width, height] = geometry.viewBox;
  const bounds: LabelBounds = { left: x0, right: x0 + width, top: y0, bottom: y0 + height };
  const sites = sitesInView(view, geometry, model.data.sites);
  const visible = new Set(sites.map((site) => site.id));
  const links = model.data.links.filter((link) => visible.has(link.from) && visible.has(link.to));

  const clusterMembers = ATLAS_CLUSTER_IDS.map((id) => sites.find((site) => site.id === id)).filter(
    (site): site is AtlasSite => Boolean(site),
  );
  const clustered = clusterMembers.length === ATLAS_CLUSTER_IDS.length;
  const clusterPoint = clustered
    ? clusterMembers.reduce(
        (point, site) => {
          const p = projectAtlasPoint(geometry, site.lon, site.lat);
          return { x: point.x + p.x / clusterMembers.length, y: point.y + p.y / clusterMembers.length };
        },
        { x: 0, y: 0 },
      )
    : null;

  const clusterSelected = clustered && selection?.kind === 'cluster';

  return (
    <svg
      className="atlas-svg"
      viewBox={`${x0} ${y0} ${width} ${height}`}
      role="img"
    >
      <title>{`${VIEW_TITLE[view]} map of the Atlas`}</title>
      <desc>{`Land outlines from Natural Earth with ${sites.length} display points: offices and headquarters, cloud regions, the model origin, the measurement vantage and reported trials. Markers are display points, not data-centre locations.`}</desc>

      <g className="atlas-land">
        {geometry.land.map((d, index) => (
          <path key={index} d={d} />
        ))}
      </g>

      {geometry.states && (
        <g className="atlas-states">
          {geometry.states.map((d, index) => (
            <path key={index} d={d} />
          ))}
        </g>
      )}

      {links.map((link) => {
        const from = model.siteById.get(link.from);
        const to = model.siteById.get(link.to);
        if (!from || !to) return null;
        const parts = splitAtlasConnector(geometry, from, to);
        const selected = selection?.kind === 'link' && selection.id === link.id;
        const trial = link.kind === 'reported-trial';
        const className = `atlas-link atlas-link--${trial ? 'trial' : 'measure'}${selected ? ' is-selected' : ''}`;

        return (
          <g
            key={link.id}
            onClick={() => onSelect({ kind: 'link', id: link.id })}
            onPointerEnter={() => onHover({ kind: 'link', id: link.id })}
            onPointerLeave={() => onHover(null)}
          >
            <title>{trial ? 'Reported trial, schematic' : `Measurement to ${to.label}`}</title>
            {parts.map((part, index) => (
              <polyline
                key={`hit-${index}`}
                className="atlas-link-hit"
                points={part.points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ')}
              />
            ))}
            {parts.map((part, index) => (
              <polyline
                key={index}
                className={className}
                points={part.points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ')}
              />
            ))}
            {selected &&
              trial &&
              (() => {
                const points = parts.flatMap((part) => part.points);
                const a = points[Math.floor((points.length - 1) / 2)]!;
                const b = points[Math.ceil((points.length - 1) / 2)]!;
                const spot = labelSpot(
                  (a.x + b.x) / 2,
                  (a.y + b.y) / 2,
                  'Schematic',
                  bounds,
                );
                return (
                  <text
                    className="atlas-link-label"
                    x={spot.x}
                    y={spot.y - 2}
                    textAnchor={spot.anchor}
                  >
                    Schematic
                  </text>
                );
              })()}
          </g>
        );
      })}

      {sites
        .filter((site) => !(selection?.kind === 'site' && selection.id === site.id))
        .map((site) => {
          const point = projectAtlasPoint(geometry, site.lon, site.lat);
          return (
            <SiteMarker
              key={site.id}
              site={site}
              x={point.x}
              y={point.y}
              bounds={bounds}
              selected={false}
              hovered={hover?.kind === 'site' && hover.id === site.id}
              onEnter={() => onHover({ kind: 'site', id: site.id })}
              onLeave={() => onHover(null)}
              onSelect={() => onSelect({ kind: 'site', id: site.id })}
            />
          );
        })}

      {clusterPoint && (
        <g
          className={`atlas-cluster${clusterSelected ? ' is-selected' : ''}`}
          onClick={() => onSelect({ kind: 'cluster', id: 'mid-atlantic' })}
          onPointerEnter={() => onHover({ kind: 'cluster', id: 'mid-atlantic' })}
          onPointerLeave={() => onHover(null)}
        >
          <title>Virginia / Maryland</title>
          {clusterSelected && (
            <circle className="atlas-cluster-ring" cx={clusterPoint.x} cy={clusterPoint.y} r={21} />
          )}
          <circle className="atlas-cluster-dot" cx={clusterPoint.x} cy={clusterPoint.y} r={14} />
          <text className="atlas-cluster-count" x={clusterPoint.x} y={clusterPoint.y + 4.5}>
            6
          </text>
        </g>
      )}

      {/* The selected marker sits above the cluster target so the list's choice stays visible. */}
      {sites
        .filter((site) => selection?.kind === 'site' && selection.id === site.id)
        .map((site) => {
          const point = projectAtlasPoint(geometry, site.lon, site.lat);
          return (
            <SiteMarker
              key={site.id}
              site={site}
              x={point.x}
              y={point.y}
              bounds={bounds}
              selected
              hovered={hover?.kind === 'site' && hover.id === site.id}
              onEnter={() => onHover({ kind: 'site', id: site.id })}
              onLeave={() => onHover(null)}
              onSelect={() => onSelect({ kind: 'site', id: site.id })}
            />
          );
        })}
    </svg>
  );
}
