import { useState } from 'react';
import { itemsFor } from '../../lib/portfolio';
import type { CienaSnapshot, LearnCienaModule } from '../../types';
import { Frame, Photo } from './shared';

/** The 6500 shelf and the patch panels above it, as a percent of the photo. */
const SHELF = { x: 20, y: 40, w: 62, h: 58 };

export function CienaModule({
  data,
  ciena,
  titles,
}: {
  data: LearnCienaModule;
  ciena: CienaSnapshot;
  /** Chapter titles by section id, for the links. */
  titles: Record<string, string>;
}) {
  const { layers, steps } = data;
  const [step, setStep] = useState(0);
  const layer = layers[step]!;
  const items = itemsFor(layer, ciena.products, ciena.software);

  const art = (
    <div className="learn-ciena">
      <div>
        <p className="learn-key">Software above decides what the equipment should do. Equipment below carries the light.</p>
        <ol className="learn-stack" aria-label="Ciena's layers, from the chip at the bottom to software at the top">
          {layers.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                className={`learn-layer is-${item.kind}`}
                aria-pressed={index === step}
                onClick={() => setStep(index)}
              >
                <span className="learn-layer-kind">{item.kind === 'hardware' ? 'Equipment' : 'Software'}</span>
                <span className="learn-layer-name">{item.label}</span>
                <span className="learn-layer-items">{itemsFor(item, ciena.products, ciena.software).map((i) => i.name).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <Photo
          compact
          src="ciena-6500-rack.jpg"
          width={900}
          height={1200}
          alt="A Ciena 6500 shelf with the Ciena logo and blue status lights, mounted in a rack below two fiber patch panels with yellow fiber cords"
          caption="A Ciena 6500 shelf in a rack, with fiber patch panels above it."
          data={data}
          sourceId="photo-6500"
        >
          {step === 1 && (
            <div className="learn-spot" style={{ left: `${SHELF.x}%`, top: `${SHELF.y}%`, width: `${SHELF.w}%`, height: `${SHELF.h}%` }}>
              <span>6500 shelf</span>
            </div>
          )}
        </Photo>
      </div>

      <div className="learn-ciena-detail">
        <h4>{layer.label}</h4>
        {items.map((item) => (
          <article className="learn-product" key={item.name}>
            <h5>{item.name}</h5>
            {item.spec && <p className="learn-spec">{item.spec}</p>}
            <p>{item.plain}</p>
            <a href={item.link}>Ciena's page ↗</a>
          </article>
        ))}
        <p className="learn-pick">
          Explored in:{' '}
          {layer.chapters.map((id, index) => (
            <span key={id}>
              {index > 0 && ', '}
              <a href={`#${id}`}>{titles[id] ?? id}</a>
            </span>
          ))}
        </p>
      </div>

      <p className="learn-total" role="status">
        {layer.label}: {items.map((i) => i.name).join(', ')}.
      </p>
    </div>
  );

  const readAll = (
    <table className="learn-table learn-static">
      <caption>The six layers, with Ciena's products and the chapters that explore them</caption>
      <thead><tr><th scope="col">Layer</th><th scope="col">Kind</th><th scope="col">Products</th><th scope="col">Chapters</th></tr></thead>
      <tbody>
        {layers.map((item) => (
          <tr key={item.id}>
            <td>{item.label}</td>
            <td>{item.kind}</td>
            <td>{itemsFor(item, ciena.products, ciena.software).map((i) => i.name).join(', ')}</td>
            <td>{item.chapters.map((id) => titles[id] ?? id).join(', ')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return <Frame data={data} kicker={`Start here · ${steps.length} layers`} step={step} onStep={setStep} art={art} readAll={readAll} />;
}
