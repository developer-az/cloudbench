import { useMemo, useState, type KeyboardEvent } from 'react';
import type { FieldNewsFilter, FieldNewsItem } from '../lib/field-news';
import { filterFieldNews, resolveFieldNewsAction } from '../lib/field-news';
import type { ShowcaseSource } from '../types';
import { ExhibitReachChart } from './ReachChart';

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

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

const TRIAL_REACH: Record<string, { gbps: number; km: number }> = {
  'trial-bifrost': { gbps: 800, km: 16608 },
  'trial-internet2-2104': { gbps: 800, km: 2104 },
};

export function CienaRecentNews({ items, sources, onSelectTimeline, onFocusRevenue, onOpenAtlas }: Props) {
  const [filter, setFilter] = useState<FieldNewsFilter>('all');
  const [activeId, setActiveId] = useState(items[items.length - 1]?.id ?? '');
  const visible = useMemo(() => filterFieldNews(items, filter), [filter, items]);
  const activeIndex = Math.max(
    0,
    visible.findIndex((entry) => entry.id === activeId),
  );
  const item = visible[activeIndex] ?? visible[0];
  if (!item) return null;

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const itemSources = item.sourceIds
    .map((id) => sourceById.get(id))
    .filter((source): source is ShowcaseSource => Boolean(source));

  const action = resolveFieldNewsAction(item);
  const actionButton =
    action.type === 'revenue'
      ? { label: 'Open the revenue mix', run: onFocusRevenue }
      : action.type === 'atlas'
        ? { label: 'View trial in Atlas', run: () => onOpenAtlas(action.linkId) }
        : { label: `Open the ${action.year} milestone`, run: () => onSelectTimeline(action.year) };

  const trialReach = action.type === 'atlas' ? TRIAL_REACH[action.linkId] : undefined;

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
    <div className="crn">
      <p className="crn-kicker">Recent news</p>
      <div className="crn-filters" role="group" aria-label="News filters">
        {FILTERS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className="crn-filter"
            aria-pressed={filter === chip.id}
            onClick={() => {
              setFilter(chip.id);
              const next = filterFieldNews(items, chip.id);
              if (next.length && !next.some((entry) => entry.id === activeId)) {
                setActiveId(next[next.length - 1]!.id);
              }
            }}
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
            >
              <span className="crn-mark" aria-hidden="true" />
              <span className="crn-date">{fmtDate(entry.date)}</span>
              <span className="crn-company">{entry.company}</span>
              <span className="crn-kind">{entry.kind}</span>
              <span className="crn-row-title">{entry.title}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="crn-detail">
        <div className="crn-detail-main">
          <p className="crn-date crn-detail-date">
            {fmtDate(item.date)} · {item.company} · {item.kind}
          </p>
          <h4 className="crn-title">{item.title}</h4>
          <p className="crn-summary">{item.summary}</p>
          <div className="crn-actions">
            <button type="button" className="crn-action" onClick={actionButton.run}>
              {actionButton.label}
            </button>
            {(item.kind === 'Live trial' || trialReach) && (
              <a className="crn-action crn-action--link" href="#learn-light" target="_blank" rel="noreferrer">
                See how a wavelength is assigned
              </a>
            )}
          </div>
          <ul className="crn-sources" aria-label="Sources for this item">
            {itemSources.map((source) => (
              <li key={source.id}>
                <a href={source.url} target="_blank" rel="noreferrer">
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        {trialReach && (
          <div className="crn-detail-chart">
            <ExhibitReachChart trialGbps={trialReach.gbps} trialKm={trialReach.km} />
            <a className="crn-action crn-action--link" href="#learn-light" target="_blank" rel="noreferrer">
              See how a wavelength is assigned
            </a>
          </div>
        )}
      </div>
    </div>
  );
}