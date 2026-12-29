type Point = { x: number; y: number };
export type Rect = Point & { w: number; h: number };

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

export function atlasLabel(point: Point, text: string, width: number, height: number, occupied: readonly Rect[]) {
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
      if (occupied.some((rect) => left < rect.x + rect.w + 3 && left + w + 3 > rect.x &&
        y < rect.y + rect.h + 3 && y + h + 3 > rect.y)) continue;
      return { x: left, y, w, h, lines };
    }
  }
  return null;
}
