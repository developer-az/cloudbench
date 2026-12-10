import { useMemo, useRef, type KeyboardEvent } from 'react';
import { graticuleLines, projectAtlasPoint, sitesInView, splitAtlasConnector } from '../lib/atlas';
import type { AtlasKind, AtlasModel, AtlasSite, AtlasViewId } from '../lib/atlas';

export const ATLAS_CLUSTER_GROUPS = [
  {
    id: 'mid-atlantic',
    label: 'Virginia / Maryland',
    ids: [
      'ciena-fulton',
      'ciena-hanover',
      'baltimore-metro',
      'ashburn',
      'columbia',
      'aws-us-east-1',
      'azure-eastus',
      'virginia-beach-landing',
    ],
  },
  { id: 'seattle-redmond', label: 'Seattle / Redmond', ids: ['aws-seattle', 'microsoft-redmond'] },
];

export type AtlasTarget = { kind: 'site' | 'link' | 'cluster'; id: string };

export type AtlasLayerState = {
  cloud: boolean;
  marylandFiber: boolean;
  subseaTrials: boolean;
  vendorOffices: boolean;
  measurements: boolean;
};

const MARYLAND_FIBER_IDS = new Set([
  'baltimore-metro',
  'virginia-beach-landing',
  'mbc-salisbury',
  'mbc-annapolis',
  'mbc-frederick',
  'mbc-hagerstown',
  'noaa-suitland',
  'noaa-silver-spring',
  'noaa-college-park',
  'noaa-mclean',
  'dc-corridor',
  'ciena-fulton',
  'ciena-hanover',
]);

const VIEW_TITLE: Record<AtlasViewId, string> = {
  world: 'World',
  us: 'United States',
  midatlantic: 'Mid-Atlantic',
  pacific: 'Pacific',
};

const round = (n: number) => Math.round(n * 10) / 10;

const ALWAYS_LABEL: AtlasKind[] = ['hq', 'trial-proxy'];

interface LabelBounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const LABEL_CHAR = 9.4;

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
    case 'measurement-vantage':
      return 5.8;
    case 'trial-proxy':
      return 6.2;
    default:
      return 8;
  }
}

function siteVisible(site: AtlasSite, layers: AtlasLayerState): boolean {
  const flags: boolean[] = [];
  if (site.kind === 'hq' || site.kind === 'office') flags.push(layers.vendorOffices);
  if (site.kind === 'cloud-region') flags.push(layers.cloud);
  if (site.kind === 'measurement-vantage' || site.kind === 'model-origin' || site.id === 'ashburn') {
    flags.push(layers.measurements);
  }
  if (MARYLAND_FIBER_IDS.has(site.id)) flags.push(layers.marylandFiber);
  if (site.kind === 'trial-proxy') flags.push(layers.subseaTrials);
  return flags.length === 0 ? true : flags.some(Boolean);
}

function linkVisible(kind: AtlasSite['kind'] | 'measurement' | 'reported-trial' | 'middle-mile' | 'subsea-corridor', layers: AtlasLayerState): boolean {
  if (kind === 'measurement') return layers.measurements;
  if (kind === 'reported-trial' || kind === 'subsea-corridor') return layers.subseaTrials;
  if (kind === 'middle-mile') return layers.marylandFiber;
  return true;
}

function activateTarget(
  event: KeyboardEvent,
  run: () => void,
) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    run();
  }
}

function SiteMarker({
  site,
  x,
  y,
  bounds,
  selected,
  hovered,
  showLabel,
  tabIndex,
  onEnter,
  onLeave,
  onSelect,
  onKeyFocus,
}: {
  site: AtlasSite;
  x: number;
  y: number;
  bounds: LabelBounds;
  selected: boolean;
  hovered: boolean;
  showLabel: boolean;
  tabIndex: number;
  onEnter: () => void;
  onLeave: () => void;
  onSelect: () => void;
  onKeyFocus: () => void;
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
  } else if (site.kind === 'measurement-vantage' || site.kind === 'trial-proxy') {
    shape = (
      <polygon className={shapeClass} points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`} />
    );
  } else {
    shape = <circle className={shapeClass} cx={x} cy={y} r={r} />;
  }

  return (
    <g
      className={`atlas-marker atlas-marker--${site.kind}${selected ? ' is-selected' : ''}${hovered ? ' is-hover' : ''}`}
      role="button"
      tabIndex={tabIndex}
      onFocus={onKeyFocus}
      onClick={onSelect}
      onKeyDown={(event) => activateTarget(event, onSelect)}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
    >
      <title>{site.label}</title>
      {selected && <circle className="atlas-marker-ring" cx={x} cy={y} r={r + 6} />}
      {shape}
      {showLabel && (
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
  layers,
  selection,
  hover,
  onSelect,
  onHover,
}: {
  view: AtlasViewId;
  layers: AtlasLayerState;
  model: AtlasModel;
  selection: AtlasTarget | null;
  hover: AtlasTarget | null;
  onSelect: (target: AtlasTarget) => void;
  onHover: (target: AtlasTarget | null) => void;
}) {
  const geometry = model.geometry.views[view];
  const [x0, y0, width, height] = geometry.viewBox;
  const bounds: LabelBounds = { left: x0, right: x0 + width, top: y0, bottom: y0 + height };
  const sites = sitesInView(view, geometry, model.data.sites).filter((site) => siteVisible(site, layers));
  const visible = new Set(sites.map((site) => site.id));
  const links = model.data.links.filter(
    (link) => visible.has(link.from) && visible.has(link.to) && linkVisible(link.kind, layers),
  );

  const clusters =
    view === 'midatlantic'
      ? []
      : ATLAS_CLUSTER_GROUPS.filter((group) => group.ids.every((id) => visible.has(id))).map((group) => {
          const points = sites
            .filter((site) => group.ids.includes(site.id))
            .map((site) => projectAtlasPoint(geometry, site.lon, site.lat));
          return {
            ...group,
            x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
            y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
          };
        });
  const clusteredIds = new Set(clusters.flatMap((cluster) => cluster.ids));

  const focusOrder = useMemo(() => {
    const targets: AtlasTarget[] = [];
    for (const link of links) targets.push({ kind: 'link', id: link.id });
    for (const site of sites.filter((s) => !clusteredIds.has(s.id))) {
      targets.push({ kind: 'site', id: site.id });
    }
    for (const cluster of clusters) targets.push({ kind: 'cluster', id: cluster.id });
    return targets;
  }, [clusters, clusteredIds, links, sites]);

  const focusIndex = useRef(0);

  const moveFocus = (event: KeyboardEvent<SVGSVGElement>, delta: number) => {
    if (focusOrder.length === 0) return;
    const current = selection
      ? focusOrder.findIndex((t) => t.kind === selection.kind && t.id === selection.id)
      : -1;
    const base = current >= 0 ? current : focusIndex.current;
    const next = (base + delta + focusOrder.length) % focusOrder.length;
    focusIndex.current = next;
    onSelect(focusOrder[next]!);
    event.preventDefault();
  };

  const graticule = graticuleLines(geometry, view === 'midatlantic' ? 0.5 : 0);

  return (
    <svg
      className="atlas-svg"
      viewBox={`${x0} ${y0} ${width} ${height}`}
      role="img"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') moveFocus(event, 1);
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') moveFocus(event, -1);
      }}
    >
      <title>{`${VIEW_TITLE[view]} map of the Atlas`}</title>
      <desc>{`Land outlines from Natural Earth with ${sites.length} display points in this view.`}</desc>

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

      {graticule.length > 0 && (
        <g className="atlas-graticule" aria-hidden="true">
          {graticule.map((line, index) => {
            const parts = splitAtlasConnector(geometry, line.lonLat[0]!, line.lonLat[1]!, { greatCircle: false });
            return parts.map((part, partIndex) => (
              <polyline
                key={`${index}-${partIndex}`}
                className={`atlas-graticule-line atlas-graticule-line--${line.axis}`}
                points={part.points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ')}
              />
            ));
          })}
        </g>
      )}

      {links.map((link) => {
        const from = model.siteById.get(link.from);
        const to = model.siteById.get(link.to);
        if (!from || !to) return null;
        const parts = splitAtlasConnector(geometry, from, to, { greatCircle: true });
        const selected = selection?.kind === 'link' && selection.id === link.id;
        const trial = link.kind === 'reported-trial';
        const className = `atlas-link atlas-link--${trial ? 'trial' : 'measure'}${selected ? ' is-selected' : ''}`;
        const tabIndex = focusOrder.findIndex((t) => t.kind === 'link' && t.id === link.id) + 1;

        return (
          <g
            key={link.id}
            role="button"
            tabIndex={tabIndex > 0 ? tabIndex : 0}
            onFocus={() => onHover({ kind: 'link', id: link.id })}
            onClick={() => onSelect({ kind: 'link', id: link.id })}
            onKeyDown={(event) => activateTarget(event, () => onSelect({ kind: 'link', id: link.id }))}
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
            {trial &&
              (() => {
                const points = parts.flatMap((part) => part.points);
                const a = points[Math.floor((points.length - 1) / 2)]!;
                const b = points[Math.ceil((points.length - 1) / 2)]!;
                const labelText =
                  selected && link.capacityGbps && link.reportedDistanceKm
                    ? `${link.capacityGbps} Gb/s · ${link.reportedDistanceKm.toLocaleString('en-US')} km`
                    : 'Schematic';
                const spot = labelSpot((a.x + b.x) / 2, (a.y + b.y) / 2, labelText, bounds);
                return (
                  <text
                    className={`atlas-link-label${selected ? ' is-selected' : ''}`}
                    x={spot.x}
                    y={spot.y - 2}
                    textAnchor={spot.anchor}
                  >
                    {labelText}
                  </text>
                );
              })()}
          </g>
        );
      })}

      {sites
        .filter((site) => !clusteredIds.has(site.id) && !(selection?.kind === 'site' && selection.id === site.id))
        .map((site) => {
          const point = projectAtlasPoint(geometry, site.lon, site.lat);
          const showLabel =
            ALWAYS_LABEL.includes(site.kind) ||
            (hover?.kind === 'site' && hover.id === site.id);
          const tabIndex = focusOrder.findIndex((t) => t.kind === 'site' && t.id === site.id) + 1;
          return (
            <SiteMarker
              key={site.id}
              site={site}
              x={point.x}
              y={point.y}
              bounds={bounds}
              selected={false}
              hovered={hover?.kind === 'site' && hover.id === site.id}
              showLabel={showLabel}
              tabIndex={tabIndex > 0 ? tabIndex : 0}
              onKeyFocus={() => onHover({ kind: 'site', id: site.id })}
              onEnter={() => onHover({ kind: 'site', id: site.id })}
              onLeave={() => onHover(null)}
              onSelect={() => onSelect({ kind: 'site', id: site.id })}
            />
          );
        })}

      {clusters.map((cluster) => {
        const selected = selection?.kind === 'cluster' && selection.id === cluster.id;
        const tabIndex = focusOrder.findIndex((t) => t.kind === 'cluster' && t.id === cluster.id) + 1;
        return (
          <g
            key={cluster.id}
            className={`atlas-cluster${selected ? ' is-selected' : ''}`}
            role="button"
            tabIndex={tabIndex > 0 ? tabIndex : 0}
            onClick={() => onSelect({ kind: 'cluster', id: cluster.id })}
            onKeyDown={(event) => activateTarget(event, () => onSelect({ kind: 'cluster', id: cluster.id }))}
            onPointerEnter={() => onHover({ kind: 'cluster', id: cluster.id })}
            onPointerLeave={() => onHover(null)}
          >
            <title>{cluster.label}</title>
            {selected && <circle className="atlas-cluster-ring" cx={cluster.x} cy={cluster.y} r={21} />}
            <circle className="atlas-cluster-dot" cx={cluster.x} cy={cluster.y} r={14} />
            <text className="atlas-cluster-count" x={cluster.x} y={cluster.y + 4.5}>
              {cluster.ids.length}
            </text>
          </g>
        );
      })}

      {sites
        .filter((site) => selection?.kind === 'site' && selection.id === site.id)
        .map((site) => {
          const point = projectAtlasPoint(geometry, site.lon, site.lat);
          const showLabel = ALWAYS_LABEL.includes(site.kind) || true;
          const tabIndex = focusOrder.findIndex((t) => t.kind === 'site' && t.id === site.id) + 1;
          return (
            <g key={site.id} pointerEvents={clusteredIds.has(site.id) ? 'none' : undefined}>
              <SiteMarker
                site={site}
                x={point.x}
                y={point.y}
                bounds={bounds}
                selected
                hovered={hover?.kind === 'site' && hover.id === site.id}
                showLabel={showLabel}
                tabIndex={tabIndex > 0 ? tabIndex : 0}
                onKeyFocus={() => onHover({ kind: 'site', id: site.id })}
                onEnter={() => onHover({ kind: 'site', id: site.id })}
                onLeave={() => onHover(null)}
                onSelect={() => onSelect({ kind: 'site', id: site.id })}
              />
            </g>
          );
        })}
    </svg>
  );
}