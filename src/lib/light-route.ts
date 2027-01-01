/**
 * Geometry for the opening scene. Points are fractions of the scene box, so the same curves drive the
 * loading line in index.html, the canvas and the city labels. It is a schematic, not a map.
 */
export type Point = readonly [number, number];
/** A cubic curve: start, two handles, end. */
export type Curve = readonly [Point, Point, Point, Point];

export interface SceneLayout {
  cities: { ashburn: Point; columbia: Point; baltimore: Point; richmond: Point };
  /** Ashburn to Columbia, the fiber that gets cut. */
  working: Curve;
  /** Ashburn to Richmond, then Richmond to Columbia. */
  detour: readonly [Curve, Curve];
  /** Other spans in the model. They never carry this service. */
  idle: readonly Curve[];
}

const layout = (a: Point, c: Point, b: Point, r: Point, bend: readonly [Point, Point], low: readonly [Point, Point, Point, Point]): SceneLayout => ({
  cities: { ashburn: a, columbia: c, baltimore: b, richmond: r },
  working: [a, bend[0], bend[1], c],
  detour: [[a, low[0], low[1], r], [r, low[2], low[3], c]],
  idle: [
    [c, [(c[0] + b[0]) / 2 + .02, c[1]], [b[0], b[1] - .05], b],
    [r, [r[0] + .1, r[1] + .01], [b[0] - .02, b[1] + .14], b],
  ],
});

// index.html repeats the two `working` curves for the loading line. light-route.test.ts keeps them equal.
export const WIDE = layout([.09, .4], [.8, .2], [.93, .36], [.74, .5],
  [[.3, .5], [.52, .08]], [[.2, .49], [.48, .52], [.81, .47], [.82, .33]]);
export const TALL = layout([.13, .3], [.76, .15], [.9, .27], [.56, .42],
  [[.34, .4], [.5, .08]], [[.18, .41], [.36, .45], [.72, .4], [.76, .3]]);
export const TALL_QUERY = '(max-width: 760px)';

export const curvePath = (curve: Curve): string => {
  const [a, b, c, d] = curve.map(([x, y]) => `${+(x * 100).toFixed(2)} ${+(y * 100).toFixed(2)}`);
  return `M${a}C${b} ${c} ${d}`;
};

export function pointOn([a, b, c, d]: Curve, t: number): Point {
  const u = 1 - t;
  const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t;
  return [a[0] * k0 + b[0] * k1 + c[0] * k2 + d[0] * k3, a[1] * k0 + b[1] * k1 + c[1] * k2 + d[1] * k3];
}

/** The place on a curve nearest to a pointer, in pixels of a width by height box. */
export function nearestOn(curve: Curve, x: number, y: number, width: number, height: number) {
  let t = 0;
  let distance = Infinity;
  for (let i = 0; i <= 80; i++) {
    const [px, py] = pointOn(curve, i / 80);
    const d = Math.hypot(px * width - x, py * height - y);
    if (d < distance) { distance = d; t = i / 80; }
  }
  return { t, distance };
}
