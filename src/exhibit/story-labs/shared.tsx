import { useId } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import lightRaw from '../../data/learn-light.json';
import { OPTICAL_HASH, OPTICAL_RATES } from '../../lib/optical-restoration';
import { ExhibitLink } from '../nav';
import { hoverOpen } from '../hoverIntent';

export interface LabSource {
  id: string;
  label: string;
  url: string;
  published?: string;
  readOn: string;
}

export const rateWords = (gbps: number): string =>
  gbps >= 1000 ? `${Number((gbps / 1000).toFixed(2))} Tb/s` : `${gbps} Gb/s`;

/** Moves focus along a row of buttons with the arrow keys, Home and End, and runs `onMove` with the new index. */
export function arrowNav(
  event: ReactKeyboardEvent,
  index: number,
  count: number,
  onMove: (next: number) => void,
  axis: 'horizontal' | 'vertical' | 'both' = 'both',
): void {
  const horizontal = axis !== 'vertical';
  const vertical = axis !== 'horizontal';
  const back = (horizontal && event.key === 'ArrowLeft') || (vertical && event.key === 'ArrowUp');
  const forward = (horizontal && event.key === 'ArrowRight') || (vertical && event.key === 'ArrowDown');
  let next: number | null = null;
  if (back) next = index === 0 ? count - 1 : index - 1;
  else if (forward) next = index === count - 1 ? 0 : index + 1;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = count - 1;
  if (next === null) return;
  event.preventDefault();
  onMove(next);
}

/** A row of native toggle buttons; exactly one is pressed. */
export function Seg<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (next: T) => void;
}) {
  const id = useId();
  return (
    <div className="lab-field">
      <span className="lab-label" id={id}>
        {label}
      </span>
      <div className="lab-seg" role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            className="lab-seg-btn"
            aria-pressed={value === option.value}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            {...hoverOpen(() => onChange(option.value))}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The strip above every lab: what it is, and whether its data is invented. */
export function LabHead({ name, madeUp, children }: { name: string; madeUp?: string; children?: ReactNode }) {
  return (
    <div className="lab-head">
      <p className="lab-name">Lab · {name}</p>
      {madeUp ? (
        <p className="lab-madeup">
          <span className="lab-madeup-tag">Made-up data</span>
          {madeUp}
        </p>
      ) : null}
      {children}
    </div>
  );
}

/** Two labs share the drill's cities and distances but not its assumptions, so the same request can end differently. */
export function DrillDifference() {
  const lab = lightRaw.rates.find((rate) => rate.gbps === 800)!;
  const drill = OPTICAL_RATES.find((rate) => rate.gbps === 800)!;
  return (
    <p className="lab-difference">
      <strong>Same four cities as the fiber-cut drill, different assumptions.</strong> Here 800 Gb/s
      takes {lab.slots} of {lightRaw.network.slotCount} slots (lanes of color) and
      reaches {lab.reachKm.toLocaleString('en-US')} km, a planning figure for Ciena’s WaveLogic 6. In
      the <ExhibitLink hash={OPTICAL_HASH}>drill</ExhibitLink> it takes {drill.slots} of 16 and reaches {drill.reachKm} km,
      a limit made up for practice, and other traffic fills different slots. So the 130 km route through Baltimore can
      carry 800 Gb/s here but not in the drill.
    </p>
  );
}

/** The sentence a lab announces after each change. */
export function LabStatus({ children }: { children: ReactNode }) {
  return (
    <p className="lab-status" role="status">
      {children}
    </p>
  );
}

export function SourceLine({ ids, sources, lead = 'Source' }: { ids: string[]; sources: LabSource[]; lead?: string }) {
  const found = ids
    .map((id) => sources.find((source) => source.id === id))
    .filter((source): source is LabSource => Boolean(source));
  if (found.length === 0) return null;
  return (
    <p className="lab-source">
      {lead}:{' '}
      {found.map((source, index) => (
        <span key={source.id}>
          {index > 0 ? '; ' : ''}
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.label}
          </a>{' '}
          <span className="lab-source-date">
            ({source.published ? `${source.published}, ` : ''}read {source.readOn})
          </span>
        </span>
      ))}
    </p>
  );
}
