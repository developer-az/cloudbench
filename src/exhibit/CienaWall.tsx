import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import showcaseRaw from '../data/ciena-showcase.json';
import fieldNewsRaw from '../data/field-news.json';
import type { FieldNewsModule } from '../lib/field-news';
import type { CienaShowcaseModule, ShowcaseSignalStage, ShowcaseSource } from '../types';
import { CienaRecentNews } from './CienaRecentNews';
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { ModelCell } from './ModelCell';
import './ciena-wall.css';

const data = showcaseRaw as CienaShowcaseModule;
const fieldNews = fieldNewsRaw as FieldNewsModule;
const newsSources = [...data.sources, ...fieldNews.sources.filter((s) => !data.sources.some((d) => d.id === s.id))];

// Mirrors the four eras the legacy showcase defines (src/pages/CienaShowcase.tsx). The accents step
// from ink to the room's amber where the old showcase stepped through four blues.
const ERAS = [
  { from: 1992, to: 2000, range: '1992-2000', name: 'Founding', accent: '#10141d' },
  { from: 2001, to: 2010, range: '2001-2010', name: 'Survival and scale', accent: '#3b4454' },
  { from: 2015, to: 2017, range: '2015-2017', name: 'Software', accent: '#8a4f00' },
  { from: 2023, to: 2026, range: '2023-2026', name: 'AI', accent: '#c87a10' },
] as const;

const ERA_GROUPS = ERAS.map((era) => ({
  era,
  items: data.timeline
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => Number(entry.year) >= era.from && Number(entry.year) <= era.to),
}));

const sourceById = new Map(data.sources.map((source) => [source.id, source]));
const pickSources = (ids: string[]) =>
  ids
    .map((id) => sourceById.get(id))
    .filter((source): source is ShowcaseSource => Boolean(source));

const SIGNAL_STAGES = [
  { id: 'client', label: 'Client handoff', step: 'Data comes in', plain: 'Customer traffic arrives as bits. Inside the equipment those 1s and 0s are electrical signals. There is no fiber journey yet.', changes: 'How customer traffic joins the path', product: 'Waveserver', role: 'A compact transport platform for data center interconnect (links between data centers). Client signals enter at the edge; a Waveserver can also host the coherent line interface.', sources: ['waveserver'], hash: '#learn-trip' },
  { id: 'coherent', label: 'Coherent optics', step: 'Data becomes light', plain: 'Optics shape a laser’s light so that the light itself carries the bits. This is where data stops being electrical.', changes: 'How much data one color of light carries', product: 'WaveLogic', role: 'At the line interface, coherent optics encode client bits on a wavelength: one color of light carrying one stream of data. The receiving optics recover those bits at the far end.', sources: ['wavelogic6'], hash: '#learn-light' },
  { id: 'line', label: 'Photonic line', step: 'Light travels on', plain: 'That light joins other colors on one fiber, is boosted along the way, and is steered toward the next city.', changes: 'How much light a fiber carries, and where it goes', product: '6500 · Reconfigurable Line System', role: 'The photonic layer combines wavelengths on fiber, amplifies them and directs them at switching sites. The 6500 family also supports packet and coherent transport functions.', sources: ['6500', 'rls'], hash: '#optical-restoration' },
  { id: 'control', label: 'Control software', step: 'Software steers', plain: 'Software picks settings and routes, then sends instructions to the three parts below. Your data never passes through it.', changes: 'How operators set up and adjust the path', product: 'Navigator NCS · Liquid Spectrum · Blue Planet', role: 'Navigator plans and provisions optical paths. Liquid Spectrum uses telemetry (live readings) for optical capacity changes. Blue Planet manages service inventory and orchestration across vendors; the traffic stays on the line below.', sources: ['navigator', 'liquid-spectrum', 'blueplanet'], hash: '#learn-incident' },
] as const;

type Stage = (typeof SIGNAL_STAGES)[number];
const stageOf = (id: ShowcaseSignalStage | null) => SIGNAL_STAGES.find((item) => item.id === id);

// Every wave repeats every 80 units and each drawing is 400 wide, so neighbours join up into one signal.
const BITS = Array.from({ length: 7 }, (_, at) => `H${at * 80 - 80}V34h24V86h16V34h12V86h28`).join('');
const WAVE = (half: number, height: number) => `M-80 60${Array.from({ length: Math.ceil(560 / half) }, (_, at) => `q${half / 2} ${at % 2 ? height : -height} ${half} 0`).join('')}`;
const COLOURS = [[40, 84], [20, 62], [26.667, 40]] as const;

/** What moves at each part: square steps are electrical bits, a smooth wave is light, dashes are instructions. */
function StageArt({ id }: { id: Stage['id'] }) {
  return (
    <svg className="signal-art" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {(id === 'client' || id === 'coherent') && <svg width={id === 'client' ? 400 : 160} height="120" viewBox={`0 0 ${id === 'client' ? 400 : 160} 120`}>
        <path className="is-data is-moving" d={`M-80 86${BITS}`} /></svg>}
      {id === 'coherent' && <><svg x="240" width="160" height="120" viewBox="240 0 160 120"><path className="is-light is-moving" d={WAVE(40, 84)} /></svg>
        <path className="is-box" d="M160 14h80v92h-80z" /><path className="is-beam" d="M184 60h32" /></>}
      {id === 'line' && <><path className="is-fiber" d="M0 8h400M0 112h400" />
        {COLOURS.map(([half, height], at) => <path key={half} className="is-light is-moving" data-colour={at} d={WAVE(half, height)} />)}</>}
      {id === 'control' && <path className="is-control" d="M200 0v60M66 60h268M66 60v60M200 60v60M334 60v60" />}
    </svg>
  );
}

function SignalStory({ picked, onPick, changed }: { picked: Stage['id']; onPick: (id: Stage['id']) => void; changed?: { stage: Stage['id']; year: string } }) {
  const index = SIGNAL_STAGES.findIndex((item) => item.id === picked);
  const selected = SIGNAL_STAGES[index]!;
  const next = SIGNAL_STAGES[(index + 1) % SIGNAL_STAGES.length]!;
  // The signal only moves while someone can see it.
  const flow = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (!flow.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setLive(Boolean(entry?.isIntersecting)));
    observer.observe(flow.current);
    return () => observer.disconnect();
  }, []);
  return (
    <section id="signal-story" className="signal-story equipment-workshop" aria-label="From data to light, step by step">
      <div className="signal-flow" ref={flow} data-live={live || undefined} role="group" aria-label="Parts of the signal path">
        {SIGNAL_STAGES.map((item, at) => (
          <button key={item.id} type="button" data-stage={item.id} aria-pressed={picked === item.id} onClick={() => onPick(item.id)}>
            <StageArt id={item.id} />
            <span><b aria-hidden="true">{item.id === 'control' ? 'S' : at + 1}</b> {item.step}</span>
            <small>{item.label}</small>
          </button>
        ))}
      </div>
      <div className="signal-detail">
      <div className="signal-story-body">
        <div className="equipment-detail" aria-live="polite">
          <p className="signal-step">{selected.id === 'control' ? 'Separate from the data' : `Step ${index + 1} of 3`}</p>
          <h3>{selected.step}</h3>
          <p className="signal-plain">{selected.plain}</p>
          <p><strong>At Ciena: {selected.product}.</strong> {selected.role}</p>
          <p className="cw-signal-links">
            {pickSources([...selected.sources]).map((source) => (
              <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
            ))}
            <ExhibitLink hash={selected.hash}>Try this yourself</ExhibitLink>
          </p>
        </div>
        <button type="button" className="notebook-run signal-next" onClick={() => onPick(next.id)}>
          {index === SIGNAL_STAGES.length - 1 ? 'Start again: data comes in' : `Next: ${next.step.toLowerCase()}`} <span aria-hidden="true">→</span>
        </button>
      </div>
      <ModelCell model={{ kind: 'equipment', selected: picked, changed }} notes={<>
        <strong>The same path in 3D</strong>
        <span>Separate blue blocks are data, the amber beam is light, and dashed lines are instructions.
          It shows what each part does, not a real chassis or rack.</span>
      </>} />
      </div>
    </section>
  );
}

/** The 2016 milestone is a setting, so let the reader move it. */
function RateExample() {
  const [historicalRate, setHistoricalRate] = useState(100);
  return (
    <figure className="equipment-rate-example">
      <figcaption><strong>Try the 2016 rate settings</strong> · WaveLogic Ai's reported settings, not a reach model</figcaption>
      <label htmlFor="cw-historical-rate">Line rate <output htmlFor="cw-historical-rate">{historicalRate} Gb/s</output></label>
      <input id="cw-historical-rate" type="range" min={100} max={400} step={50} value={historicalRate}
        onChange={(event) => setHistoricalRate(Number(event.target.value))} />
      <div className="equipment-rate-gauge" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => <i key={index} data-filled={(index + 1) * 50 <= historicalRate || undefined} />)}
      </div>
      <p>Each block represents 50 Gb/s of line rate, not a wavelength slot. A higher setting carries more data;
        an operator might choose a lower rate for a longer route. The historical source does not give a reach for each setting.</p>
    </figure>
  );
}

const REVENUE = data.company.revenue;
// Optical dominates at 100% strength; the four smaller lines step down in ink density.
const TINTS = [
  'rgba(16, 20, 29, 0.92)',
  'rgba(16, 20, 29, 0.6)',
  'rgba(16, 20, 29, 0.45)',
  'rgba(16, 20, 29, 0.3)',
  'rgba(16, 20, 29, 0.17)',
];
// The revenue total and the optical share already head the bar; these four are the rest of the size.
const SIZE_STATS = [2, 3, 4, 5].map((index) => data.stats[index]!);

export function CienaWall() {
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<Stage['id']>('client');
  const [fresh, setFresh] = useState(false);
  const first = useRef(true);
  const yearRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // The milestone settles in on a change; the first render stays still.
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setFresh(true);
    const raf = requestAnimationFrame(() => setFresh(false));
    return () => cancelAnimationFrame(raf);
  }, [active]);

  const milestone = data.timeline[active]!;
  const eraIndex = Math.max(
    0,
    ERA_GROUPS.findIndex((group) => group.items.some((item) => item.index === active)),
  );
  const era = ERA_GROUPS[eraIndex]!;
  const sources = pickSources(milestone.sourceIds);
  const part = stageOf(milestone.stage);

  // Left and right walk the twelve years; up and down hop between eras; home and end land on the
  // first milestone of the first and last era.
  const onRailKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = data.timeline.length - 1;
    let next: number;
    if (event.key === 'ArrowRight') next = active === last ? 0 : active + 1;
    else if (event.key === 'ArrowLeft') next = active === 0 ? last : active - 1;
    else if (event.key === 'ArrowDown')
      next = ERA_GROUPS[(eraIndex + 1) % ERA_GROUPS.length]!.items[0]!.index;
    else if (event.key === 'ArrowUp')
      next =
        ERA_GROUPS[(eraIndex - 1 + ERA_GROUPS.length) % ERA_GROUPS.length]!.items[0]!.index;
    else if (event.key === 'Home') next = ERA_GROUPS[0]!.items[0]!.index;
    else if (event.key === 'End') next = ERA_GROUPS[ERA_GROUPS.length - 1]!.items[0]!.index;
    else return;
    event.preventDefault();
    setActive(next);
    yearRefs.current[next]?.focus();
  };

  const selectTimelineYear = (year: string) => {
    const index = data.timeline.findIndex((entry) => entry.year === year);
    if (index === -1) return;
    setActive(index);
    requestAnimationFrame(() => document.getElementById(`cw-year-${index}`)?.focus());
  };

  const focusRevenue = () => {
    const target = document.getElementById('cw-size-title');
    if (!target) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    target.focus({ preventScroll: true });
  };

  return (
    <section
      id="exhibit-company"
      className="cw-wall"
      aria-labelledby="cw-title"
      style={{ '--cw-accent': era.era.accent } as CSSProperties}
    >
      <header className="cw-head">
        <SectionLabel id="exhibit-company" className="cw-kicker" note="Ciena" />
        <div className="cw-mast">
          <h2 className="cw-heading" id="cw-title">Follow the signal into the fiber.</h2>
          <p className="cw-deck">
            Data goes in, light comes out, and the light travels on. Step through the path, then see what each year changed. The equipment here is from Ciena, based in Maryland.
          </p>
        </div>
      </header>

      <SignalStory picked={picked} onPick={setPicked} changed={part && { stage: part.id, year: milestone.year }} />
      <ExhibitLink className="exhibit-beat-link signal-onward" hash="#atlas-mbc-chain-east">
        Follow a real fiber network <span aria-hidden="true">→</span>
      </ExhibitLink>

      <div className="cw-body">
        <div className="cw-timeline">
          <p className="cw-timeline-label" id="cw-timeline-label">What changed, year by year <span>{era.era.range} · {era.era.name}</span></p>
          <div className="cw-rail" role="tablist" aria-labelledby="cw-timeline-label" onKeyDown={onRailKey}>
            {data.timeline.map((entry, index) => (
              <button key={entry.year} type="button" role="tab" id={`cw-year-${index}`}
                className="cw-year" aria-selected={index === active} aria-controls="cw-stage"
                tabIndex={index === active ? 0 : -1}
                ref={(node) => { yearRefs.current[index] = node; }}
                onClick={() => setActive(index)}
              >
                {entry.year}
              </button>
            ))}
          </div>
        </div>
        <div className="cw-history">
          <article id="cw-stage" className="cw-stage" role="tabpanel" aria-labelledby={`cw-year-${active}`}>
            <div className={`cw-stage-inner${fresh ? ' is-fresh' : ''}`}>
              <h3 className="cw-stage-title"><span>{milestone.year}</span> {milestone.title}</h3>
              <div className="cw-part">
                <ol aria-hidden="true">
                  {SIGNAL_STAGES.map((item, at) => <li key={item.id} data-on={item.id === part?.id || undefined}>
                    <b>{item.id === 'control' ? 'S' : at + 1}</b><StageArt id={item.id} />
                  </li>)}
                </ol>
                <p>{part ? <><strong>Changed: {part.step.toLowerCase()}.</strong> {part.changes}.</>
                  : <><strong>Changed: the company.</strong> No part of the signal path changed.</>}</p>
                {part && <button type="button" onClick={() => {
                  setPicked(part.id);
                  document.getElementById('signal-story')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                  document.querySelector<HTMLElement>(`#signal-story [data-stage="${part.id}"]`)?.focus({ preventScroll: true });
                }}>Show it on the path <span aria-hidden="true">↑</span></button>}
              </div>
              <div>
                <div className="cw-stage-change">
                  <p className="cw-change-label">What changed in the network, and why it matters</p>
                  <p className="cw-change-text">{milestone.change}</p>
                </div>
                <p className="cw-stage-text">{milestone.text}</p>
                {milestone.year === '2016' && <RateExample />}
              </div>
              <ul className="cw-sources" aria-label="Sources for this milestone">
                {sources.map((source) => (
                  <li key={source.id}>
                    <a className="cw-source" href={source.url} target="_blank" rel="noreferrer">
                      <span className="cw-source-label">{source.label}</span>
                      <span className="cw-source-meta">
                        {source.published} · read {source.readOn}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      </div>

      <details className="cw-reference">
        <summary>Recent news and reported company figures</summary>
        <CienaRecentNews
          items={fieldNews.items}
          sources={newsSources}
          onSelectTimeline={selectTimelineYear}
          onFocusRevenue={focusRevenue}
        />

        <aside className="cw-size" aria-labelledby="cw-size-title">
          <p className="cw-size-kicker" id="cw-size-title" tabIndex={-1}>
            Reported financials and company figures
          </p>
          <p className="cw-size-total">{REVENUE.total}</p>
          <p className="cw-size-note">{REVENUE.year}</p>
          <a href={sourceById.get('sec-fy2025')?.url} target="_blank" rel="noreferrer">FY2025 results source</a>

          <div className="cw-bar" aria-hidden="true">
            {REVENUE.segments.map((segment, index) => (
              <span
                key={segment.label}
                style={{ width: `${segment.percent}%`, background: TINTS[index] }}
              />
            ))}
          </div>

          <ul className="cw-legend">
            {REVENUE.segments.map((segment, index) => (
              <li key={segment.label}>
                <i style={{ background: TINTS[index] }} aria-hidden="true" />
                <span>{segment.label}</span>
                <b>{segment.percent}%</b>
              </li>
            ))}
          </ul>

          <ul className="cw-stats">
            {SIZE_STATS.map((stat) => (
              <li key={stat.label}>
                <p className="cw-stat-value">{stat.value}</p>
                <p className="cw-stat-label">{stat.label}</p>
                <p className="cw-stat-note">{stat.note}</p>
                {pickSources(stat.sourceIds).map((source) => (
                  <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
                ))}
              </li>
            ))}
          </ul>
        </aside>
      </details>
    </section>
  );
}
