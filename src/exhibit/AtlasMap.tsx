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
const LABEL_LINE = 15;

type LabelAnchor = 'start' | 'middle' | 'end';

type LabelPlacement = { x: number; y: number; anchor: LabelAnchor };

type LabelRect = { left: number; right: number; top: number; bottom: number };

function labelRect(placement: LabelPlacement, text: string): LabelRect {
  const width = text.length * LABEL_CHAR;
  let left: number;
  let right: number;
  if (placement.anchor === 'start') {
    left = placement.x;
    right = placement.x + width;
  } else if (placement.anchor === 'end') {
    right = placement.x;
    left = placement.x - width;
  } else {
    const half = width / 2;
    left = placement.x - half;
    right = placement.x + half;
  }
  return {
    left,
    right,
    top: placement.y - LABEL_LINE,
    bottom: placement.y + 3,
  };
}

function rectsOverlap(a: LabelRect, b: LabelRect, gap = 5): boolean {
  return !(
    a.right + gap < b.left ||
    b.right + gap < a.left ||
    a.bottom + gap < b.top ||
    b.bottom + gap < a.top
  );
}

function labelSpot(
  x: number,
  y: number,
  text: string,
  bounds: LabelBounds,
  avoid: LabelRect[] = [],
): LabelPlacement {
  const pad = 10;
  const maxWidth = bounds.right - bounds.left - pad * 2;
  const width = Math.min(text.length * LABEL_CHAR, maxWidth);
  const half = width / 2;

  const horizontal: Array<{ anchor: LabelAnchor; lx: number }> = [];
  const pushH = (anchor: LabelAnchor, lx: number) => {
    const clamped =
      anchor === 'start'
        ? Math.max(bounds.left + pad, Math.min(lx, bounds.right - pad - width))
        : anchor === 'end'
          ? Math.min(bounds.right - pad, Math.max(lx, bounds.left + pad + width))
          : Math.max(bounds.left + pad + half, Math.min(lx, bounds.right - pad - half));
    horizontal.push({ anchor, lx: clamped });
  };

  if (x + half <= bounds.right - pad && x - half >= bounds.left + pad) {
    pushH('middle', x);
  } else if (x + width <= bounds.right - pad) {
    pushH('start', Math.max(x + 6, bounds.left + pad));
  } else if (x - width >= bounds.left + pad) {
    pushH('end', Math.min(x - 6, bounds.right - pad));
  } else {
    pushH('start', bounds.left + pad);
    pushH('end', bounds.right - pad);
  }

  const vertical = [y - 14, y + 22, y - 28, y + 34, y - 42, y - 56, y + 48, y + 60];

  for (const ly of vertical) {
    if (ly - LABEL_LINE < bounds.top + pad || ly > bounds.bottom - pad) continue;
    for (const { anchor, lx } of horizontal) {
      const placement: LabelPlacement = { x: lx, y: ly, anchor };
      const rect = labelRect(placement, text);
      if (rect.left < bounds.left + pad || rect.right > bounds.right - pad) continue;
      if (!avoid.some((other) => rectsOverlap(rect, other))) return placement;
    }
  }

  const fallback = horizontal[0] ?? { anchor: 'middle' as const, lx: x };
  let ly = y - 14;
  if (y < bounds.top + 28) ly = y + 24;
  else if (y > bounds.bottom - 22) ly = y - 18;
  return { x: fallback.lx, y: ly, anchor: fallback.anchor };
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
  labelPlacement,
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
  labelPlacement?: LabelPlacement;
  tabIndex: number;
  onEnter: () => void;
  onLeave: () => void;
  onSelect: () => void;
  onKeyFocus: () => void;
}) {
  const r = markerRadius(site.kind);
  const open = site.kind === 'office' || site.kind === 'model-origin' || site.kind === 'trial-proxy';
  const shapeClass = `atlas-marker-shape${open ? ' atlas-marker-shape--open' : ''}`;
  const label = showLabel
    ? (labelPlacement ?? labelSpot(x, y, site.label, bounds, []))
    : null;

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
      {label && Math.hypot(label.x - x, label.y - y) > 32 &&
        <line className="atlas-marker-leader" x1={x} y1={y} x2={label.x} y2={label.y + 4} />}
      {shape}
      {showLabel && label ? (
        <text className="atlas-marker-label" x={label.x} y={label.y} textAnchor={label.anchor}>
          {site.label}
        </text>
      ) : null}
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
  ).map((link) => {
    const from = model.siteById.get(link.from)!;
    const to = model.siteById.get(link.to)!;
    return { ...link, from, to, parts: splitAtlasConnector(geometry, from, to, { greatCircle: true }) };
  });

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

  // Always-on labels reserve screen space greedily; hover, focus and selection still label any site.
  const placedLabels: LabelRect[] = clusters.map((c) => ({
    left: c.x - 40,
    right: c.x + 40,
    top: c.y - 22,
    bottom: c.y + 22,
  }));
  if (view === 'midatlantic') {
    for (const site of sites) {
      const { x, y } = projectAtlasPoint(geometry, site.lon, site.lat);
      const r = markerRadius(site.kind) + 4;
      placedLabels.push({ left: x - r, right: x + r, top: y - r, bottom: y + r });
    }
    // Keep permanent labels off the dense Maryland routes as well as off the map pins.
    for (const link of links) {
      for (const { points } of link.parts) {
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1]!;
          const b = points[i]!;
          const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 10));
          for (let j = 0; j <= steps; j++) {
            const x = a.x + (b.x - a.x) * j / steps;
            const y = a.y + (b.y - a.y) * j / steps;
            placedLabels.push({ left: x - 5, right: x + 5, top: y - 5, bottom: y + 5 });
          }
        }
      }
    }
  }

  const alwaysLabelSites = sites
    .filter((site) => ALWAYS_LABEL.includes(site.kind) && !clusteredIds.has(site.id))
    .map((site) => ({
      site,
      point: projectAtlasPoint(geometry, site.lon, site.lat),
    }))
    .sort(
      (a, b) =>
        (a.site.kind === 'hq' ? 0 : 1) - (b.site.kind === 'hq' ? 0 : 1) ||
        b.site.label.length - a.site.label.length,
    );

  const alwaysShowLabel = new Set<string>();
  const pinnedLabelSpot = new Map<string, LabelPlacement>();
  for (const { site, point } of alwaysLabelSites) {
    // Give the headquarters its own callout above the crossing of the Maryland corridors.
    const hq = view === 'midatlantic' && site.id === 'ciena-fulton';
    const spot = labelSpot(point.x + (hq ? 66 : 0), point.y - (hq ? 55 : 0), site.label, bounds, placedLabels);
    const rect = labelRect(spot, site.label);
    if (placedLabels.some((other) => rectsOverlap(rect, other, 3))) continue;
    placedLabels.push(rect);
    alwaysShowLabel.add(site.id);
    pinnedLabelSpot.set(site.id, spot);
  }

  const labelAvoidBase = placedLabels;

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
      role="group"
      aria-label={`${VIEW_TITLE[view]} map of the Atlas`}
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
        const { from, to, parts } = link;
        const selected = selection?.kind === 'link' && selection.id === link.id;
        const trial = link.kind === 'reported-trial';
        const kind = trial ? 'trial' : link.kind === 'measurement' ? 'measure' : 'corridor';
        const className = `atlas-link atlas-link--${kind}${selected ? ' signal-line is-selected' : ''}`;
        const name = `${kind === 'measure' ? 'Measured TLS' : `Reported ${kind}`}: ${from.label} to ${to.label}`;

        return (
          <g
            key={link.id}
            role="button"
            tabIndex={0}
            aria-label={name}
            aria-pressed={selected}
            onFocus={() => onHover({ kind: 'link', id: link.id })}
            onClick={() => onSelect({ kind: 'link', id: link.id })}
            onKeyDown={(event) => activateTarget(event, () => onSelect({ kind: 'link', id: link.id }))}
            onPointerEnter={() => onHover({ kind: 'link', id: link.id })}
            onPointerLeave={() => onHover(null)}
          >
            <title>{name}</title>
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
            {selected && parts.map((part, index) => (
              <polyline key={`pulse-${index}`} className="signal-pulse" pathLength="100"
                points={part.points.map((p) => `${round(p.x)},${round(p.y)}`).join(' ')} />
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
                const spot = labelSpot((a.x + b.x) / 2, (a.y + b.y) / 2, labelText, bounds, labelAvoidBase);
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
          const hoveredSite = hover?.kind === 'site' && hover.id === site.id;
          const showLabel = alwaysShowLabel.has(site.id) || hoveredSite;
          const hoverOnly = showLabel && !alwaysShowLabel.has(site.id);
          const placement =
            pinnedLabelSpot.get(site.id) ??
            (hoverOnly ? labelSpot(point.x, point.y, site.label, bounds, labelAvoidBase) : undefined);
          return (
            <SiteMarker
              key={site.id}
              site={site}
              x={point.x}
              y={point.y}
              bounds={bounds}
              selected={false}
              hovered={hoveredSite}
              showLabel={showLabel}
              labelPlacement={placement}
              tabIndex={0}
              onKeyFocus={() => onHover({ kind: 'site', id: site.id })}
              onEnter={() => onHover({ kind: 'site', id: site.id })}
              onLeave={() => onHover(null)}
              onSelect={() => onSelect({ kind: 'site', id: site.id })}
            />
          );
        })}

      {clusters.map((cluster) => {
        const selected = selection?.kind === 'cluster' && selection.id === cluster.id;
        const hovered = hover?.kind === 'cluster' && hover.id === cluster.id;
        const showName = selected || hovered;
        const nameSpot = showName
          ? labelSpot(cluster.x, cluster.y, cluster.label, bounds, labelAvoidBase)
          : null;
        return (
          <g
            key={cluster.id}
            className={`atlas-cluster${selected ? ' is-selected' : ''}${hovered ? ' is-hover' : ''}`}
            role="button"
            tabIndex={0}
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
            {nameSpot ? (
              <text
                className="atlas-marker-label atlas-cluster-name"
                x={nameSpot.x}
                y={nameSpot.y}
                textAnchor={nameSpot.anchor}
              >
                {cluster.label}
              </text>
            ) : null}
          </g>
        );
      })}

      {sites
        .filter((site) => selection?.kind === 'site' && selection.id === site.id)
        .map((site) => {
          const point = projectAtlasPoint(geometry, site.lon, site.lat);
          const showLabel = true;
          const placement =
            pinnedLabelSpot.get(site.id) ??
            labelSpot(point.x, point.y, site.label, bounds, labelAvoidBase);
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
                labelPlacement={placement}
                 tabIndex={0}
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
