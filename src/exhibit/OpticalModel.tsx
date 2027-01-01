import { useId, useRef, useState, type ReactNode } from 'react';
import { equipmentGeometry, FIBER_LAYERS, fiberScene, networkGeometry, project, type Camera, type EquipmentStage, type Face, type FiberLayer, type Label, type Point3 } from '../lib/optical-scene';
import type { Lightpath, Network } from '../lib/rwa';

export type OpticalModelProps = { kind: 'fiber' } | { kind: 'equipment'; selected: EquipmentStage | null; changed?: { stage: EquipmentStage; year: string } } | {
  kind: 'network';
  network: Network;
  active?: Lightpath;
  focus?: readonly string[];
  /** The drill's working view: from above, with every span named. */
  operator?: boolean;
};

const FIBER_CAMERA = { yaw: -.5, pitch: .3, zoom: 1.22 };
const NETWORK_CAMERA = { yaw: -.28, pitch: .72, zoom: 1.08 };
const OPERATOR_CAMERA = { yaw: .12, pitch: 1.2, zoom: .98 };
const EQUIPMENT_CAMERA = { yaw: -.16, pitch: .24, zoom: 1.16 };
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function ModelView({ title, faces, labels, initial, detailView, detailLabel, draw }: {
  title: string;
  faces: Face[];
  labels: Label[];
  initial: Camera;
  detailView: Camera;
  detailLabel: string;
  /** Draw the scene another way than flat faces and floating names. */
  draw?: (camera: Camera) => ReactNode;
}) {
  const [camera, setCamera] = useState(initial);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const hint = useId();
  const orbit = (yaw: number, pitch: number) => setCamera((current) => ({
    ...current,
    yaw: current.yaw + yaw,
    pitch: limit(current.pitch + pitch, -1.56, 1.57),
  }));
  const zoom = (step: number) => setCamera((current) => ({ ...current, zoom: limit(current.zoom + step, .65, 1.75) }));
  // Painter's order is sufficient for these low-poly, mostly separated shapes.
  const polygons = faces.map((face, index) => {
    const points = face.points.map((point) => project(point, camera));
    return { index, color: face.color, points, depth: points.reduce((sum, point) => sum + point[2], 0) / points.length };
  }).sort((a, b) => a.depth - b.depth);

  return (
    <>
      <div className="model3d-viewport" tabIndex={0} role="group" aria-label={title} aria-describedby={hint}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') orbit(-.15, 0);
          else if (event.key === 'ArrowRight') orbit(.15, 0);
          else if (event.key === 'ArrowUp') orbit(0, .15);
          else if (event.key === 'ArrowDown') orbit(0, -.15);
          else if (event.key === '+' || event.key === '=') zoom(.15);
          else if (event.key === '-') zoom(-.15);
          else if (event.key === 'Home') setCamera(initial);
          else return;
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          drag.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!drag.current || !event.isPrimary) return;
          orbit((event.clientX - drag.current.x) * .01, (event.clientY - drag.current.y) * .01);
          drag.current = { x: event.clientX, y: event.clientY };
        }}
        onLostPointerCapture={() => { drag.current = null; }}>
        <svg viewBox="0 0 640 328" aria-hidden="true" focusable="false">
          {draw?.(camera)}
          {polygons.map(({ index, color, points }) => <polygon key={index} fill={color}
            points={points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')} />)}
          {labels.map(({ point, text, tone }) => {
            const [x, y] = project(point, camera);
            return <text key={text} data-tone={tone} x={x} y={y} textAnchor="middle">{text}</text>;
          })}
        </svg>
      </div>
      <div className="model3d-tools" role="group" aria-label={`${title} controls`}>
        <button type="button" onClick={() => orbit(-.2, 0)} aria-label="Orbit left">← Turn</button>
        <button type="button" onClick={() => orbit(.2, 0)} aria-label="Orbit right">Turn →</button>
        <button type="button" onClick={() => zoom(.15)} disabled={camera.zoom >= 1.75} aria-label="Zoom in">Zoom +</button>
        <button type="button" onClick={() => zoom(-.15)} disabled={camera.zoom <= .65} aria-label="Zoom out">Zoom −</button>
        <button type="button" onClick={() => setCamera(detailView)}>{detailLabel}</button>
        <button type="button" onClick={() => setCamera(initial)}>Reset view</button>
      </div>
      <p className="model3d-hint" id={hint}>Drag to turn, or focus the model and use arrow keys. Use + and − to zoom and Home to reset. Vertical swipes still scroll the page.</p>
    </>
  );
}

const LAYERS: readonly { id: FiberLayer; name: string; width: string; text: string; anchor: number; side: 1 | -1 }[] = [
  { id: 'coating', name: 'Coating', width: '242 µm', text: 'The outside protects the glass.', anchor: -135, side: 1 },
  { id: 'cladding', name: 'Cladding', width: '125 µm', text: 'The surrounding glass has a lower refractive index than the core.', anchor: 8, side: -1 },
  { id: 'core', name: 'Core', width: 'about 9 µm of light', text: 'The central glass guides the light. The light stays in the guided mode rather than traveling through the protective coating.', anchor: 134, side: 1 },
];

/** The three layers, the light inside them, and a line from each layer to its name. */
function FiberDrawing({ camera, lit, chosen }: { camera: Camera; lit: boolean; chosen: FiberLayer | null }) {
  const { cladding, core } = FIBER_LAYERS;
  const at = (x: number, y = 0, z = 0): Point3 => project([x, y, z], camera);
  const dim = (layer: FiberLayer) => chosen && chosen !== layer ? .16 : 1;
  const [start, end] = [at(-205), at(core.to)];
  const line = `M${start[0].toFixed(1)} ${start[1].toFixed(1)}L${end[0].toFixed(1)} ${end[1].toFixed(1)}`;
  // Past the cut face nothing guides the light any more, so it spreads.
  const cone = [at(core.to, 6), at(core.to + 92, 34), at(core.to + 92, -34), at(core.to, -6)];
  const spread = at(core.to + 92);
  const faces = fiberScene(camera);
  const endOn = Math.abs(end[0] - start[0]) < 130;
  return <>
    <defs>
      <linearGradient id="fiber-exit" gradientUnits="userSpaceOnUse" x1={end[0]} y1={end[1]} x2={spread[0]} y2={spread[1]}>
        <stop offset="0" stopColor="#ffd591" stopOpacity=".85" /><stop offset="1" stopColor="#ffb454" stopOpacity="0" />
      </linearGradient>
    </defs>
    {faces.map(({ layer, points, color, opacity }, index) => <polygon key={index} className="fiber-face" fill={color} stroke={opacity === 1 ? color : 'none'}
      strokeWidth=".7" opacity={opacity * dim(layer)} points={points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />)}
    {lit && <g className="fiber-light" opacity={chosen === 'coating' ? .5 : 1}>
      {!endOn && <polygon fill="url(#fiber-exit)" points={cone.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} />}
      {endOn ? <>
        <circle cx={end[0]} cy={end[1]} r={26 * camera.zoom} className="fiber-glow-end" /><circle cx={end[0]} cy={end[1]} r={8 * camera.zoom} fill="#fff6dc" />
      </> : <>
        <path className="fiber-glow" d={line} /><path className="fiber-ray" d={line} /><path className="fiber-pulse" d={line} />
      </>}
    </g>}
    {LAYERS.map(({ id, name, width, anchor, side }, index) => {
      // End on, the layers line up behind each other, so the names fan out to the right instead.
      const { r } = FIBER_LAYERS[id];
      const from = endOn ? at(id === 'core' ? core.to : id === 'cladding' ? cladding.to : -62, [.72, 0, 0][index]! * r, (end[2] > start[2] ? -1 : 1) * [.68, .96, .3][index]! * r) : at(anchor, side * r);
      const text = endOn ? [536, 92 + index * 62] : [from[0], Math.max(30, Math.min(300, from[1] - side * 46))];
      const below = !endOn && side < 0;
      return <g key={id} className="fiber-callout" opacity={dim(id) < 1 ? .4 : 1} data-layer={id}>
        <path d={endOn ? `M${from[0].toFixed(1)} ${from[1].toFixed(1)}L${text[0]! - 52} ${text[1]! - 4}` : `M${from[0].toFixed(1)} ${from[1].toFixed(1)}V${(text[1]! + (below ? -18 : 18)).toFixed(1)}`} />
        <circle cx={from[0]} cy={from[1]} r="3.5" />
        <text x={text[0]} y={text[1]! + (below ? 4 : 0)} textAnchor="middle">{name}</text>
        <text className="fiber-width" x={text[0]} y={text[1]! + (below ? 19 : 14)} textAnchor="middle">{width}</text>
      </g>;
    })}
  </>;
}

/** End on and to scale, which the cutaway is not: this is how small the part that carries the light is. */
function FiberScale({ chosen }: { chosen: FiberLayer | null }) {
  const unit = 200 / 242;
  return <figure className="fiber-scale">
    <svg viewBox="0 0 280 300" role="img" aria-label="End of the fiber drawn to scale: a 242 micrometer coating, 125 micrometer cladding and a spot of light about 9 micrometers wide.">
      <circle cx="140" cy="116" r={121 * unit} fill="#6b5fc2" opacity={chosen && chosen !== 'coating' ? .3 : 1} />
      <circle cx="140" cy="116" r={62.5 * unit} fill="#a9d4f2" opacity={chosen && chosen !== 'cladding' ? .45 : 1} />
      <circle className="fiber-scale-glow" cx="140" cy="116" r="11" />
      <circle cx="140" cy="116" r={4.6 * unit} fill="#ff8a00" />
      {[[242, 238, '242 µm coating'], [125, 262, '125 µm cladding'], [9.2, 286, '9.2 µm of light']].map(([size, y, text]) => {
        const half = Number(size) / 2 * unit;
        return <g key={text} className="fiber-rule">
          <path d={`M${140 - half} ${y}H${140 + half}M${140 - half} ${Number(y) - 4}v8M${140 + half} ${Number(y) - 4}v8`} />
          <text x="140" y={Number(y) - 5} textAnchor="middle">{text}</text>
        </g>;
      })}
    </svg>
    <figcaption><strong>The same fiber, to scale</strong> Widths from <a href="https://csmedia.corning.com/media/worldwide/coc/documents/Fiber/product-information-sheets/PI-1424-AEN.pdf" target="_blank" rel="noreferrer">Corning’s SMF-28 Ultra data sheet</a>. The light’s width is its mode field at 1310 nm.</figcaption>
  </figure>;
}

export default function OpticalModel(props: OpticalModelProps) {
  const [lit, setLit] = useState(true);
  const [chosen, setChosen] = useState<FiberLayer | null>(null);
  if (props.kind === 'fiber') {
    return (
      <div className="fiber-model">
        <div className="fiber-main">
          <ModelView title="3D fiber cutaway" faces={[]} labels={[]} initial={FIBER_CAMERA}
            draw={(camera) => <FiberDrawing camera={camera} lit={lit} chosen={chosen} />}
            detailView={{ yaw: -Math.PI / 2, pitch: 0, zoom: 1.5 }} detailLabel="Cross-section" />
          <button type="button" className="notebook-run" aria-pressed={lit} onClick={() => setLit(!lit)}>Show guided light</button>
          <p className="model3d-state" role="status">{lit ? 'Light exits from the center of the core.' : 'The three layers share one axis. Turn to the cross-section to see them end-on.'}</p>
        </div>
        <FiberScale chosen={chosen} />
        <div className="fiber-key" role="group" aria-label="Pick out one layer">
          {LAYERS.map(({ id, name, width, text }) => <button key={id} type="button" data-layer={id} aria-pressed={chosen === id}
            onClick={() => setChosen(chosen === id ? null : id)}>
            <strong>{name}</strong><em>{width}</em><span>{text}</span>
          </button>)}
        </div>
      </div>
    );
  }
  if (props.kind === 'equipment') {
    const { faces, labels } = equipmentGeometry(props.selected, props.changed);
    return <ModelView title="3D optical equipment and signal flow" faces={faces} labels={labels}
      initial={EQUIPMENT_CAMERA} detailView={{ yaw: 0, pitch: 0, zoom: 1.05 }} detailLabel="Follow signal left to right" />;
  }
  const { faces, labels, cut, carrying } = networkGeometry(props.network, props.active, props.focus, props.operator);
  return (
    <>
      <ModelView title="3D modeled fiber network" faces={faces} labels={labels} initial={props.operator ? OPERATOR_CAMERA : NETWORK_CAMERA}
        detailView={{ yaw: 0, pitch: Math.PI / 2, zoom: 1.15 }} detailLabel="Top view" />
      <p className="model3d-state" role="status">
        {carrying.length ? `Carrying traffic: ${carrying.join(' → ')}.` : 'No spans carrying traffic.'}
        {' '}{cut.length ? `Cut: ${cut.join(', ')} (marked ×).` : 'No cut spans.'}
        {!!props.focus?.length && ` Highlighted for review: ${props.focus.join(' → ')}.`}
      </p>
    </>
  );
}
