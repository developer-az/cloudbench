import type { Lightpath, Network } from './rwa';

export type Point3 = readonly [number, number, number];
export type Camera = { yaw: number; pitch: number; zoom: number };
export type Face = { points: Point3[]; color: string };
export type Label = { point: Point3; text: string };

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

const COATING = ['#674281', '#8559a0', '#a878c4'];
const CLADDING = ['#166368', '#208b89', '#5fc4b7'];
const CORE = ['#aa6925', '#d88a35', '#ffca76'];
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

const IDLE = ['#344d58', '#577681', '#7a9aa3'];
const GUIDE = ['#357a68', '#439e89', '#6ad4b7'];
const CUT = ['#9a3b40', '#d26063', '#ff8c86'];
const SITE = ['#5e4677', '#9373b0', '#d7b9f2'];

export function networkGeometry(network: Network, active?: Lightpath, focus: readonly string[] = []) {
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
    }
  }
  for (const node of network.nodes) {
    const base = nodes.get(node.id)!;
    faces.push(...cylinder([base[0], base[1] - 11, base[2]], [base[0], base[1] + 15, base[2]], 14, SITE, 10));
    labels.push({ point: [base[0], base[1] + 34, base[2]], text: node.name });
  }
  return { faces, labels, carrying: [...carrying], cut };
}
