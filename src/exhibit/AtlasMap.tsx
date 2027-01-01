import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { atlasEvidenceConnector, graticuleLines, projectAtlasPoint, sitesInView, splitAtlasConnector } from '../lib/atlas';
import type { AtlasKind, AtlasModel, AtlasSite, AtlasViewId } from '../lib/atlas';
import { atlasCamera, atlasLabel, type Rect } from './atlas-layout';

export const ATLAS_CLUSTER_GROUPS = [
  {
    id: 'mid-atlantic',
    label: 'Virginia / Maryland',
    ids: ['ciena-fulton', 'ciena-hanover', 'baltimore-metro', 'ashburn', 'columbia', 'aws-us-east-1', 'azure-eastus', 'virginia-beach-landing'],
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
  'baltimore-metro', 'virginia-beach-landing', 'mbc-salisbury', 'mbc-annapolis', 'mbc-frederick', 'mbc-hagerstown',
  'noaa-suitland', 'noaa-silver-spring', 'noaa-college-park', 'noaa-mclean', 'dc-corridor', 'ciena-fulton', 'ciena-hanover',
]);
const VIEW_TITLE = { world: 'World', us: 'United States', midatlantic: 'Mid-Atlantic', pacific: 'Pacific' };
const MARKERS: Record<AtlasKind, 'circle' | 'ring' | 'diamond' | 'square'> = {
  hq: 'circle', office: 'ring', 'cloud-region': 'square', 'model-origin': 'ring', 'measurement-vantage': 'diamond', 'trial-proxy': 'diamond',
};

function siteVisible(site: AtlasSite, layers: AtlasLayerState): boolean {
  const flags = [];
  if (site.kind === 'hq' || site.kind === 'office') flags.push(layers.vendorOffices);
  if (site.kind === 'cloud-region') flags.push(layers.cloud);
  if (site.kind === 'measurement-vantage' || site.kind === 'model-origin' || site.id === 'ashburn') flags.push(layers.measurements);
  if (MARYLAND_FIBER_IDS.has(site.id)) flags.push(layers.marylandFiber);
  if (site.kind === 'trial-proxy') flags.push(layers.subseaTrials);
  return !flags.length || flags.some(Boolean);
}

function selectOnKey(event: KeyboardEvent, select: () => void) {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  select();
}

type Point = { x: number; y: number };
const pointList = (points: Point[]) => points.map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const boxAt = ({ x, y }: Point, r: number): Rect => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 });

export function AtlasMap({ view, model, layers, selection, frameSelection, hover, onSelect, onHover }: {
  view: AtlasViewId;
  model: AtlasModel;
  layers: AtlasLayerState;
  selection: AtlasTarget | null;
  frameSelection: boolean;
  hover: AtlasTarget | null;
  onSelect: (target: AtlasTarget) => void;
  onHover: (target: AtlasTarget | null) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const worldOverview = view === 'world' && !frameSelection;
  const [size, setSize] = useState({ width: 640, height: 340 });
  useLayoutEffect(() => {
    const element = svg.current!;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width && height) setSize({ width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [worldOverview]);

  const { width, height } = size;
  const geometry = model.geometry.views[view];
  const sitePoints = sitesInView(view, geometry, model.data.sites).filter((site) => siteVisible(site, layers))
    .map((site) => ({ ...site, point: projectAtlasPoint(geometry, site.lon, site.lat) }));
  const visible = new Set(sitePoints.map((site) => site.id));
  const links = model.data.links.flatMap((link) => {
    if (!visible.has(link.from) || !visible.has(link.to)) return [];
    const kind = link.kind === 'measurement' ? 'measure' : link.kind === 'reported-trial' ? 'trial' : 'corridor';
    const shown = kind === 'measure' ? layers.measurements : link.kind === 'middle-mile' ? layers.marylandFiber : layers.subseaTrials;
    if (!shown) return [];
    const from = model.siteById.get(link.from)!;
    const to = model.siteById.get(link.to)!;
    const parts = atlasEvidenceConnector(view, geometry, from, to, link.kind);
    return [{ ...link, kind, parts, name: `${kind === 'measure' ? 'Measured TLS' : `Reported ${kind}`}: ${from.label} to ${to.label}` }];
  });

  const route = links.find((link) => selection?.kind === 'link' && link.id === selection.id);
  const endpoints = new Set(route ? [route.from, route.to] : []);
  const routePoints = frameSelection && route ? route.parts.flatMap((part) => part.points) : [];
  const camera = atlasCamera(geometry.viewBox, width, height, routePoints);
  const toScreen = ({ x, y }: Point) => ({ x: x * camera.scale + camera.x, y: y * camera.scale + camera.y });
  const sites = sitePoints.map((site) => ({ ...site, point: toScreen(site.point) })).filter(({ point }) =>
    point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height,
  );
  const inFrame = new Set(sites.map((site) => site.id));
  const clusters = view === 'midatlantic' ? [] : ATLAS_CLUSTER_GROUPS.filter((group) =>
    group.ids.every((id) => inFrame.has(id) && !endpoints.has(id) && !(selection?.kind === 'site' && selection.id === id)),
  ).map((group) => {
    const points = sites.filter((site) => group.ids.includes(site.id)).map((site) => site.point);
    return {
      ...group,
      point: { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length },
    };
  });
  const clusteredIds = new Set(clusters.flatMap((cluster) => cluster.ids));
  const markers = sites.filter((site) => !clusteredIds.has(site.id));
  const drawnLinks = links.filter((link) => inFrame.has(link.from) || inFrame.has(link.to));

  // The story's made-up service bows away from the measured line that joins the same two cities.
  const [ashburn, columbia] = ['ashburn', 'columbia'].map((id) => markers.find((site) => site.id === id)?.point);
  const modeled = view === 'midatlantic' && ashburn && columbia
    ? { from: ashburn, to: columbia, bend: { x: (ashburn.x + columbia.x) / 2 - (columbia.y - ashburn.y) * -.25, y: (ashburn.y + columbia.y) / 2 + (columbia.x - ashburn.x) * -.25 } }
    : null;

  const occupied: Rect[] = [...markers.map(({ point }) => boxAt(point, 7)), ...clusters.map(({ point }) => boxAt(point, 14))];
  for (const part of route?.parts ?? []) {
    for (const point of part.points) occupied.push(boxAt(toScreen(point), 5));
  }
  const active = [...markers, ...clusters].filter((item) => item.id === selection?.id || item.id === hover?.id);
  const labeled = Array.from(new Set([...markers.filter((site) => endpoints.has(site.id)), ...active]));
  const labels: { item: (typeof labeled)[number]; box: NonNullable<ReturnType<typeof atlasLabel>>; leader: Rect }[] = [];
  for (const item of labeled) {
    const box = atlasLabel(item.point, item.label, width, height, occupied, labels);
    if (!box) continue;
    occupied.push(box);
    labels.push({ item, box, leader: box.leader });
  }

  const focusOrder: AtlasTarget[] = [
    ...drawnLinks.map(({ id }) => ({ kind: 'link' as const, id })),
    ...markers.map(({ id }) => ({ kind: 'site' as const, id })),
    ...clusters.map(({ id }) => ({ kind: 'cluster' as const, id })),
  ];
  const moveFocus = (event: KeyboardEvent<SVGSVGElement>) => {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!delta || !focusOrder.length) return;
    const current = focusOrder.findIndex((item) => item.kind === selection?.kind && item.id === selection.id);
    const base = current === -1 ? (delta > 0 ? -1 : 0) : current;
    const next = focusOrder[(base + delta + focusOrder.length) % focusOrder.length]!;
    event.currentTarget.focus({ preventScroll: true });
    onSelect(next);
    event.preventDefault();
  };
  const interactive = (kind: AtlasTarget['kind'], id: string, name: string) => {
    const target = { kind, id };
    const select = () => onSelect(target);
    return {
      role: 'button', tabIndex: 0, 'aria-label': name,
      'aria-pressed': selection?.kind === kind && selection.id === id,
      onFocus: () => onHover(target), onBlur: () => onHover(null),
      onPointerEnter: () => onHover(target), onPointerLeave: () => onHover(null),
      onClick: select, onKeyDown: (event: KeyboardEvent) => selectOnKey(event, select),
    };
  };
  const nearestSite = (event: MouseEvent<SVGGElement>): AtlasTarget => {
    const box = svg.current!.getBoundingClientRect();
    const x = (event.clientX - box.left) * width / box.width;
    const y = (event.clientY - box.top) * height / box.height;
    const distance = (point: Point) => Math.hypot(point.x - x, point.y - y);
    const nearest = markers.reduce((best, site) => distance(site.point) < distance(best.point) ? site : best);
    return { kind: 'site', id: nearest.id };
  };

  return (
    <svg ref={svg} className="atlas-svg" data-overview={worldOverview ? 'world' : undefined} data-inspecting={selection?.kind}
      viewBox={`0 0 ${width} ${height}`} role="group"
      aria-label={`${VIEW_TITLE[view]} map of the Atlas`} tabIndex={0} onKeyDown={moveFocus}>
      <desc>Natural Earth base map. All connectors are schematic. Use the arrow keys to browse routes and locations, or open the location list.</desc>
      <g transform={`translate(${camera.x} ${camera.y}) scale(${camera.scale})`} aria-hidden="true">
        <g className="atlas-land">{geometry.land.map((d, index) => <path key={index} d={d} />)}</g>
        {geometry.states && <g className="atlas-states">{geometry.states.map((d, index) => <path key={index} d={d} />)}</g>}
        <g className="atlas-graticule">
          {graticuleLines(geometry, view === 'midatlantic' ? 0.5 : 0).map((line, index) =>
            splitAtlasConnector(geometry, line.lonLat[0]!, line.lonLat[1]!, { greatCircle: false }).map((part, partIndex) =>
              <polyline key={`${index}-${partIndex}`} points={pointList(part.points)} />))}
        </g>
      </g>

      {[...drawnLinks.filter((link) => link !== route), ...drawnLinks.filter((link) => link === route)].map((link) => (
        <g key={link.id} {...interactive('link', link.id, link.name)}>
          {link.parts.map((part, index) => {
            const points = pointList(part.points.map(toScreen));
            return <g key={index}>
              <polyline className="atlas-link-hit" points={points} />
              {link === route && <polyline className="atlas-selected-halo" points={points} />}
              <polyline className={`atlas-link atlas-link--${link.kind}${link === route ? ' is-selected' : ''}`} points={points} />
            </g>;
          })}
        </g>
      ))}

      {modeled && (
        <g className="atlas-story-route" role="img" aria-label="Modeled, not real: the story’s service from Ashburn to Columbia">
          <path className="atlas-modeled" d={`M${modeled.from.x} ${modeled.from.y} Q${modeled.bend.x} ${modeled.bend.y} ${modeled.to.x} ${modeled.to.y}`} />
          <text x={modeled.from.x - 12} y={modeled.from.y + 4} textAnchor="end">modeled</text>
        </g>
      )}

      {markers.map((site) => {
        const { x, y } = site.point;
        const shape = MARKERS[site.kind];
        return (
          <g key={site.id} className="atlas-marker" data-endpoint={endpoints.has(site.id)} {...interactive('site', site.id, site.label)}
            onClick={(event) => onSelect(event.detail ? nearestSite(event) : { kind: 'site', id: site.id })}
            onPointerMove={(event) => { if (event.pointerType === 'mouse') onHover(nearestSite(event)); }}>
            <circle className="atlas-marker-hit" cx={x} cy={y} r="22" />
            <circle className="atlas-marker-ring" cx={x} cy={y} r="9" />
            {shape === 'square' ? <rect className="atlas-marker-shape" x={x - 4} y={y - 4} width="8" height="8" />
              : shape === 'diamond' ? <path className="atlas-marker-shape" d={`M${x} ${y - 5}l5 5 -5 5 -5 -5Z`} />
                : <circle className={`atlas-marker-shape${shape === 'ring' ? ' atlas-marker-shape--open' : ''}`} cx={x} cy={y} r="4.5" />}
            {endpoints.has(site.id) && <g className="atlas-endpoint-tag" aria-hidden="true">
              <circle cx={x} cy={y} r="10" />
              <text x={x} y={y + 4} textAnchor="middle">{site.id === route?.from ? 'A' : 'B'}</text>
            </g>}
          </g>
        );
      })}
      {clusters.map((cluster) => (
        <g key={cluster.id} className="atlas-marker atlas-cluster" {...interactive('cluster', cluster.id, cluster.label)}>
          <circle className="atlas-marker-hit" cx={cluster.point.x} cy={cluster.point.y} r="22" />
          <circle className="atlas-cluster-dot" cx={cluster.point.x} cy={cluster.point.y} r="13" />
          <text className="atlas-cluster-count" x={cluster.point.x} y={cluster.point.y + 4}>{cluster.ids.length}</text>
        </g>
      ))}

      <g className="atlas-labels" aria-hidden="true">
        {labels.map(({ item, box }) => (
          <g key={item.id} className={endpoints.has(item.id) ? 'atlas-endpoint-label' : undefined}>
            <line className="atlas-marker-leader" x1={item.point.x} y1={item.point.y} x2={box.end.x} y2={box.end.y} />
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="3" />
            <text className="atlas-marker-label" x={box.x + 7} y={box.y + 16}>
              {box.lines.map((line, index) => <tspan key={index} x={box.x + 7} dy={index ? 17 : 0}>{line}</tspan>)}
            </text>
          </g>
        ))}
      </g>
    </svg>
  );
}
