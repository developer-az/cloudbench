import { useLayoutEffect, useRef, useState } from 'react';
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
  { from: 1992, to: 2000, range: '1992-2000', name: 'Founding', accent: '#14110d' },
  { from: 2001, to: 2010, range: '2001-2010', name: 'Survival and scale', accent: '#5a4a33' },
  { from: 2015, to: 2017, range: '2015-2017', name: 'Software', accent: '#8a6134' },
  { from: 2023, to: 2026, range: '2023-2026', name: 'AI', accent: '#b8782c' },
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
  { id: 'client', label: 'Client handoff', product: 'Waveserver', role: 'A compact transport platform for data center interconnect (links between data centers). Client signals enter at the edge; a Waveserver can also host the coherent line interface.', sources: ['waveserver'], hash: '#learn-trip' },
  { id: 'coherent', label: 'Coherent optics', product: 'WaveLogic', role: 'At the line interface, coherent optics encode client bits on a wavelength: one color of light carrying one stream of data. The receiving optics recover those bits at the far end.', sources: ['wavelogic6'], hash: '#learn-light' },
  { id: 'line', label: 'Photonic line', product: '6500 · Reconfigurable Line System', role: 'The photonic layer combines wavelengths on fiber, amplifies them and directs them at switching sites. The 6500 family also supports packet and coherent transport functions.', sources: ['6500', 'rls'], hash: '#optical-restoration' },
  { id: 'control', label: 'Control software', product: 'Navigator NCS · Liquid Spectrum · Blue Planet', role: 'Navigator plans and provisions optical paths. Liquid Spectrum uses telemetry (live readings) for optical capacity changes. Blue Planet manages service inventory and orchestration across vendors; the traffic stays on the line below.', sources: ['navigator', 'liquid-spectrum', 'blueplanet'], hash: '#learn-incident' },
] as const;

function SignalCutaway({ stage, year }: { stage: ShowcaseSignalStage | null; year: string }) {
  const [picked, setPicked] = useState<ShowcaseSignalStage | null>(stage);
  const [historicalRate, setHistoricalRate] = useState(100);
  const selected = SIGNAL_STAGES.find((item) => item.id === picked);
  return (
    <section className="cw-cutaway equipment-workshop" aria-label="Equipment workshop">
      <header>
        <h3>Today’s equipment</h3>
        <p><strong>{year} milestone:</strong> {SIGNAL_STAGES.find((item) => item.id === stage)?.label ?? 'No change to this signal path'}.
          {' '}The 3D model illustrates functions, not that year’s chassis or rack.</p>
      </header>
      <ol className="equipment-then-now" aria-label="From historical evidence to the modern model">
        <li><strong>Then · {year}</strong><span>Pick a year above to see what changed.</span></li>
        <li><strong>Now · where it fits</strong><span>Find ★ on the modern model, then pick a part below to inspect it.</span></li>
      </ol>
      {year === '2016' && <figure className="equipment-rate-example">
        <figcaption><strong>Try the 2016 rate settings</strong> · WaveLogic Ai's reported settings, not a reach model</figcaption>
        <label htmlFor="cw-historical-rate">Line rate <output htmlFor="cw-historical-rate">{historicalRate} Gb/s</output></label>
        <input id="cw-historical-rate" type="range" min={100} max={400} step={50} value={historicalRate}
          onChange={(event) => setHistoricalRate(Number(event.target.value))} />
        <div className="equipment-rate-gauge" aria-hidden="true">
          {Array.from({ length: 8 }, (_, index) => <i key={index} data-filled={(index + 1) * 50 <= historicalRate || undefined} />)}
        </div>
        <p>Each block represents 50 Gb/s of line rate, not a wavelength slot. A higher setting carries more data;
          an operator might choose a lower rate for a longer route. The historical source does not give a reach for each setting.</p>
      </figure>}
      <div className="choice-strip" role="group" aria-label="Signal path stages">
        {SIGNAL_STAGES.map((item) => (
          <button key={item.id} type="button" data-stage={item.id} aria-pressed={picked === item.id}
            onClick={() => setPicked(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <ModelCell model={{ kind: 'equipment', selected: picked, milestone: stage }} notes={<>
        <strong>Output · Equipment and signal flow</strong>
        <span>Left to right: electrical handoff (mint), coherent conversion, then the optical line (amber).
          Dashed raised connections are software control; data stays below. ★ marks the milestone’s part; ◆ marks the part you’re inspecting.</span>
      </>} />
      <div className="equipment-detail" aria-live="polite">
        {selected ? <>
          <strong>{selected.product}</strong>
          <p>{selected.role}</p>
          <p className="cw-signal-links">
            {pickSources([...selected.sources]).map((source) => (
              <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
            ))}
            <ExhibitLink hash={selected.hash}>Try this yourself</ExhibitLink>
          </p>
        </> : <p>No change to the signal path in this milestone. Choose a stage to inspect the schematic.</p>}
      </div>
    </section>
  );
}

const REVENUE = data.company.revenue;
// Optical dominates at 100% strength; the four smaller lines step down in ink density.
const TINTS = [
  'rgba(20, 17, 13, 0.92)',
  'rgba(20, 17, 13, 0.6)',
  'rgba(20, 17, 13, 0.45)',
  'rgba(20, 17, 13, 0.3)',
  'rgba(20, 17, 13, 0.17)',
];
// The revenue total and the optical share already head the bar; these four are the rest of the size.
const SIZE_STATS = [2, 3, 4, 5].map((index) => data.stats[index]!);

export function CienaWall() {
  const [active, setActive] = useState(0);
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
            Ciena, based in Maryland, makes equipment that turns data into light. Pick a stage to see what the equipment does, or choose a year to see how it changed.
          </p>
        </div>
      </header>

      <div className="cw-body">
        <div className="cw-timeline">
          <p className="cw-timeline-label" id="cw-timeline-label">Milestones <span>{era.era.range} · {era.era.name}</span></p>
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
        <div className="cw-cutaway-column">
          <SignalCutaway key={milestone.year} stage={milestone.stage} year={milestone.year} />
          <ExhibitLink className="exhibit-beat-link" hash="#atlas-mbc-chain-east">
            Follow a real fiber network <span aria-hidden="true">→</span>
          </ExhibitLink>
        </div>
        <div className="cw-history">
          <article id="cw-stage" className="cw-stage" role="tabpanel" aria-labelledby={`cw-year-${active}`}>
            <div className={`cw-stage-inner${fresh ? ' is-fresh' : ''}`}>
              <h3 className="cw-stage-title"><span>{milestone.year}</span> {milestone.title}</h3>
              <p className="cw-stage-text">{milestone.text}</p>
              <div className="cw-stage-change">
                <p className="cw-change-label">What changed in the network</p>
                <p className="cw-change-text">{milestone.change}</p>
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
