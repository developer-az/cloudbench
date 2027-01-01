import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { atlasEvidenceConnector, graticuleLines, projectAtlasPoint, sitesInView, splitAtlasConnector } from '../lib/atlas';
import type { AtlasKind, AtlasModel, AtlasSite, AtlasViewId } from '../lib/atlas';
import { flagFile, logoFile, SymbolPath } from './AtlasMark';
import { LOGO_SHAPE, orgOf, pinLogo, placeMark, type OrgId } from './atlas-marks';
import { atlasCamera, atlasLabel, atlasPinGroups, manualCamera, MAX_ZOOM, moveCamera, type Camera, type ManualCamera, type Rect } from './atlas-layout';

const KNOWN: AtlasKind[] = ['hq', 'office', 'cloud-region', 'measurement-vantage', 'model-origin', 'trial-proxy'];
const shortName = (label: string) => label.replace(/\s*\(.*\)$/, '');

export type AtlasTarget = { kind: 'site' | 'link'; id: string } |
  { kind: 'cluster'; id: string; ids: string[]; label: string };

/** What the map is fitted to: a route, some places, or (empty) the whole region. A new object refits the map. */
export type AtlasFrame = { link?: string; sites?: string[] };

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

export function siteVisible(site: AtlasSite, layers: AtlasLayerState, org?: OrgId): boolean {
  if (org) return orgOf(site) === org;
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

/** Glide between two cameras on the same map, so a zoom shows where it went. */
function useGlide(target: Camera, key: string, instant: { current: boolean }): Camera {
  const shown = useRef({ key, camera: target });
  const [, redraw] = useState(0);
  useLayoutEffect(() => {
    const show = (camera: Camera) => { shown.current = { key, camera }; redraw((n) => n + 1); };
    const from = shown.current;
    if (from.camera.scale === target.scale && from.camera.x === target.x && from.camera.y === target.y && from.key === key) return;
    if (from.key !== key || instant.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(target);
    let frame = 0;
    let start = 0;
    const ratio = target.scale / from.camera.scale;
    const step = (now: number) => {
      start ||= now;
      const t = Math.min(1, (now - start) / 420);
      const eased = 1 - (1 - t) ** 3;
      const scale = from.camera.scale * ratio ** eased;
      // Tie the shift to the scale so the destination moves in a straight line on screen.
      const p = Math.abs(ratio - 1) < .001 ? eased : (1 - from.camera.scale / scale) / (1 - 1 / ratio);
      const at = (a: number, b: number) => (a / from.camera.scale * (1 - p) + b / target.scale * p) * scale;
      show(t === 1 ? target : { scale, x: at(from.camera.x, target.x), y: at(from.camera.y, target.y) });
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [key, target.scale, target.x, target.y]);
  return shown.current.key === key ? shown.current.camera : target;
}

export function AtlasMap({ view, model, layers, selection, frame, hover, onSelect, onHover, onWhole, onBroader, onClear, org, children }: {
  view: AtlasViewId;
  model: AtlasModel;
  layers: AtlasLayerState;
  selection: AtlasTarget | null;
  frame: AtlasFrame;
  hover: AtlasTarget | null;
  onSelect: (target: AtlasTarget, reveal?: boolean) => void;
  onHover: (target: AtlasTarget | null) => void;
  /** Fit the whole region again. */
  onWhole: () => void;
  /** Step out to the next larger region, when there is one. */
  onBroader?: () => void;
  /** Let go of whatever is selected. */
  onClear: () => void;
  /** Show one organization only. */
  org?: OrgId;
  children?: ReactNode;
}) {
  const svg = useRef<SVGSVGElement>(null);
  // A mouse can hit pins that a fingertip would need grouped.
  const [fine] = useState(() => window.matchMedia('(pointer: fine)').matches);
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
  }, []);

  const { width, height } = size;
  const geometry = model.geometry.views[view];
  const sitePoints = sitesInView(view, geometry, model.data.sites).filter((site) => siteVisible(site, layers, org))
    .map((site) => ({ ...site, point: projectAtlasPoint(geometry, site.lon, site.lat) }));
  const visible = new Set(sitePoints.map((site) => site.id));
  const links = model.data.links.flatMap((link) => {
    if (!visible.has(link.from) || !visible.has(link.to)) return [];
    const kind = link.kind === 'measurement' ? 'measure' : link.kind === 'reported-trial' ? 'trial' : 'corridor';
    const shown = org ? true : kind === 'measure' ? layers.measurements : link.kind === 'middle-mile' ? layers.marylandFiber : layers.subseaTrials;
    if (!shown) return [];
    const from = model.siteById.get(link.from)!;
    const to = model.siteById.get(link.to)!;
    const parts = atlasEvidenceConnector(view, geometry, from, to, link.kind);
    return [{ ...link, kind, parts, name: `${kind === 'measure' ? 'Measured TLS' : `Reported ${kind}`}: ${from.label} to ${to.label}` }];
  });

  const route = links.find((link) => selection?.kind === 'link' && link.id === selection.id);
  const endpoints = new Set(route ? [route.from, route.to] : []);
  const framePoints = frame.link ? links.find((link) => link.id === frame.link)?.parts.flatMap((part) => part.points) ?? []
    : sitePoints.filter((site) => frame.sites?.includes(site.id)).map((site) => site.point);
  const fitted = atlasCamera(geometry.viewBox, width, height, framePoints, (frame.sites?.length ?? 0) > 1 ? 12 : 4);
  // A hand-moved camera lasts until the region or the fitted selection changes.
  const [manual, setManual] = useState<(ManualCamera & { view: AtlasViewId; frame: AtlasFrame }) | null>(null);
  const moved = manual?.view === view && manual.frame === frame ? manual : null;
  const instant = useRef(false);
  const target = moved ? manualCamera(geometry.viewBox, width, height, moved) : fitted;
  const camera = useGlide(target, `${view}:${width}x${height}`, instant);
  const base = Math.min(width / geometry.viewBox[2], height / geometry.viewBox[3]);
  const zoom = target.scale / base;

  // Several drag events can land before the next render, so each one builds on the last.
  const live = useRef(camera);
  live.current = camera;
  const move = (change: Parameters<typeof moveCamera>[4], direct = false) => {
    instant.current = direct;
    const next = moveCamera(geometry.viewBox, width, height, direct ? live.current : target, change);
    if (direct) live.current = manualCamera(geometry.viewBox, width, height, next);
    setManual({ ...next, view, frame });
  };
  const zoomIn = () => {
    const chosen = selection?.kind === 'site' ? sitePoints.find((site) => site.id === selection.id)?.point : undefined;
    const anchor = chosen && { x: chosen.x * target.scale + target.x, y: chosen.y * target.scale + target.y };
    const seen = anchor && anchor.x > 0 && anchor.y > 0 && anchor.x < width && anchor.y < height;
    move({ factor: 2, anchor: seen ? anchor : undefined });
  };
  const zoomOut = () => {
    if (zoom > 1.01) move({ factor: .5 });
    else onBroader?.();
  };
  const whole = () => { instant.current = false; setManual(null); onWhole(); };

  // One finger scrolls the page and a plain wheel does too. Two fingers, a trackpad pinch or ⌘/Ctrl + wheel move the map.
  const gesture = useRef(move);
  gesture.current = move;
  useEffect(() => {
    const element = svg.current!;
    let last: { x: number; y: number; spread: number } | null = null;
    const read = ({ touches }: TouchEvent) => {
      const box = element.getBoundingClientRect();
      const [a, b] = [touches[0]!, touches[1]!];
      return { x: (a.clientX + b.clientX) / 2 - box.left, y: (a.clientY + b.clientY) / 2 - box.top,
        spread: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) };
    };
    const onTouch = (event: TouchEvent) => {
      if (event.touches.length !== 2) { last = null; return; }
      event.preventDefault();
      const now = read(event);
      if (last && event.type === 'touchmove') {
        gesture.current({ factor: now.spread / last.spread, anchor: last, by: { x: now.x - last.x, y: now.y - last.y } }, true);
      }
      last = now;
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      gesture.current({ factor: Math.exp(-Math.max(-60, Math.min(60, event.deltaY)) * .01), anchor: { x: event.clientX - box.left, y: event.clientY - box.top } }, true);
    };
    const touches = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    for (const type of touches) element.addEventListener(type, onTouch, { passive: false });
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      for (const type of touches) element.removeEventListener(type, onTouch);
      element.removeEventListener('wheel', onWheel);
    };
  }, []);

  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const onPointerDown = (event: PointerEvent) => {
    dragged.current = false;
    if (event.pointerType !== 'touch' && event.button === 0) drag.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const from = drag.current;
    if (!from) return;
    const by = { x: event.clientX - from.x, y: event.clientY - from.y };
    if (!from.moved && Math.hypot(by.x, by.y) < 5) return;
    if (!from.moved) event.currentTarget.setPointerCapture(event.pointerId);
    dragged.current = true;
    drag.current = { x: event.clientX, y: event.clientY, moved: true };
    move({ by }, true);
  };
  const endDrag = () => { drag.current = null; };

  const toScreen = ({ x, y }: Point) => ({ x: x * camera.scale + camera.x, y: y * camera.scale + camera.y });
  const sites = sitePoints.map((site) => ({ ...site, point: toScreen(site.point) })).filter(({ point }) =>
    point.x >= 0 && point.y >= 0 && point.x <= width && point.y <= height,
  );
  const inFrame = new Set(sites.map((site) => site.id));
  const clusters = atlasPinGroups(sites.filter((site) => !endpoints.has(site.id)
    && !(selection?.kind === 'site' && selection.id === site.id)), fine ? 28 : undefined).filter((group) => group.length > 1).map((group) => {
    const ids = group.map((site) => site.id).sort();
    // Name the group after its best-known place, so a reader can tell which number to open.
    const names = [...group].sort((a, b) => KNOWN.indexOf(a.kind) - KNOWN.indexOf(b.kind)).map((site) => shortName(site.label));
    const points = group.map((site) => site.point);
    return {
      kind: 'cluster' as const, id: ids.join(':'), ids, names, label: `${names[0]} +${ids.length - 1}`,
      point: {
        x: Math.max(23, Math.min(width - 23, points.reduce((sum, p) => sum + p.x, 0) / points.length)),
        y: Math.max(23, Math.min(height - 23, points.reduce((sum, p) => sum + p.y, 0) / points.length)),
      },
    };
  });
  const clusteredIds = new Set(clusters.flatMap((cluster) => cluster.ids));
  const pins = sites.filter((site) => !clusteredIds.has(site.id));
  const taken = [...pins, ...clusters];
  const markers = pins.map((site) => {
    const mark = placeMark(site);
    // A logo needs elbow room to stay readable; in a tight spot the plain symbol stands in and the lists keep the logo.
    const wanted = pinLogo(mark.logo);
    // Square marks fill the pin; wide wordmarks sit on one line inside it.
    const logoHeight = wanted && LOGO_SHAPE[wanted] < 1.6 ? 18 : 14;
    const logoWidth = wanted ? Math.min(44, logoHeight * LOGO_SHAPE[wanted]) : mark.letters ? 28 : 0;
    const chosen = selection?.kind === 'site' && selection.id === site.id;
    const room = chosen || taken.every((other) => other.id === site.id
      || Math.abs(other.point.x - site.point.x) > logoWidth / 2 + 16 || Math.abs(other.point.y - site.point.y) > 24);
    const logo = room ? wanted : undefined;
    const letters = room ? mark.letters : undefined;
    return { ...site, mark, logo, letters, logoHeight, half: logo || letters ? Math.max(12, logoWidth / 2 + 5) : 11 };
  }).sort((a, b) => Number(a.id === selection?.id) - Number(b.id === selection?.id));
  const drawnLinks = links.filter((link) => inFrame.has(link.from) || inFrame.has(link.to));

  // The story's made-up service bows away from the measured line that joins the same two cities.
  const [ashburn, columbia] = ['ashburn', 'columbia'].map((id) => sites.find((site) => site.id === id)?.point);
  const modeled = view === 'midatlantic' && ashburn && columbia
    ? { from: ashburn, to: columbia, bend: { x: (ashburn.x + columbia.x) / 2 - (columbia.y - ashburn.y) * -.25, y: (ashburn.y + columbia.y) / 2 + (columbia.x - ashburn.x) * -.25 } }
    : null;

  // A group shows whose places it holds, as far as there is open map to its right.
  const badges = new Map(clusters.map((cluster) => {
    const { x, y } = cluster.point;
    const logos = [...new Set(cluster.ids.map((id) => pinLogo(placeMark(model.siteById.get(id)!).logo)))]
      .filter((logo) => logo !== undefined).sort((a, b) => Number(b === 'noaa') - Number(a === 'noaa') || LOGO_SHAPE[a] - LOGO_SHAPE[b]);
    const open = Math.min(width - 8, ...taken.filter((other) => other.id !== cluster.id && other.point.x > x && Math.abs(other.point.y - y) < 34)
      .map((other) => other.point.x - 26)) - x - 20;
    return [cluster.id, logos.slice(0, Math.max(0, Math.min(3, Math.floor(open / 26))))] as const;
  }));

  const occupied: Rect[] = [...markers.map(({ point, half }) => ({ x: point.x - half, y: point.y - 12, w: half * 2, h: 24 })), ...clusters.map(({ id, point }) => ({ ...boxAt(point, 14), w: 28 + badges.get(id)!.length * 26 }))];
  for (const part of route?.parts ?? []) {
    for (const point of part.points) occupied.push(boxAt(toScreen(point), 5));
  }
  // Names appear on their own wherever there is room, so zooming in reads like a map and not a puzzle.
  const active = [...markers, ...clusters].filter((item) => item.id === selection?.id || item.id === hover?.id);
  const labeled = Array.from(new Set([...markers.filter((site) => endpoints.has(site.id)), ...active]));
  const labels: { item: (typeof labeled)[number]; box: NonNullable<ReturnType<typeof atlasLabel>>; leader: Rect }[] = [];
  const flagOf = (item: (typeof labeled)[number]) => 'mark' in item && item.mark.country !== 'us' ? item.mark.country : undefined;
  for (const item of labeled) {
    const box = atlasLabel(item.point, item.label, width, height, occupied, labels, undefined, flagOf(item) && 24);
    if (!box) continue;
    occupied.push(box);
    labels.push({ item, box, leader: box.leader });
  }
  for (const item of [...clusters, ...markers]) {
    const group = 'ids' in item;
    if (labeled.includes(item) || (group && item.ids.length > 6)) continue;
    const box = atlasLabel(item.point, shortName(item.label), width, height, occupied, labels, group || item.logo || item.letters ? 34 : 14, flagOf(item) && 24);
    if (!box) continue;
    occupied.push(box);
    labels.push({ item, box, leader: box.leader });
  }

  const focusOrder: AtlasTarget[] = [
    ...drawnLinks.map(({ id }) => ({ kind: 'link' as const, id })),
    ...markers.map(({ id }) => ({ kind: 'site' as const, id })),
    ...clusters.map(({ kind, id, ids, label }) => ({ kind, id, ids, label })),
  ];
  const moveFocus = (event: KeyboardEvent<SVGSVGElement>) => {
    if (event.key === 'Escape' && selection) {
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      return onClear();
    }
    const zoomKey = { '+': zoomIn, '=': zoomIn, '-': zoomOut, '0': whole }[event.key];
    if (zoomKey && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      return zoomKey();
    }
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
  const interactive = (target: AtlasTarget, name: string) => {
    const { kind, id } = target;
    const select = () => onSelect(target, kind === 'cluster');
    return {
      role: 'button', tabIndex: 0, 'aria-label': name,
      'aria-pressed': selection?.kind === kind && selection.id === id,
      onFocus: () => onHover(target), onBlur: () => onHover(null),
      onPointerEnter: () => onHover(target), onPointerLeave: () => onHover(null),
      onClick: select, onKeyDown: (event: KeyboardEvent) => selectOnKey(event, select),
    };
  };

  return (<>
    <div className="atlas-zoom" role="group" aria-label="Move around the map">
      {children}
      <button type="button" aria-label="Zoom out" aria-disabled={zoom <= 1.01 && !onBroader} onClick={zoomOut}>−</button>
      <output aria-label="Zoom level">{zoom < 9.95 ? zoom.toFixed(1) : Math.round(zoom)}×</output>
      <button type="button" aria-label="Zoom in" aria-disabled={zoom >= MAX_ZOOM - .01} onClick={zoomIn}>+</button>
      <button type="button" aria-disabled={zoom <= 1.01} onClick={whole}>Show all</button>
    </div>
    <svg ref={svg} className="atlas-svg" data-inspecting={selection?.kind}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
      onClickCapture={(event) => { if (dragged.current) { event.stopPropagation(); dragged.current = false; } }}
      onClick={(event) => { if (selection && !(event.target as Element).closest('[role="button"]')) onClear(); }}
      viewBox={`0 0 ${width} ${height}`} role="group"
      aria-label={`${VIEW_TITLE[view]} map of the Atlas`} tabIndex={0} onKeyDown={moveFocus}>
      <desc>Natural Earth base map. All connectors are schematic. Use the arrow keys to browse routes and locations, plus and minus to zoom, zero to show the whole region, and Escape to clear the selection.</desc>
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
        <g key={link.id} {...interactive({ kind: 'link', id: link.id }, link.name)}>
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

      <g aria-hidden="true">
        {labels.map(({ item, box }) => <line key={item.id} className="atlas-marker-leader" x1={item.point.x} y1={item.point.y} x2={box.end.x} y2={box.end.y} />)}
      </g>
      {clusters.map((cluster) => (
        <g key={cluster.id} className="atlas-marker atlas-cluster" {...interactive(cluster, `${cluster.ids.length} places: ${cluster.names.join(', ')}. Zoom in and list them.`)}>
          <circle className="atlas-marker-hit" cx={cluster.point.x} cy={cluster.point.y} r="23" />
          {badges.get(cluster.id)!.length > 0 && <rect className="atlas-pin" x={cluster.point.x - 17} y={cluster.point.y - 14} width={38 + badges.get(cluster.id)!.length * 26} height="28" rx="14" />}
          {badges.get(cluster.id)!.map((logo, index) => <image key={logo} href={logoFile(logo)} x={cluster.point.x + 21 + index * 26} y={cluster.point.y - 9} width="22" height="18" />)}
          <circle className="atlas-cluster-dot" cx={cluster.point.x} cy={cluster.point.y} r="17" />
          <text className="atlas-cluster-count" x={cluster.point.x} y={cluster.point.y + 4}>{cluster.ids.length}</text>
        </g>
      ))}
      {markers.map((site) => {
        const { x, y } = site.point;
        return (
          <g key={site.id} className="atlas-marker" data-endpoint={endpoints.has(site.id)}
            {...interactive({ kind: 'site', id: site.id }, site.label)}>
            <circle className="atlas-marker-hit" cx={x} cy={y} r="22" />
            <rect className="atlas-marker-ring" x={x - site.half - 4} y={y - 16} width={site.half * 2 + 8} height="32" rx="16" />
            {site.logo || site.letters ? <>
              <rect className="atlas-pin" data-letters={site.letters ? true : undefined} x={x - site.half} y={y - 12} width={site.half * 2} height="24" rx={site.logo === 'noaa' ? 12 : 6} />
              {site.logo ? <image href={logoFile(site.logo)} x={x - site.half + 3} y={y - site.logoHeight / 2} width={site.half * 2 - 6} height={site.logoHeight} />
                : <text className="atlas-pin-letters" x={x} y={y + 4} textAnchor="middle">{site.letters}</text>}
            </> : <>
              <circle className="atlas-pin" cx={x} cy={y} r="11" />
              <svg x={x - 7} y={y - 7} width="14" height="14" viewBox="0 0 16 16"><SymbolPath symbol={site.mark.symbol} /></svg>
            </>}
            {endpoints.has(site.id) && <g className="atlas-endpoint-tag" aria-hidden="true">
              <circle cx={x + site.half} cy={y - 12} r="8" />
              <text x={x + site.half} y={y - 8} textAnchor="middle">{site.id === route?.from ? 'A' : 'B'}</text>
            </g>}
          </g>
        );
      })}

      <g className="atlas-labels" aria-hidden="true">
        {labels.map(({ item, box }) => (
          <g key={item.id} className={endpoints.has(item.id) ? 'atlas-endpoint-label' : labeled.includes(item) ? 'atlas-active-label' : undefined}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx="3" />
            {flagOf(item) && <image href={flagFile(flagOf(item)!)} x={box.x + 7} y={box.y + 6} width="18" height="13.5" />}
            <text className="atlas-marker-label" x={box.x + 7} y={box.y + 16}>
              {box.lines.map((line, index) => <tspan key={index} x={box.x + 7 + (flagOf(item) ? 24 : 0)} dy={index ? 17 : 0}>{line}</tspan>)}
            </text>
          </g>
        ))}
      </g>
    </svg>
  </>);
}
