import { useRef, useState } from 'react';
import tripRaw from '../../data/learn-trip.json';
import { wrappersAt, type Direction, type Wrapper } from '../../lib/trip';
import type { LearnTripModule } from '../../types';
import { hoverOpen } from '../hoverIntent';
import { arrowNav, LabHead, LabStatus, Seg, SourceLine } from './shared';

const data = tripRaw as unknown as LearnTripModule;
const layerLabel = Object.fromEntries(data.layers.map((layer) => [layer.id, layer.label]));
const photoSource = data.sources.find((source) => source.id === data.photo.sourceId);

/** Envelopes drawn inside each other, outermost first. */
function Envelopes({ wrappers, fresh, depth = 0 }: { wrappers: Wrapper[]; fresh: string[]; depth?: number }) {
  const [outer, ...rest] = wrappers;
  if (!outer) return <div className="lab-payload">The photo</div>;
  return (
    <div
      className={`lab-envelope is-depth-${Math.min(depth, 3)}${fresh.includes(outer.name) ? ' is-fresh' : ''}`}
    >
      <span className="lab-envelope-label">
        {outer.name} <small>{layerLabel[outer.layer]}</small>
      </span>
      <Envelopes wrappers={rest} fresh={fresh} depth={depth + 1} />
    </div>
  );
}

/** One request, eight steps: each adds an envelope until the last one is made of light. */
export function TripLab() {
  const { steps, layers, nesting, photo } = data;
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<Direction>('sending');
  const chips = useRef<(HTMLButtonElement | null)[]>([]);
  const current = steps[step]!;
  const wrapped = wrappersAt(steps, nesting, step, direction);
  const fresh = current.wrappers ?? [];
  const spot = current.spot ? photo.spots[current.spot] : null;

  const go = (next: number, focus = false) => {
    setStep(next);
    if (focus) chips.current[next]?.focus();
  };

  return (
    <div className="lab lab--trip">
      <LabHead name="Envelope stepper" madeUp="photos.example.com and 192.0.2.10 are reserved example names." />

      <div className="lab-steps" role="group" aria-label="Steps of the trip">
        {steps.map((item, index) => (
          <button
            key={item.id}
            type="button"
            ref={(node) => {
              chips.current[index] = node;
            }}
            className="lab-step"
            aria-pressed={index === step}
            aria-label={`Step ${index + 1}: ${item.label}`}
            tabIndex={index === step ? 0 : -1}
            onClick={() => go(index)}
            onKeyDown={(event) => arrowNav(event, index, steps.length, (next) => go(next, true), 'horizontal')}
            {...hoverOpen(() => go(index))}
          >
            <span className="lab-step-n">{index + 1}</span>
            <span className="lab-step-label">{item.label}</span>
          </button>
        ))}
      </div>

      <div className="lab-trip">
        <figure className="lab-photo">
          <div className="lab-photo-frame">
            <picture>
              <source
                srcSet={`${import.meta.env.BASE_URL}learn/${photo.src.replace(/\.jpg$/, '.webp')}`}
                type="image/webp"
              />
              <img
                src={`${import.meta.env.BASE_URL}learn/${photo.src}`}
                width={photo.width}
                height={photo.height}
                alt={photo.alt}
                loading="lazy"
              />
            </picture>
            {spot ? (
              <div
                className="lab-spot"
                style={{ left: `${spot.x}%`, top: `${spot.y}%`, width: `${spot.w}%`, height: `${spot.h}%` }}
              >
                <span>{spot.label}</span>
              </div>
            ) : null}
          </div>
          <figcaption className="lab-photo-cap">
            {photo.caption}{' '}
            {photoSource ? (
              <>
                <a href={photoSource.url} target="_blank" rel="noreferrer">
                  {photoSource.label}
                </a>
                , resized.
              </>
            ) : null}
          </figcaption>
        </figure>

        <div className="lab-trip-body">
          <p className="lab-kicker">
            Step {step + 1} of {steps.length} · {current.layerLabel}
          </p>
          <h4 className="lab-title">{current.title}</h4>
          <p className="lab-copy">{current.plain}</p>
          <p className="lab-gear">
            <span className="lab-label">Equipment</span> {current.gear}
            {spot ? `. ${spot.text}` : current.gear ? '. Not in the photo.' : ''}
          </p>

          {current.exchange?.length ? (
            <ol className="lab-exchange" aria-label="Messages in this step">
              {current.exchange.map((message, index) => (
                <li key={index} className={message.from === 'you' ? 'is-you' : 'is-them'}>
                  <span className="lab-label">{message.from === 'you' ? 'You' : 'Them'}</span> {message.says}
                </li>
              ))}
            </ol>
          ) : null}

          <Seg
            label="Direction"
            value={direction}
            options={[
              { value: 'sending', label: 'Sending' },
              { value: 'arriving', label: 'Arriving' },
            ]}
            onChange={setDirection}
          />
          <div className="lab-nest" aria-label={`Envelopes around the photo: ${wrapped.map((w) => w.name).join(' around ') || 'none yet'}`}>
            <Envelopes wrappers={wrapped} fresh={fresh} />
          </div>
          <p className="lab-note">
            {fresh.length
              ? `${direction === 'sending' ? 'Put on' : 'Taken off'} at this step: ${fresh.join(', ')}.`
              : 'No envelope changes at this step.'}
          </p>

          <p className="lab-label lab-ladder-label">Six layers</p>
          <ol className="lab-ladder" aria-label="The six layers">
            {layers.map((layer) => {
              const here = layer.id === current.layer || layer.id === current.alsoLayer;
              return (
                <li key={layer.id} className={here ? 'is-here' : undefined} aria-current={here ? 'step' : undefined}>
                  {layer.label}
                </li>
              );
            })}
          </ol>

          <div className="lab-actions">
            <button type="button" className="lab-btn" disabled={step === 0} onClick={() => go(step - 1)}>
              Previous step
            </button>
            <button type="button" className="lab-btn lab-btn--primary" disabled={step === steps.length - 1} onClick={() => go(step + 1)}>
              Next step
            </button>
          </div>
          <SourceLine ids={current.sourceIds ?? []} sources={data.sources} />
        </div>
      </div>
      <LabStatus>
        Step {step + 1} of {steps.length}: {current.label}. {wrapped.length} {wrapped.length === 1 ? 'envelope' : 'envelopes'} around the photo.
      </LabStatus>
    </div>
  );
}
