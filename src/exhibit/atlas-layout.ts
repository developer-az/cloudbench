type Point = { x: number; y: number };
export type Rect = Point & { w: number; h: number };

/** Join overlapping tap targets in screen pixels, independent of map scale or geography. */
export function atlasPinGroups<T extends { point: Point }>(pins: readonly T[], gap = 46): T[][] {
  const waiting = new Set(pins);
  const groups: T[][] = [];
  for (const pin of waiting) {
    waiting.delete(pin);
    const group = [pin];
    for (const member of group) {
      for (const next of waiting) {
        if (Math.hypot(next.point.x - member.point.x, next.point.y - member.point.y) >= gap) continue;
        waiting.delete(next);
        group.push(next);
      }
    }
    groups.push(group);
  }
  return groups;
}

export type Camera = { scale: number; x: number; y: number };
/** A camera the reader moved by hand: a zoom relative to the whole view and the map point at its center. */
export type ManualCamera = { zoom: number; cx: number; cy: number };
export const MAX_ZOOM = 16;

/** Zoom by a factor and shift by screen pixels, keeping the map point under the anchor in place. */
export function moveCamera([x, y, w, h]: readonly [number, number, number, number], width: number, height: number, camera: Camera,
  { factor = 1, anchor = { x: width / 2, y: height / 2 }, by = { x: 0, y: 0 } }: { factor?: number; anchor?: Point; by?: Point }): ManualCamera {
  const base = Math.min(width / w, height / h);
  const scale = base * Math.max(1, Math.min(MAX_ZOOM, camera.scale * factor / base));
  const center = (size: number, at: number, offset: number, shift: number, start: number, length: number) => {
    const point = (at - offset) / camera.scale;
    const half = size / 2 / scale;
    const wanted = point + (size / 2 - at - shift) / scale;
    return length <= half * 2 ? start + length / 2 : Math.max(start + half, Math.min(start + length - half, wanted));
  };
  return { zoom: scale / base, cx: center(width, anchor.x, camera.x, by.x, x, w), cy: center(height, anchor.y, camera.y, by.y, y, h) };
}

export function manualCamera([, , w, h]: readonly [number, number, number, number], width: number, height: number, { zoom, cx, cy }: ManualCamera): Camera {
  const scale = Math.min(width / w, height / h) * zoom;
  return { scale, x: width / 2 - cx * scale, y: height / 2 - cy * scale };
}

/** Fit the route in screen space without changing the projection or stretching the map. */
export function atlasCamera([x, y, w, h]: readonly [number, number, number, number], width: number, height: number, route: readonly Point[], maxZoom = 4): Camera {
  const baseScale = Math.min(width / w, height / h);
  if (!route.length) {
    return { scale: baseScale, x: (width - w * baseScale) / 2 - x * baseScale, y: (height - h * baseScale) / 2 - y * baseScale };
  }

  const xs = route.map((point) => point.x);
  const ys = route.map((point) => point.y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const scale = Math.min(
    baseScale * maxZoom,
    width * .74 / Math.max(1, right - left),
    height * .62 / Math.max(1, bottom - top),
  );
  return { scale, x: width / 2 - (left + right) / 2 * scale, y: height / 2 - (top + bottom) / 2 * scale };
}

export function atlasLabel(point: Point, text: string, width: number, height: number, occupied: readonly Rect[], labels: readonly { box: Rect; leader: Rect }[] = [], maxGap = 164, lead = 0) {
  // IBM Plex Mono at 13px occupies 7.8px per character. Keep the route endpoints legible without squeezing the type.
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines.at(-1)!;
    if (last && last.length + word.length >= 25) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  const w = Math.max(...lines.map((line) => line.length)) * 8 + 14 + lead;
  const h = lines.length * 17 + 8;
  const offsets = [14, 34, 57, 86, 124, 164];
  for (const gap of offsets) {
    if (gap > maxGap) break;
    const above = point.y - h - gap;
    const below = point.y + gap;
    for (const [x, y] of [
      [point.x - w / 2, above], [point.x - w / 2, below],
      [point.x + gap, point.y - h / 2], [point.x - w - gap, point.y - h / 2],
      [point.x + gap, above], [point.x - w - gap, above],
      [point.x + gap, below], [point.x - w - gap, below],
    ] as const) {
      const left = Math.max(5, Math.min(width - w - 5, x));
      if (y < 5 || y + h > height - 5 || left + w > width - 5) continue;
      const box = { x: left, y, w, h, lines };
      const end = { x: Math.max(left, Math.min(left + w, point.x)), y: Math.max(y, Math.min(y + h, point.y)) };
      const leader = { x: Math.min(point.x, end.x), y: Math.min(point.y, end.y), w: Math.abs(end.x - point.x), h: Math.abs(end.y - point.y) };
      if (occupied.some((rect) => overlaps(box, rect)) ||
          labels.some((other) => overlaps(leader, other.box) || overlaps(box, other.leader))) continue;
      return { ...box, end, leader };
    }
  }
  return null;
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w + 3 && a.x + a.w + 3 > b.x && a.y < b.y + b.h + 3 && a.y + a.h + 3 > b.y;
}
