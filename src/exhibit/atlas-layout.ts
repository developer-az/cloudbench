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

/** Fit the route in screen space without changing the projection or stretching the map. */
export function atlasCamera([x, y, w, h]: readonly [number, number, number, number], width: number, height: number, route: readonly Point[]) {
  const baseScale = Math.min(width / w, height / h);
  if (!route.length) {
    return { scale: baseScale, x: (width - w * baseScale) / 2 - x * baseScale, y: (height - h * baseScale) / 2 - y * baseScale };
  }

  const xs = route.map((point) => point.x);
  const ys = route.map((point) => point.y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  const scale = Math.min(
    baseScale * 4,
    width * .74 / Math.max(1, right - left),
    height * .62 / Math.max(1, bottom - top),
  );
  return { scale, x: width / 2 - (left + right) / 2 * scale, y: height / 2 - (top + bottom) / 2 * scale };
}

export function atlasLabel(point: Point, text: string, width: number, height: number, occupied: readonly Rect[], labels: readonly { box: Rect; leader: Rect }[] = []) {
  // IBM Plex Mono at 13px occupies 7.8px per character. Keep the route endpoints legible without squeezing the type.
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines.at(-1)!;
    if (last && last.length + word.length >= 25) lines.push(word);
    else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  const w = Math.max(...lines.map((line) => line.length)) * 8 + 14;
  const h = lines.length * 17 + 8;
  const offsets = [14, 34, 57, 86, 124, 164];
  for (const gap of offsets) {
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
