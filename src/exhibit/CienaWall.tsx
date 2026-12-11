import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent } from 'react';
import showcaseRaw from '../data/ciena-showcase.json';
import fieldNewsRaw from '../data/field-news.json';
import type { FieldNewsModule } from '../lib/field-news';
import type { CienaShowcaseModule, ShowcaseSource } from '../types';
import { CienaRecentNews } from './CienaRecentNews';
import { hoverOpen } from './hoverIntent';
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
    .filter((source): source is ShowcaseSource => Boolean(source))
    .slice(0, 2);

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

export function CienaWall({ onOpenAtlas }: { onOpenAtlas?: (target: string) => void }) {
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
        <p className="cw-kicker">The company</p>
        <div className="cw-mast">
          <h3 className="cw-heading" id="cw-title">
            How Ciena got here.
          </h3>
          <p className="cw-deck">
            Twelve milestones, from a 1992 cable-television bet to the optical layer inside the AI
            data center.
          </p>
        </div>
      </header>

      <div className="cw-rail" onKeyDown={onRailKey}>
        {ERA_GROUPS.map((group, groupIndex) => (
          <div
            key={group.era.range}
            className={`cw-era${groupIndex === eraIndex ? ' is-active' : ''}`}
            style={{ '--cw-accent': group.era.accent } as CSSProperties}
          >
            <button
              type="button"
              className="cw-era-btn"
              aria-current={groupIndex === eraIndex ? 'true' : undefined}
              aria-label={`Show the ${group.era.name.toLowerCase()} era, ${group.era.range}`}
              tabIndex={groupIndex === eraIndex ? 0 : -1}
              onClick={() => setActive(group.items[0]!.index)}
              onFocus={() => setActive(group.items[0]!.index)}
              // Hover sticks: the last era hovered stays selected instead of reverting on leave.
              {...hoverOpen(() => setActive(group.items[0]!.index))}
            >
              <span className="cw-era-range">{group.era.range}</span>
              <span className="cw-era-name">{group.era.name}</span>
            </button>
            <div className="cw-years" role="tablist" aria-label={`${group.era.range} milestones`}>
              {group.items.map((item) => (
                <button
                  key={item.entry.year}
                  type="button"
                  role="tab"
                  id={`cw-year-${item.index}`}
                  className={`cw-year${item.index === active ? ' is-active' : ''}`}
                  aria-selected={item.index === active}
                  aria-controls="cw-stage"
                  tabIndex={item.index === active ? 0 : -1}
                  ref={(node) => {
                    yearRefs.current[item.index] = node;
                  }}
                  onClick={() => setActive(item.index)}
                  onFocus={() => setActive(item.index)}
                  {...hoverOpen(() => setActive(item.index))}
                >
                  {item.entry.year}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="cw-body">
        <article
          id="cw-stage"
          className="cw-stage"
          role="tabpanel"
          aria-labelledby={`cw-year-${active}`}
        >
          <div className={`cw-stage-inner${fresh ? ' is-fresh' : ''}`}>
            <p className="cw-stage-era">
              {era.era.range} · {era.era.name}
            </p>
            <p className="cw-stage-year">{milestone.year}</p>
            <h4 className="cw-stage-title">{milestone.title}</h4>
            <p className="cw-stage-text">{milestone.text}</p>

            <div className="cw-stage-change">
              <p className="cw-change-label">What changed</p>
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

        <CienaRecentNews
          items={fieldNews.items}
          sources={newsSources}
          onSelectTimeline={selectTimelineYear}
          onFocusRevenue={focusRevenue}
          onOpenAtlas={(target) => onOpenAtlas?.(target)}
        />

        <aside className="cw-size" aria-labelledby="cw-size-title">
          <p className="cw-size-kicker" id="cw-size-title" tabIndex={-1}>
            The size of it
          </p>
          <p className="cw-size-total">{REVENUE.total}</p>
          <p className="cw-size-note">{REVENUE.year}</p>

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
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}
