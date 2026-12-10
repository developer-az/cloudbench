import { useRef, useState } from 'react';
import cienaRaw from '../../data/ciena.json';
import learnRaw from '../../data/learn-ciena.json';
import { itemsFor } from '../../lib/portfolio';
import type { CienaSnapshot, LearnCienaModule } from '../../types';
import { hoverOpen } from '../hoverIntent';
import { ExhibitLink } from '../nav';
import { storyHash } from '../router';
import type { StorySlug } from '../router';
import { arrowNav, LabHead, LabStatus, SourceLine } from './shared';

const snapshot = cienaRaw as CienaSnapshot;
const data = learnRaw as unknown as LearnCienaModule;
const pad = (value: number) => String(value).padStart(2, '0');

/** Six layers, software on top and the chip at the bottom. Hover previews a layer; a click or Enter keeps it. */
export function CienaLab({ titles }: { titles: Record<string, string> }) {
  const [pinned, setPinned] = useState(0);
  const [preview, setPreview] = useState<number | null>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = preview ?? pinned;
  const layer = data.layers[shown]!;
  const step = data.steps[shown];
  const items = itemsFor(layer, snapshot.products, snapshot.software);
  const pinnedLayer = data.layers[pinned]!;
  const pinnedItems = itemsFor(pinnedLayer, snapshot.products, snapshot.software);
  // Drawn top-down, so the first row on screen is the last layer in the data.
  const order = data.layers.map((_, index) => index).reverse();

  const pin = (index: number) => {
    setPinned(index);
    setPreview(null);
  };

  return (
    <div className="lab lab--ciena">
      <LabHead name="Layer explorer" />
      <div className="lab-ciena">
        <div>
          <p className="lab-hint">Software decides; equipment carries the light. Point at a layer, or use the arrow keys.</p>
          <ol className="lab-layers" aria-label="Ciena's layers, software at the top and chips at the bottom">
            {order.map((index, row) => {
              const item = data.layers[index]!;
              const count = itemsFor(item, snapshot.products, snapshot.software).length;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    ref={(node) => {
                      buttons.current[index] = node;
                    }}
                    className={`lab-layer is-${item.kind}${index === shown ? ' is-shown' : ''}`}
                    aria-pressed={index === pinned}
                    tabIndex={index === pinned ? 0 : -1}
                    onClick={() => pin(index)}
                    onKeyDown={(event) =>
                      arrowNav(event, row, order.length, (nextRow) => {
                        const next = order[nextRow]!;
                        pin(next);
                        buttons.current[next]?.focus();
                      }, 'vertical')
                    }
                    {...hoverOpen(() => setPreview(index), () => setPreview(null))}
                  >
                    <span className="lab-layer-n">{pad(index + 1)}</span>
                    <span className="lab-layer-name">{item.label}</span>
                    <span className="lab-layer-kind">
                      {item.kind === 'hardware' ? 'Equipment' : 'Software'} · {count}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="lab-ciena-detail">
          <p className="lab-kicker">
            Layer {pad(shown + 1)} of {pad(data.layers.length)} · {layer.kind === 'hardware' ? 'Equipment' : 'Software'}
            {preview !== null && preview !== pinned ? <span className="lab-preview"> · preview</span> : null}
          </p>
          <h4 className="lab-title">{step?.title ?? layer.label}</h4>
          {step ? <p className="lab-copy">{step.plain}</p> : null}
          <ul className="lab-products">
            {items.map((item, index) => (
              <li key={`${item.name}-${index}`}>
                <p className="lab-product-name">{item.name}</p>
                {item.spec ? <p className="lab-product-spec">{item.spec}</p> : null}
                <p className="lab-product-plain">{item.plain}</p>
                <a className="lab-ext" href={item.link} target="_blank" rel="noreferrer">
                  Ciena's page
                </a>
              </li>
            ))}
          </ul>
          <p className="lab-explored">
            Explored in:{' '}
            {layer.chapters.map((id, index) => {
              const slug = id.replace(/^learn-/, '') as StorySlug;
              return (
                <span key={id}>
                  {index > 0 ? ', ' : ''}
                  <ExhibitLink hash={storyHash(slug)}>{titles[slug] ?? slug}</ExhibitLink>
                </span>
              );
            })}
          </p>
          <SourceLine ids={step?.sourceIds ?? []} sources={data.sources} />
        </div>
      </div>
      <LabStatus>
        {pinnedLayer.label}: {pinnedItems.map((item) => item.name).join(', ')}.
      </LabStatus>
    </div>
  );
}
