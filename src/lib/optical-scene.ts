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

const COATING = ['#4d448c', '#6a60b4', '#8a7fd0'];
const CLADDING = ['#2c5273', '#47779f', '#8ab6d9'];
const CORE = ['#c76a12', '#ff9d33', '#ffd08a'];
const LIGHT = ['#fff8c8', '#fff3a5'];

export function fiberFaces(lit: boolean): Face[] {
  // Step back the outer layers in the teaching cutaway; the three cylinders share the same axis.
  return [
    ...cylinder([-175, 0, 0], [-40, 0, 0], 65, COATING, 28),
    ...cylinder([-40, 0, 0], [70, 0, 0], 46, CLADDING, 28),
    ...cylinder([70, 0, 0], [170, 0, 0], 23, CORE, 28),
    ...(lit ? cylinder([170, 0, 0], [222, 0, 0], 4, LIGHT, 10) : []),
  ];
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
