import type { Lightpath, Network } from './rwa';

export type Point3 = readonly [number, number, number];
export type Camera = { yaw: number; pitch: number; zoom: number };
export type Face = { points: Point3[]; color: string };
export type Label = { point: Point3; text: string; tone?: 'active' | 'changed' | 'span' };
export type EquipmentStage = 'client' | 'coherent' | 'line' | 'control';

const mix = (a: Point3, b: Point3, t: number): Point3 =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cross = (a: Point3, b: Point3): Point3 =>
  [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Point3): Point3 => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** A capped cylinder, with its rings perpendicular to its world-space axis. */
function cylinder(a: Point3, b: Point3, radius: number, colors: readonly string[], sides = 12): Face[] {
  const axis = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const u = unit(cross(axis, Math.abs(axis[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
  const v = cross(axis, u);
  const ring = (end: Point3) => Array.from({ length: sides }, (_, i): Point3 => {
    const angle = 2 * Math.PI * i / sides;
    const c = radius * Math.cos(angle);
    const s = radius * Math.sin(angle);
    return [end[0] + u[0] * c + v[0] * s, end[1] + u[1] * c + v[1] * s, end[2] + u[2] * c + v[2] * s];
  });
  const start = ring(a);
  const end = ring(b);
  const walls = start.map((p, i) => {
    const next = (i + 1) % sides;
    const light = (1 + Math.cos(2 * Math.PI * i / sides)) / 2;
    return { points: [p, start[next]!, end[next]!, end[i]!], color: colors[Math.round(light * (colors.length - 1))]! };
  });
  return [...walls, { points: start, color: colors[0]! }, { points: end, color: colors.at(-1)! }];
}

function box([x, y, z]: Point3, [w, h, d]: Point3, colors: readonly string[]): Face[] {
  const vertices: Point3[] = [
    [x - w, y - h, z - d], [x + w, y - h, z - d], [x + w, y + h, z - d], [x - w, y + h, z - d],
    [x - w, y - h, z + d], [x + w, y - h, z + d], [x + w, y + h, z + d], [x - w, y + h, z + d],
  ];
  return [[0, 1, 2, 3], [4, 5, 6, 7], [0, 4, 7, 3], [1, 5, 6, 2], [0, 1, 5, 4], [3, 2, 6, 7]]
    .map((ids, index) => ({ points: ids.map((id) => vertices[id]!), color: colors[index % colors.length]! }));
}

// A short-focal-length projection keeps all workshop models inside the camera, even at full zoom.
export function project(point: Point3, camera: Camera): Point3 {
  const [x, y, z] = point;
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  const ax = x * cy + z * sy;
  const az = z * cy - x * sy;
  const ay = y * cp - az * sp;
  const depth = y * sp + az * cp;
  const scale = camera.zoom * 650 / (650 - depth);
  return [320 + ax * scale, 164 - ay * scale, depth];
}

const CORE = ['#c76a12', '#ff9d33', '#ffd08a'];
const LIGHT = ['#fff8c8', '#fff3a5'];

export type FiberLayer = 'coating' | 'cladding' | 'core';
/** The layers step back along one axis. Radii are drawn for teaching; the end-on view beside the model is the one to scale. */
export const FIBER_LAYERS: Record<FiberLayer, { from: number; to: number; r: number; rgb: Point3 }> = {
  coating: { from: -205, to: -62, r: 68, rgb: [118, 104, 204] },
  cladding: { from: -62, to: 82, r: 45, rgb: [122, 186, 232] },
  core: { from: -62, to: 186, r: 13, rgb: [255, 157, 51] },
};
export type FiberFace = { layer: FiberLayer; points: Point3[]; color: string; opacity: number };

const SUN = unit([-.4, .78, .5]);
const GLINT = unit([SUN[0], SUN[1], SUN[2] + 1]);
/** Shade a face as round glass: soft falloff away from the light, and one bright line along the top. */
function shade(rgb: Point3, normal: Point3): string {
  const dot = (a: Point3) => Math.max(0, a[0] * normal[0] + a[1] * normal[1] + a[2] * normal[2]);
  const diffuse = .24 + .8 * dot(SUN);
  const shine = dot(GLINT) ** 26 * 190;
  return `rgb(${rgb.map((c) => Math.round(Math.min(255, c * diffuse + shine))).join(' ')})`;
}

/** The fiber as seen from one camera, in screen coordinates and back to front. Glass is see-through, so the core shows inside it. */
export function fiberScene(camera: Camera, sides = 88): FiberFace[] {
  const middle = project([0, 0, 0], { ...camera, zoom: 1 });
  const turn = (v: Point3): Point3 => {
    const at = project(v, { ...camera, zoom: 1 });
    const scale = 650 / (650 - at[2]);
    return [(at[0] - middle[0]) / scale, (middle[1] - at[1]) / scale, at[2]];
  };
  const nearRight = turn([1, 0, 0])[2] > 0;
  const part = (layer: FiberLayer, side: 'back' | 'front' | 'cap', from: number, to: number, opacity: number): FiberFace[] => {
    const { r, rgb } = FIBER_LAYERS[layer];
    const rim = (x: number, i: number): Point3 => {
      const angle = 2 * Math.PI * i / sides;
      return project([x, r * Math.cos(angle), r * Math.sin(angle)], camera);
    };
    if (side === 'cap') {
      return [{ layer, points: Array.from({ length: sides }, (_, i) => rim(nearRight ? to : from, i)), color: shade(rgb, turn([nearRight ? 1 : -1, 0, 0])), opacity }];
    }
    return Array.from({ length: sides }, (_, i) => {
      const angle = 2 * Math.PI * (i + .5) / sides;
      const normal = turn([0, Math.cos(angle), Math.sin(angle)]);
      const points = [rim(from, i), rim(from, i + 1), rim(to, i + 1), rim(to, i)];
      const area = points.reduce((sum, [x, y], n) => { const q = points[(n + 1) % 4]!; return sum + x * q[1] - q[0] * y; }, 0);
      return { layer, points, color: shade(rgb, side === 'back' ? [-normal[0], -normal[1], -normal[2]] : normal), opacity, front: area < 0 };
    }).filter((face) => face.front === (side === 'front')).map(({ front: _, ...face }) => face);
  };
  const { coating, cladding, core } = FIBER_LAYERS;
  const sleeve = [...part('coating', 'front', coating.from, coating.to, 1), ...part('coating', 'cap', coating.from, coating.to, 1)];
  const glass = [
    ...part('cladding', 'back', cladding.from, cladding.to, .45),
    ...part('core', 'front', core.from, cladding.to, .95),
    ...part('cladding', 'front', cladding.from, cladding.to, .5),
    ...part('cladding', 'cap', cladding.from, cladding.to, .5),
  ];
  const tip = [...part('core', 'front', cladding.to, core.to, 1), ...part('core', 'cap', cladding.to, core.to, 1)];
  return nearRight ? [...sleeve, ...glass, ...tip] : [...tip, ...glass, ...sleeve];
}

const IDLE = ['#2d3544', '#4a556a', '#76829a'];
const GUIDE = ['#3c5f9e', '#5d86d1', '#a3c0ff'];
const CUT = ['#9c2a20', '#e04a3c', '#ff8a7d'];
const SITE = ['#5b6579', '#97a2b8', '#e3e8f2'];

export function equipmentGeometry(selected: EquipmentStage | null, changed?: { stage: EquipmentStage; year: string }) {
  const units = [
    { id: 'client', point: [-170, -32, 0], size: [50, 21, 33], text: '1 Data in' },
    { id: 'coherent', point: [0, -32, 0], size: [38, 16, 27], text: '2 Into light' },
    { id: 'line', point: [170, -32, 0], size: [44, 34, 38], text: '3 Onto fiber' },
    { id: 'control', point: [0, 83, -10], size: [61, 11, 34], text: 'Software' },
  ] as const;
  const faces = units.flatMap(({ point, size, id }) => [
    ...box(point, size, id === selected ? SITE : IDLE),
    ...box([point[0], point[1] + size[1] + 3, point[2]], [size[0] * .7, 2, size[2] * .7], id === selected ? LIGHT : GUIDE),
  ]);
  // Data is a row of separate tall and short blocks; light is one unbroken beam that carries on past the last unit.
  const bits = [-264, -252, -240, -110, -98, -86, -74, -62, -50];
  bits.forEach((x, i) => faces.push(...box([x, i % 3 === 1 ? -38 : -32, 0], [3.5, i % 3 === 1 ? 4 : 10, 5], GUIDE)));
  faces.push(...cylinder([38, -32, 0], [126, -32, 0], 4, CORE, 8));
  faces.push(...cylinder([214, -32, 0], [262, -32, 0], 4, CORE, 8));
  // Separate and interrupt the management paths: they are not carrying traffic.
  for (const x of [-170, 0, 170]) {
    const start: Point3 = [0, 70, -19];
    const end: Point3 = [x, 5, -19];
    for (let i = 0; i < 8; i++) faces.push(...cylinder(mix(start, end, i / 8), mix(start, end, (i + .5) / 8), 1.5, SITE, 6));
  }
  const labels: Label[] = units.map(({ id, point, size, text }) => ({
    point: [point[0], point[1] + size[1] + 23, point[2]],
    text, ...(id === selected && { tone: 'active' as const }),
  }));
  const part = units.find(({ id }) => id === changed?.stage);
  if (part) labels.push({ point: [part.point[0], part.point[1] - part.size[1] - 38, part.point[2]], text: `Changed in ${changed!.year}`, tone: 'changed' });
  return { faces, labels };
}

export function networkGeometry(network: Network, active?: Lightpath, focus: readonly string[] = [], spanNames = false) {
  const faces: Face[] = [];
  const labels: Label[] = [];
  const nodes = new Map(network.nodes.map((node) =>
    [node.id, [(node.x - 270) * .88, -38, (node.y - 155) * 1.08] as Point3]));
  const carrying = new Set(active?.state === 'up' ? active.path : []);
  const cut: string[] = [];
  for (const span of network.spans) {
    const a = nodes.get(span.a)!;
    const b = nodes.get(span.z)!;
    if (!span.up) {
      cut.push(span.id);
      faces.push(...cylinder(a, mix(a, b, .43), 5, CUT, 8), ...cylinder(mix(a, b, .57), b, 5, CUT, 8));
      const p = mix(a, b, .5);
      labels.push({ point: [p[0], p[1] + 17, p[2]], text: `× ${span.id}` });
    } else {
      const lit = carrying.has(span.id);
      faces.push(...cylinder(a, b, lit ? 6 : 3.5, lit ? CORE : focus.includes(span.id) ? GUIDE : IDLE, 8));
      if (spanNames) {
        // L5 and L6 cross at the middle, so names sit off center.
        const p = mix(a, b, span.id === 'L5' ? .26 : span.id === 'L6' ? .3 : .5);
        labels.push({ point: [p[0], p[1] + 12, p[2]], text: span.id, tone: 'span' });
      }
    }
  }
  for (const node of network.nodes) {
    const base = nodes.get(node.id)!;
    faces.push(...cylinder([base[0], base[1] - 11, base[2]], [base[0], base[1] + 15, base[2]], 14, SITE, 10));
    labels.push({ point: [base[0], base[1] + 34, base[2]], text: node.name });
  }
  return { faces, labels, carrying: [...carrying], cut };
}
