import { useState } from 'react';
import { exchangeAt, wrappersAt, type Direction, type Wrapper } from '../../lib/trip';
import type { LearnTripModule } from '../../types';
import { Frame, Switch } from './shared';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Nested boxes, outermost first. Each box is labeled in words with its layer. */
function Boxes({ wrappers, layerLabels }: { wrappers: Wrapper[]; layerLabels: Record<string, string> }) {
  const [outer, ...rest] = wrappers;
  if (!outer) return <div className="learn-photo">The photo</div>;
  return (
    <div className="learn-wrap">
      <span className="learn-wrap-label">{outer.name} <small>({layerLabels[outer.layer]} layer)</small></span>
      <Boxes wrappers={rest} layerLabels={layerLabels} />
    </div>
  );
}

export function TripModule({ data, onOpenOptical }: { data: LearnTripModule; onOpenOptical?: () => void }) {
  const { steps, layers, nesting } = data;
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<Direction>('sending');
  const [shown, setShown] = useState<Record<string, number>>({});
  const [reduced] = useState(prefersReducedMotion);

  const current = steps[step]!;
  const layerLabels = Object.fromEntries(layers.map((layer) => [layer.id, layer.label]));
  const total = current.exchange?.length ?? 0;
  const count = reduced ? total : (shown[current.id] ?? 0);
  const messages = exchangeAt(current, count);
  const wrapped = wrappersAt(steps, nesting, step, direction);
  const introduced = current.wrappers ?? [];

  const art = (
    <div className="learn-trip">
      <div>
        <p className="learn-pick"><strong>{current.layerLabel}</strong></p>

        {total > 0 && (
          <>
            <ol className="learn-ranked" aria-label="Messages in this step">
              {messages.map((message, index) => (
                <li key={index}><strong>{message.from === 'you' ? 'You' : 'Them'}:</strong> {message.says}</li>
              ))}
              {messages.length === 0 && <li>No messages yet.</li>}
            </ol>
            {!reduced && (
              <div className="learn-control">
                <button type="button" className="learn-try" disabled={count >= total}
                  onClick={() => setShown({ ...shown, [current.id]: count + 1 })}>Next message</button>
                <button type="button" className="learn-try" disabled={count >= total}
                  onClick={() => setShown({ ...shown, [current.id]: total })}>Show all</button>
              </div>
            )}
          </>
        )}

        {step >= 3 && (
          <>
            <Switch
              id="trip-direction-label"
              label="Direction"
              value={direction}
              options={[{ value: 'sending', label: 'Sending' }, { value: 'arriving', label: 'Arriving' }]}
              onChange={setDirection}
            />
            <Boxes wrappers={wrapped} layerLabels={layerLabels} />
            {introduced.length > 0 && (
              <p className="learn-pick">
                {direction === 'sending' ? 'Put on at this step' : 'Taken off at this step'}: {introduced.join(', ')}.
              </p>
            )}
          </>
        )}

        {step === steps.length - 1 && onOpenOptical && (
          <p className="learn-pick">
            <button type="button" className="learn-try" onClick={onOpenOptical}>Follow the light: the photo journey</button>
          </p>
        )}
      </div>

      <ol className="learn-layers" aria-label="The six layers">
        {layers.map((layer) => (
          <li key={layer.id} aria-current={layer.id === current.layer || layer.id === current.alsoLayer ? 'step' : undefined}>
            {layer.label}
            {layer.id === current.layer || layer.id === current.alsoLayer ? ' (this step)' : ''}
          </li>
        ))}
      </ol>
      <p className="learn-total" role="status">
        Step {step + 1} of {steps.length}: {current.layerLabel}.
      </p>
    </div>
  );

  const readAll = (
    <table className="learn-table learn-static">
      <caption>Each step and its layer</caption>
      <thead><tr><th scope="col">Step</th><th scope="col">Layer</th><th scope="col">Puts around the data</th></tr></thead>
      <tbody>
        {steps.map((item, index) => (
          <tr key={item.id}>
            <td>{index + 1}. {item.label}</td>
            <td>{item.layerLabel}</td>
            <td>{item.wrappers?.join(', ') ?? '–'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return <Frame data={data} step={step} onStep={setStep} art={art} readAll={readAll} />;
}
