import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { FieldNewsFilter, FieldNewsItem } from '../lib/field-news';
import { filterFieldNews, newsReach, resolveFieldNewsAction } from '../lib/field-news';
import { formatRate } from '../lib/joins';
import type { ShowcaseSource } from '../types';
import { hoverOpen } from './hoverIntent';
import { ExhibitLink } from './nav';
import { useAnimatedNumber } from './useAnimatedNumber';

interface Props {
  items: FieldNewsItem[];
  sources: ShowcaseSource[];
  onSelectTimeline: (year: string) => void;
  onFocusRevenue: () => void;
  onOpenAtlas: (target: string) => void;
}

const FILTERS: Array<{ id: FieldNewsFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ciena', label: 'Ciena' },
  { id: 'field', label: 'Field' },
  { id: 'maryland', label: 'Maryland and D.C.' },
];

// A pass across the chips on the way somewhere else should not swap the list.
const CHIP_INTENT_MS = 140;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const latestId = (list: FieldNewsItem[]) => list[list.length - 1]?.id ?? '';

/** The item's own sourced figure, set as editorial type instead of a schematic chart. */
function NewsStat({ item }: { item: FieldNewsItem }) {
  const reach = newsReach(item);
  // Figures count between items so swapping the story feels like the number moving, not a jump cut.
  const animatedRate = useAnimatedNumber(reach?.gbps ?? item.lineRate?.gbps ?? 0, 450);
  const animatedPercent = useAnimatedNumber(item.revenueMix?.opticalPercent ?? 0, 450);
  if (reach) {
    return (
      <figure className="crn-stat">
        <p className="crn-stat-kicker">Reported reach</p>
        <p className="crn-stat-figure">{formatRate(Math.round(animatedRate))}</p>
        <p className="crn-stat-sub">over {reach.km.toLocaleString('en-US')} km, as reported</p>
      </figure>
    );
  }
  if (item.lineRate?.gbps != null) {
    return (
      <figure className="crn-stat">
        <p className="crn-stat-kicker">Top line rate per wavelength</p>
        <p className="crn-stat-figure">{formatRate(Math.round(animatedRate))}</p>
        <p className="crn-stat-sub">{item.lineRate.label}</p>
      </figure>
    );
  }
  if (item.revenueMix) {
    return (
      <figure className="crn-stat">
        <p className="crn-stat-kicker">Revenue mix</p>
        <p className="crn-stat-figure">{item.revenueMix.total}</p>
        <p className="crn-stat-sub">
          {Math.round(animatedPercent)}% optical · {item.revenueMix.label}
        </p>
      </figure>
    );
  }
  return (
    <figure className="crn-stat">
      <p className="crn-stat-kicker">{fmtDate(item.date)}</p>
      <p className="crn-stat-figure crn-stat-figure--name">{item.company}</p>
      <p className="crn-stat-sub">{item.kind}</p>
    </figure>
  );
}

export function CienaRecentNews({ items, sources, onSelectTimeline, onFocusRevenue, onOpenAtlas }: Props) {
  const [filter, setFilter] = useState<FieldNewsFilter>('all');
  const [activeId, setActiveId] = useState(latestId(items));
  // Hover sticks: the last row or chip hovered stays selected instead of reverting on leave.
  const chipTimer = useRef<number | null>(null);

  const visible = useMemo(() => filterFieldNews(items, filter), [filter, items]);

  const clearChipTimer = () => {
    if (chipTimer.current !== null) {
      window.clearTimeout(chipTimer.current);
      chipTimer.current = null;
    }
  };
  useEffect(() => clearChipTimer, []);

  const item = visible.find((entry) => entry.id === activeId) ?? visible[visible.length - 1];
  if (!item) return null;

  const pinFilter = (next: FieldNewsFilter) => {
    setFilter(next);
    const list = filterFieldNews(items, next);
    setActiveId((prev) => (list.some((entry) => entry.id === prev) ? prev : latestId(list)));
  };

  // Chips pin after a short intent pause: crossing them on the way elsewhere does not swap the list,
  // but a deliberate hover sticks like everything else.
  const hoverChip = (next: FieldNewsFilter) => {
    clearChipTimer();
    chipTimer.current = window.setTimeout(() => {
      chipTimer.current = null;
      pinFilter(next);
    }, CHIP_INTENT_MS);
  };

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const itemSources = item.sourceIds
    .map((id) => sourceById.get(id))
    .filter((source): source is ShowcaseSource => Boolean(source));

  const action = resolveFieldNewsAction(item);
  const actionButton =
    action.type === 'revenue'
      ? { label: 'Open the revenue mix', run: onFocusRevenue, link: false as const }
      : action.type === 'atlas'
        ? { label: 'View trial in Atlas', run: () => onOpenAtlas(action.linkId), link: false as const }
        : action.type === 'field'
          ? { label: 'Compare vendors in Field', hash: '#field', link: true as const }
          : {
              label: `Open the ${action.year} milestone`,
              run: () => onSelectTimeline(action.year),
              link: false as const,
            };

  const selectIndex = (index: number) => {
    const next = visible[index];
    if (next) setActiveId(next.id);
  };

  const onRowKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      selectIndex(index === 0 ? visible.length - 1 : index - 1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      selectIndex(index === visible.length - 1 ? 0 : index + 1);
    }
  };

  return (
    <div className="crn" id="exhibit-news">
      <p className="crn-kicker">Recent news</p>
      <div className="crn-filters" role="group" aria-label="News filters">
        {FILTERS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className="crn-filter"
            aria-pressed={filter === chip.id}
            onClick={() => {
              clearChipTimer();
              pinFilter(chip.id);
            }}
            {...hoverOpen(() => hoverChip(chip.id), clearChipTimer)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <ul className="crn-list" aria-label="Recent news">
        {visible.map((entry, index) => (
          <li key={entry.id}>
            <button
              type="button"
              className="crn-row"
              aria-pressed={entry.id === item.id}
              onClick={() => setActiveId(entry.id)}
              onKeyDown={(event) => onRowKey(event, index)}
              onFocus={() => setActiveId(entry.id)}
              {...hoverOpen(() => setActiveId(entry.id))}
            >
              <span className="crn-mark" aria-hidden="true" />
              <span className="crn-meta">
                <span className="crn-date">{fmtDate(entry.date)}</span>
                <span className="crn-company">{entry.company}</span>
                <span className="crn-kind">{entry.kind}</span>
              </span>
              <span className="crn-row-title">{entry.title}</span>
            </button>
          </li>
        ))}
      </ul>

      <div key={item.id} className="crn-detail">
        <div className="crn-detail-main">
          <p className="crn-date crn-detail-date">
            {fmtDate(item.date)} · {item.company} · {item.kind}
          </p>
          <h4 className="crn-title">{item.title}</h4>
          <p className="crn-summary">{item.summary}</p>
          {item.detail && <p className="crn-detail-note">{item.detail}</p>}
          <div className="crn-actions">
            {actionButton.link ? (
              <ExhibitLink className="crn-action crn-action--link" hash={actionButton.hash}>
                {actionButton.label}
              </ExhibitLink>
            ) : (
              <button type="button" className="crn-action" onClick={actionButton.run}>
                {actionButton.label}
              </button>
            )}
            {(item.kind === 'Live trial' || action.type === 'atlas') && (
              <ExhibitLink className="crn-action crn-action--link" hash="#learn-light">
                See how a wavelength is assigned
              </ExhibitLink>
            )}
          </div>
          <ul className="crn-sources" aria-label="Sources for this item">
            {itemSources.map((source) => (
              <li key={source.id}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.label}
                </a>
                <span className="crn-source-date"> · {source.published}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="crn-detail-chart">
          <NewsStat item={item} />
        </div>
      </div>
    </div>
  );
}
