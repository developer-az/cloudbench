import { useId, useRef, useState } from 'react';
import { equipmentGeometry, fiberFaces, networkGeometry, project, type Camera, type EquipmentStage, type Face, type Label } from '../lib/optical-scene';
import type { Lightpath, Network } from '../lib/rwa';

export type OpticalModelProps = { kind: 'fiber' } | { kind: 'equipment'; selected: EquipmentStage | null; changed?: { stage: EquipmentStage; year: string } } | {
  kind: 'network';
  network: Network;
  active?: Lightpath;
  focus?: readonly string[];
  /** The drill's working view: from above, with every span named. */
  operator?: boolean;
};

const FIBER_CAMERA = { yaw: -.47, pitch: .23, zoom: 1.15 };
const NETWORK_CAMERA = { yaw: -.28, pitch: .72, zoom: 1.08 };
const OPERATOR_CAMERA = { yaw: .12, pitch: 1.2, zoom: .98 };
const EQUIPMENT_CAMERA = { yaw: -.16, pitch: .24, zoom: 1.16 };
const limit = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

function ModelView({ title, faces, labels, initial, detailView, detailLabel }: {
  title: string;
  faces: Face[];
  labels: Label[];
  initial: Camera;
  detailView: Camera;
  detailLabel: string;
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

export default function OpticalModel(props: OpticalModelProps) {
  const [lit, setLit] = useState(false);
  if (props.kind === 'fiber') {
    return (
      <>
        <ModelView title="3D fiber cutaway" faces={fiberFaces(lit)} labels={[]} initial={FIBER_CAMERA}
          detailView={{ yaw: -Math.PI / 2, pitch: 0, zoom: 1.65 }} detailLabel="Cross-section" />
        <button type="button" className="notebook-run" aria-pressed={lit} onClick={() => setLit(!lit)}>Show guided light</button>
        <p className="model3d-state" role="status">{lit ? 'Light exits from the center of the core.' : 'The three layers share one axis. Turn to the cross-section to see them end-on.'}</p>
        <dl className="fiber-key">
          <div><dt>Coating</dt><dd>The outside protects the glass.</dd></div>
          <div><dt>Cladding</dt><dd>The surrounding glass has a lower refractive index than the core.</dd></div>
          <div><dt>Core</dt><dd>The central glass guides the light. The light stays in the guided mode rather than traveling through the protective coating.</dd></div>
        </dl>
      </>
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
