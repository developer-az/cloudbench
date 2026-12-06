import type { CSSProperties, ReactNode } from 'react';
import type { LearnModule, LearnSource } from '../../types';

/** "Source: a; b." links for the sources a step or section leans on. */
export function SourceLinks({ ids, sources }: { ids: string[]; sources: LearnSource[] }) {
  const found = sources.filter((source) => ids.includes(source.id));
  if (found.length === 0) return null;
  return (
    <p className="story-credit">
      Source:{' '}
      {found.map((source, index) => (
        <span key={source.id}>
          {index > 0 && '; '}
          <a href={source.url}>{source.label}</a>
        </span>
      ))}
      .
    </p>
  );
}

/** A small two-option switch. Every option is a native button with aria-pressed. */
export function Switch<T extends string>({
  label,
  id,
  value,
  options,
  onChange,
}: {
  label: string;
  id: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
}) {
  return (
    <div className="learn-control">
      <span id={id}>{label}</span>
      <div className="learn-seg" role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A photo with a credit line, in the style of the front page's figures. */
export function Photo({
  src,
  width,
  height,
  alt,
  caption,
  data,
  sourceId,
  compact,
  children,
}: {
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: ReactNode;
  data: LearnModule;
  sourceId: string;
  /** Smaller, with the caption underneath, for use inside a stage. */
  compact?: boolean;
  children?: ReactNode;
}) {
  const source = data.sources.find((item) => item.id === sourceId);
  return (
    <figure className={`learn-photo${compact ? ' is-compact' : ''}`}>
      <div className="learn-photo-frame">
        <img src={`${import.meta.env.BASE_URL}learn/${src}`} width={width} height={height} alt={alt} loading="lazy" />
        {children}
      </div>
      <figcaption>
        {caption}
        {source && (
          <>
            {' '}
            <a href={source.url}>{source.label}</a>.
          </>
        )}
      </figcaption>
    </figure>
  );
}

/**
 * The shared chapter layout: a kicker and title, the story, an optional figure, the dark stage with
 * words and a picture, step buttons, "what Ciena says" cards, notes, "Read all the steps", the
 * "go deeper" sections and the dated sources.
 */
export function Frame({
  data,
  kicker,
  step,
  onStep,
  art,
  figure,
  readAll,
  notes,
}: {
  data: LearnModule;
  kicker: string;
  step: number;
  onStep: (index: number) => void;
  art: ReactNode;
  /** A photo or diagram shown between the story and the stage. */
  figure?: ReactNode;
  /** Extra static content for the "Read all the steps" disclosure. */
  readAll?: ReactNode;
  /** Extra lines under the stage, after the made-up-data label. */
  notes?: ReactNode;
}) {
  const { slug, steps, sources } = data;
  const current = steps[step]!;
  return (
    <section className="story-learn" tabIndex={-1} id={`learn-${slug}`} aria-labelledby={`learn-${slug}-title`}>
      <header className="story-section-head learn-chapter-head">
        <div>
          <p className="learn-kicker">{kicker}</p>
          <h2 id={`learn-${slug}-title`}>{data.title}</h2>
        </div>
        <p className="learn-story">{data.story}</p>
      </header>

      <p className="learn-plain"><strong>In plain words:</strong> {data.plainWords}</p>

      {figure}

      <div className="story-stage">
        <div className="story-stage-copy" aria-live="polite" aria-atomic="true">
          <p className="learn-step-count">Step {step + 1} of {steps.length}</p>
          <h3>{current.title}</h3>
          <p>{current.plain}</p>
          <SourceLinks ids={current.sourceIds ?? []} sources={sources} />
        </div>
        <div className="story-stage-art">{art}</div>
        <div className="story-steps" role="group" aria-label={`${data.title}: steps`} style={{ '--steps': steps.length } as CSSProperties}>
          {steps.map(({ label }, index) => (
            <button type="button" key={label} aria-pressed={index === step} onClick={() => onStep(index)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="learn-says">
        <h3>What Ciena says</h3>
        <div className="learn-cards">
          {data.evidence.map((card) => (
            <article className="learn-card" key={card.title}>
              <h4>{card.title}</h4>
              <p>{card.text}</p>
              <SourceLinks ids={card.sourceIds} sources={sources} />
            </article>
          ))}
        </div>
      </div>

      <p className="story-model-note">{data.madeUp}</p>
      {notes}

      <details className="story-disclosure">
        <summary>Read all the steps</summary>
        <ol>
          {steps.map((item) => (
            <li key={item.title}>
              <strong>{item.title}</strong> {item.plain}
            </li>
          ))}
        </ol>
        {readAll}
      </details>

      {data.deeper.map((item) => (
        <details className="story-disclosure" key={item.summary}>
          <summary>{item.summary}</summary>
          <p>{item.text}</p>
          <SourceLinks ids={item.sourceIds} sources={sources} />
        </details>
      ))}

      <p className="story-credit">
        Sources:{' '}
        {sources.map((source, index) => (
          <span key={source.id}>
            {index > 0 && '; '}
            <a href={source.url}>{source.label}</a> ({source.published ?? 'undated'}, read {source.readOn})
          </span>
        ))}
        .
      </p>
    </section>
  );
}
