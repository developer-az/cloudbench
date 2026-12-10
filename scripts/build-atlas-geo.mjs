/**
 * Builds src/data/atlas-geometry.json: land and US state lines for the Atlas map, four views.
 *
 *   node --experimental-strip-types scripts/build-atlas-geo.mjs
 *
 * Source: Natural Earth (public domain), pinned to a release tag and a sha256 per file: 110m land for world and
 * pacific, 50m land and state lines for the US view, 10m land and state lines for the Mid-Atlantic view (the
 * Chesapeake and Delmarva need the finer coastline). The source GeoJSON is downloaded each run and never
 * committed. Output is deterministic.
 */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { projectAtlasPoint } from '../src/lib/atlas.ts';

const TAG = 'v5.1.2';
const BASE = `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/${TAG}/geojson/`;
const SOURCES = [
  { name: 'ne_110m_land', file: 'ne_110m_land.geojson', sha256: '9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9' },
  { name: 'ne_50m_land', file: 'ne_50m_land.geojson', sha256: 'e874b27a51d146452be360cafb3cc50c86001074a67d534113e6534682f9826b' },
  {
    name: 'ne_50m_admin_1_states_provinces_lines',
    file: 'ne_50m_admin_1_states_provinces_lines.geojson',
    sha256: '72cca93c850d412628a5da4bc5ebfe21ba4d376eb34611bde6b623ee73f0fdcf',
  },
  {
    name: 'ne_110m_populated_places',
    file: 'ne_110m_populated_places.geojson',
    sha256: 'a86028b083182b68c7620fc6e1a8a47ee547cb9cd2fb62ccbb78bea786440899',
  },
  { name: 'ne_10m_land', file: 'ne_10m_land.geojson', sha256: '1ac90796408bc6ad6911d69448485d3c4dbf2190370080368a09976e1c9f7416' },
  {
    name: 'ne_10m_admin_1_states_provinces_lines',
    file: 'ne_10m_admin_1_states_provinces_lines.geojson',
    sha256: '1a1f30ccaaf4cc9c4bde34266f0b8cbb955d3a4cf254b756912255f2ec7c75b6',
  },
];

const US_BOX = { lonMin: -125, lonMax: -66, latMin: 24, latMax: 50 };
const MIDATLANTIC_BOX = { lonMin: -79.6, lonMax: -74.8, latMin: 36.5, latMax: 40 };
// cos(38.25°), the window's middle parallel.
const MIDATLANTIC_LON_SCALE =
  Math.round(Math.cos((((MIDATLANTIC_BOX.latMin + MIDATLANTIC_BOX.latMax) / 2) * Math.PI) / 180) * 1e4) / 1e4;
const PACIFIC_WINDOW = { lonMin: 90, lonMax: 290, latMin: -60, latMax: 65 };
const WIDTH = 1000;
const PAD = 10;
// Raised from 90 / 30 KB when the Mid-Atlantic view moved to the 10m coastline.
const RAW_MAX = 96 * 1024;
const GZIP_MAX = 34 * 1024;
// Tried in order until the output fits the byte budget.
const TOLERANCES = [
  { world: 0.5, us: 0.5, midatlantic: 0.35, pacific: 1.0 },
  { world: 0.5, us: 0.5, midatlantic: 0.6, pacific: 2.0 },
  { world: 0.5, us: 0.5, midatlantic: 0.9, pacific: 2.0 },
  { world: 0.8, us: 0.8, midatlantic: 0.9, pacific: 2.0 },
];
// 10m islands smaller than this (square view-box units, about 3 x 3 px on a desktop map) are dropped.
const MIDATLANTIC_MIN_AREA = 9;

function fail(reason) {
  console.error(`build-atlas-geo: ${reason}`);
  process.exit(1);
}

async function download(source) {
  const url = BASE + source.file;
  const response = await fetch(url);
  if (!response.ok) fail(`${url} -> ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== source.sha256) fail(`${source.file} sha256 ${digest} != pinned ${source.sha256}`);
  return { url, json: JSON.parse(bytes.toString('utf8')) };
}

// ---- lon/lat geometry (rings are arrays of [lon, lat], closed: first equals last) ----

function onBoundary(p, box) {
  const at = (a, b) => Math.abs(a - b) < 1e-9;
  return {
    w: at(p[0], box.lonMin),
    e: at(p[0], box.lonMax),
    s: at(p[1], box.latMin),
    n: at(p[1], box.latMax),
  };
}

function clipRing(ring, box) {
  const edges = [
    { inside: (p) => p[0] >= box.lonMin, cut: (a, b) => cutAt(a, b, 0, box.lonMin) },
    { inside: (p) => p[0] <= box.lonMax, cut: (a, b) => cutAt(a, b, 0, box.lonMax) },
    { inside: (p) => p[1] >= box.latMin, cut: (a, b) => cutAt(a, b, 1, box.latMin) },
    { inside: (p) => p[1] <= box.latMax, cut: (a, b) => cutAt(a, b, 1, box.latMax) },
  ];
  let out = ring.slice(0, -1);
  for (const edge of edges) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const cur = input[i];
      const prev = input[(i + input.length - 1) % input.length];
      if (edge.inside(cur)) {
        if (!edge.inside(prev)) out.push(edge.cut(prev, cur));
        out.push(cur);
      } else if (edge.inside(prev)) {
        out.push(edge.cut(prev, cur));
      }
    }
    if (out.length === 0) return null;
  }
  return out.length < 3 ? null : [...out, out[0]];
}

function cutAt(a, b, axis, value) {
  const t = (value - a[axis]) / (b[axis] - a[axis]);
  const p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  p[axis] = value;
  return p;
}

function clipLine(line, box) {
  const parts = [];
  let current = [];
  const flush = () => {
    if (current.length > 1) parts.push(current);
    current = [];
  };
  for (let i = 1; i < line.length; i++) {
    const seg = clipSegment(line[i - 1], line[i], box);
    if (!seg) {
      flush();
      continue;
    }
    if (current.length === 0 || seg[0][0] !== current[current.length - 1][0] || seg[0][1] !== current[current.length - 1][1]) {
      flush();
      current.push(seg[0]);
    }
    current.push(seg[1]);
  }
  flush();
  return parts;
}

// Liang-Barsky.
function clipSegment(a, b, box) {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const tests = [
    [-dx, a[0] - box.lonMin],
    [dx, box.lonMax - a[0]],
    [-dy, a[1] - box.latMin],
    [dy, box.latMax - a[1]],
  ];
  for (const [p, q] of tests) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        t0 = Math.max(t0, r);
      } else {
        if (r < t0) return null;
        t1 = Math.min(t1, r);
      }
    }
  }
  return [
    t0 === 0 ? a : [a[0] + t0 * dx, a[1] + t0 * dy],
    t1 === 1 ? b : [a[0] + t1 * dx, a[1] + t1 * dy],
  ];
}

// Joins line pieces that share an endpoint (in either direction) so each border is one path.
function mergeLines(lines) {
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
  const pool = lines.map((line) => [...line]);
  const out = [];
  while (pool.length) {
    let line = pool.shift();
    let grew = true;
    while (grew) {
      grew = false;
      for (let i = 0; i < pool.length; i++) {
        const other = pool[i];
        const head = line[0];
        const tail = line[line.length - 1];
        let joined = null;
        if (same(tail, other[0])) joined = [...line, ...other.slice(1)];
        else if (same(tail, other[other.length - 1])) joined = [...line, ...other.slice(0, -1).reverse()];
        else if (same(head, other[other.length - 1])) joined = [...other, ...line.slice(1)];
        else if (same(head, other[0])) joined = [...other.slice(1).reverse(), ...line];
        if (joined) {
          line = joined;
          pool.splice(i, 1);
          grew = true;
          break;
        }
      }
    }
    out.push(line);
  }
  return out;
}

// Unwrap a ring as a whole: every vertex takes the ±360 copy nearest the previous one.
function unwrapRing(ring, ref) {
  let prev = ref;
  return ring.map(([lon, lat]) => {
    const l = lon + 360 * Math.round((prev - lon) / 360);
    prev = l;
    return [l, lat];
  });
}

const shift = (ring, dx) => ring.map(([lon, lat]) => [lon + dx, lat]);

function polygonsOf(land) {
  return land.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
}

function linesOf(states) {
  return states.features
    .filter((f) => (f.properties.ADM0_A3 ?? f.properties.adm0_a3) === 'USA')
    .flatMap((f) => {
      const g = f.geometry;
      if (g.type === 'LineString') return [g.coordinates];
      if (g.type === 'MultiLineString') return g.coordinates;
      return fail(`unexpected state line geometry ${g.type}`);
    });
}

// ---- self-checks on lon/lat geometry ----

function checkContinuity(path, label, exempt) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (Math.abs(b[0] - a[0]) > 180 && !exempt(a, b)) {
      fail(`${label}: longitude jump ${a[0]} -> ${b[0]} at vertex ${i}`);
    }
  }
}

const sameBoundary = (box) => (a, b) => {
  const x = onBoundary(a, box);
  const y = onBoundary(b, box);
  return (x.w && y.w) || (x.e && y.e) || (x.s && y.s) || (x.n && y.n);
};
// Natural Earth closes Antarctica along the pole, which Equal Earth draws as one straight line.
const poleEdge = (a, b) => Math.abs(a[1]) === 90 && Math.abs(b[1]) === 90;

// ---- projection, fitting, simplification, path output ----

function dist2(p, a, b) {
  let dx = b[0] - a[0];
  let dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  let t = len === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len;
  t = Math.max(0, Math.min(1, t));
  dx = a[0] + t * dx - p[0];
  dy = a[1] + t * dy - p[1];
  return dx * dx + dy * dy;
}

function simplify(points, tolerance) {
  const keep = new Array(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [lo, hi] = stack.pop();
    let worst = -1;
    let at = -1;
    for (let i = lo + 1; i < hi; i++) {
      const d = dist2(points[i], points[lo], points[hi]);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at >= 0 && worst > tolerance * tolerance) {
      keep[at] = true;
      stack.push([lo, at], [at, hi]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const round1 = (n) => Math.round(n * 10) / 10;

function toPath(points, tolerance, closed, viewBox, label) {
  const simple = simplify(points, tolerance).map(([x, y]) => [round1(x), round1(y)]);
  const pts = simple.filter((p, i) => i === 0 || p[0] !== simple[i - 1][0] || p[1] !== simple[i - 1][1]);
  if (closed) {
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    if (pts.length < 3) return null;
  } else if (pts.length < 2) {
    return null;
  }
  const [x0, y0, w, h] = viewBox;
  for (const [x, y] of pts) {
    if (x < x0 || x > x0 + w || y < y0 || y > y0 + h) fail(`${label}: vertex ${x},${y} outside viewBox`);
  }
  return 'M' + pts.map((p) => p.join(' ')).join('L') + (closed ? 'Z' : '');
}

// polygons: [[ring, ...holes]]; lines: [[lon,lat]...]. Returns a view with fitted scale/translate.
function fit(base, content, fixedHeight) {
  const raw = { ...base, scale: 1, translate: [0, 0] };
  const xs = [];
  const ys = [];
  for (const [lon, lat] of content) {
    const p = projectAtlasPoint(raw, lon, lat);
    xs.push(p.x);
    ys.push(p.y);
  }
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const scale = Math.round(((WIDTH - 2 * PAD) / (maxX - minX)) * 1e4) / 1e4;
  const height = fixedHeight ?? Math.ceil((maxY - minY) * scale + 2 * PAD);
  const translate = [
    Math.round((WIDTH / 2 - (scale * (minX + maxX)) / 2) * 1e3) / 1e3,
    Math.round((height / 2 - (scale * (minY + maxY)) / 2) * 1e3) / 1e3,
  ];
  return { ...base, viewBox: [0, 0, WIDTH, height], scale, translate };
}

function sample(box, steps = 200) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const lon = box.lonMin + ((box.lonMax - box.lonMin) * i) / steps;
    const lat = box.latMin + ((box.latMax - box.latMin) * i) / steps;
    out.push([lon, box.latMin], [lon, box.latMax], [box.lonMin, lat], [box.lonMax, lat]);
  }
  return out;
}

// Shoelace area of a projected ring.
function ringArea(points) {
  let sum = 0;
  for (let i = 0; i < points.length - 1; i++) sum += points[i][0] * points[i + 1][1] - points[i + 1][0] * points[i][1];
  return sum / 2;
}

function projectRing(view, ring) {
  return ring.map(([lon, lat]) => {
    const p = projectAtlasPoint(view, lon, lat);
    return [p.x, p.y];
  });
}

function pathsFor(view, polygons, tolerance, label) {
  return polygons.flatMap((rings) => {
    const [outer, ...holes] = rings.map((ring) => toPath(projectRing(view, ring), tolerance, true, view.viewBox, label));
    return outer ? [outer + holes.filter(Boolean).join('')] : [];
  });
}

function build({ land, landUs, stateLines, landMid, stateLinesMid }, tol) {
  const polygons = polygonsOf(land);

  // world: raw rings, Equal Earth, central meridian 0.
  const worldPolys = polygons.map((rings) => {
    rings.forEach((ring, i) => checkContinuity(ring, `world ring ${i}`, poleEdge));
    return rings;
  });
  const worldBase = { projection: 'equal-earth', centralMeridian: 0 };
  const worldView = fit(worldBase, [[-180, 0], [180, 0], [0, 90], [0, -90]], 520);
  worldView.land = pathsFor(worldView, worldPolys, tol.world, 'world land');

  // us: clip land rings and state lines to the box, Equal Earth.
  const usPolys = polygonsOf(landUs)
    .map((rings) => rings.map((ring) => clipRing(ring, US_BOX)).filter(Boolean))
    .filter((rings) => rings.length && rings[0]);
  const usLines = linesOf(stateLines).flatMap((line) => clipLine(line, US_BOX));
  for (const rings of usPolys) rings.forEach((ring, i) => checkContinuity(ring, `us ring ${i}`, sameBoundary(US_BOX)));
  for (const line of usLines) checkContinuity(line, 'us state line', sameBoundary(US_BOX));
  const usContent = [...usPolys.flatMap((rings) => rings.flat()), ...usLines.flat(), ...sample(US_BOX)];
  const usView = fit({ projection: 'equal-earth', centralMeridian: 0 }, usContent);
  usView.land = pathsFor(usView, usPolys, tol.us, 'us land');
  usView.states = usLines.flatMap((line) => {
    const d = toPath(projectRing(usView, line), tol.us, false, usView.viewBox, 'us states');
    return d ? [d] : [];
  });

  // pacific: unwrap each ring as a whole, clip each ±360 copy to the window, no interior seam.
  const pacificPolys = [];
  for (const rings of polygons) {
    const outer = unwrapRing(rings[0], rings[0][0][0]);
    // A ring with net winding (Antarctica around the pole) cannot sit inside the window.
    if (Math.abs(outer[outer.length - 1][0] - outer[0][0]) > 1e-9) continue;
    const holes = rings.slice(1).map((h) => unwrapRing(h, outer[0][0]));
    for (const dx of [-360, 0, 360]) {
      const clippedOuter = clipRing(shift(outer, dx), PACIFIC_WINDOW);
      if (!clippedOuter) continue;
      const clippedHoles = holes.map((h) => clipRing(shift(h, dx), PACIFIC_WINDOW)).filter(Boolean);
      pacificPolys.push([clippedOuter, ...clippedHoles]);
    }
  }
  for (const rings of pacificPolys) {
    rings.forEach((ring, i) => checkContinuity(ring, `pacific ring ${i}`, sameBoundary(PACIFIC_WINDOW)));
  }
  const pacificBase = { projection: 'equirectangular', window: PACIFIC_WINDOW };
  const pacificView = fit(pacificBase, [
    [PACIFIC_WINDOW.lonMin, PACIFIC_WINDOW.latMin],
    [PACIFIC_WINDOW.lonMax, PACIFIC_WINDOW.latMax],
  ]);
  pacificView.land = pathsFor(pacificView, pacificPolys, tol.pacific, 'pacific land');

  // midatlantic: 10m land and state lines, equirectangular with a cos(latitude) x scale.
  const midPolys = polygonsOf(landMid)
    .map((rings) => rings.map((ring) => clipRing(ring, MIDATLANTIC_BOX)).filter(Boolean))
    .filter((rings) => rings.length && rings[0]);
  const midLines = mergeLines(linesOf(stateLinesMid).flatMap((line) => clipLine(line, MIDATLANTIC_BOX)));
  for (const rings of midPolys) rings.forEach((ring, i) => checkContinuity(ring, `midatlantic ring ${i}`, sameBoundary(MIDATLANTIC_BOX)));
  for (const line of midLines) checkContinuity(line, 'midatlantic state line', sameBoundary(MIDATLANTIC_BOX));
  const midContent = [...midPolys.flatMap((rings) => rings.flat()), ...midLines.flat(), ...sample(MIDATLANTIC_BOX)];
  const midView = fit(
    { projection: 'equirectangular', window: MIDATLANTIC_BOX, lonScale: MIDATLANTIC_LON_SCALE },
    midContent,
  );
  const bigEnough = (ring) => Math.abs(ringArea(projectRing(midView, ring))) >= MIDATLANTIC_MIN_AREA;
  const midVisible = midPolys
    .filter((rings) => bigEnough(rings[0]))
    .map(([outer, ...holes]) => [outer, ...holes.filter(bigEnough)]);
  midView.land = pathsFor(midView, midVisible, tol.midatlantic, 'midatlantic land');
  midView.states = midLines.flatMap((line) => {
    const d = toPath(projectRing(midView, line), tol.midatlantic, false, midView.viewBox, 'midatlantic states');
    return d ? [d] : [];
  });

  return { world: worldView, us: usView, midatlantic: midView, pacific: pacificView };
}

function finish(view) {
  const { projection, viewBox, centralMeridian, window, lonScale, scale, translate, land, states } = view;
  return {
    projection,
    viewBox,
    ...(centralMeridian === undefined ? {} : { centralMeridian }),
    ...(window ? { window } : {}),
    ...(lonScale === undefined ? {} : { lonScale }),
    scale,
    translate,
    land,
    ...(states ? { states } : {}),
  };
}

const downloaded = [];
for (const source of SOURCES) downloaded.push(await download(source));
const [land, landUs, stateLines, , landMid, stateLinesMid] = downloaded.map((d) => d.json);

let out = null;
for (const tol of TOLERANCES) {
  const views = build({ land, landUs, stateLines, landMid, stateLinesMid }, tol);
  if (
    !views.world.land.length ||
    !views.us.land.length ||
    !views.us.states.length ||
    !views.midatlantic.land.length ||
    !views.midatlantic.states.length ||
    !views.pacific.land.length
  ) {
    fail('empty land or states');
  }
  const json = JSON.stringify({
    projection: 'mixed',
    sources: SOURCES.map((s, i) => ({ name: s.name, url: downloaded[i].url, sha256: s.sha256 })),
    views: {
      world: finish(views.world),
      us: finish(views.us),
      midatlantic: finish(views.midatlantic),
      pacific: finish(views.pacific),
    },
  });
  const raw = Buffer.byteLength(json) + 1;
  const gz = gzipSync(json).length;
  const perView = Object.entries(views)
    .map(([id, view]) => `${id} ${gzipSync(JSON.stringify(finish(view))).length}`)
    .join(', ');
  console.log(`tolerances ${JSON.stringify(tol)}: raw ${raw} B, gzip ${gz} B (gzip by view: ${perView})`);
  if (raw <= RAW_MAX && gz <= GZIP_MAX) {
    out = json;
    break;
  }
}
if (!out) fail('BLOCKED: geometry exceeds 90 KB raw / 30 KB gzip at every tolerance step');

writeFileSync('src/data/atlas-geometry.json', `${out}\n`);
console.log('wrote src/data/atlas-geometry.json');
