import { useEffect, useMemo, useRef, useState } from 'react';
import type { FocusEvent, KeyboardEvent } from 'react';
import type { FieldNewsFilter, FieldNewsItem } from '../lib/field-news';
import { filterFieldNews, resolveFieldNewsAction } from '../lib/field-news';
import type { ShowcaseSource } from '../types';
import { hoverOpen } from './hoverIntent';
import { ExhibitLink } from './nav';
import { NewsVisual } from './NewsVisual';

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

export function CienaRecentNews({ items, sources, onSelectTimeline, onFocusRevenue, onOpenAtlas }: Props) {
  const [filter, setFilter] = useState<FieldNewsFilter>('all');
  const [activeId, setActiveId] = useState(latestId(items));
  // Mouse hover and keyboard focus preview a row; mouse hover previews a filter. A click or key press pins.
  const [previewFilter, setPreviewFilter] = useState<FieldNewsFilter | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const chipTimer = useRef<number | null>(null);

  const shownFilter = previewFilter ?? filter;
  const visible = useMemo(() => filterFieldNews(items, shownFilter), [shownFilter, items]);

  const clearChipTimer = () => {
    if (chipTimer.current !== null) {
      window.clearTimeout(chipTimer.current);
      chipTimer.current = null;
    }
  };
  useEffect(() => clearChipTimer, []);

  const pinned = visible.find((entry) => entry.id === activeId);
  const item = visible.find((entry) => entry.id === previewId) ?? pinned ?? visible[visible.length - 1];
  if (!item) return null;

  const clearPreview = () => {
    clearChipTimer();
    setPreviewFilter(null);
    setPreviewId(null);
  };

  const pinFilter = (next: FieldNewsFilter) => {
    clearPreview();
    setFilter(next);
    const list = filterFieldNews(items, next);
    if (list.length && !list.some((entry) => entry.id === activeId)) setActiveId(latestId(list));
  };

  // Pinning a row inside a previewed filter pins that filter too, so the row stays in the list.
  const pinItem = (id: string) => {
    if (previewFilter) setFilter(previewFilter);
    clearPreview();
    setActiveId(id);
  };

  const previewChip = (next: FieldNewsFilter) => {
    clearChipTimer();
    chipTimer.current = window.setTimeout(() => {
      chipTimer.current = null;
      setPreviewId(null);
      setPreviewFilter(next === filter ? null : next);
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
    if (next) pinItem(next.id);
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

  const onRootBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPreviewId(null);
  };

  const previewing = item.id !== pinned?.id;

  return (
    <div
      className="crn"
      id="exhibit-news"
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') clearPreview();
      }}
      onBlur={onRootBlur}
    >
      <p className="crn-kicker">Recent news</p>
      <div className="crn-filters" role="group" aria-label="News filters">
        {FILTERS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className={`crn-filter${previewFilter === chip.id ? ' is-preview' : ''}`}
            aria-pressed={filter === chip.id}
            onClick={() => pinFilter(chip.id)}
            {...hoverOpen(() => previewChip(chip.id), clearChipTimer)}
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
              className={`crn-row${entry.id === item.id && previewing ? ' is-preview' : ''}`}
              aria-pressed={entry.id === pinned?.id}
              onClick={() => pinItem(entry.id)}
              onKeyDown={(event) => onRowKey(event, index)}
              onFocus={() => setPreviewId(entry.id)}
              {...hoverOpen(() => setPreviewId(entry.id))}
            >
              <span className="crn-mark" aria-hidden="true" />
              <span className="crn-date">{fmtDate(entry.date)}</span>
              <span className="crn-company">{entry.company}</span>
              <span className="crn-kind">{entry.kind}</span>
              <span className="crn-row-title">{entry.title}</span>
              <span className="crn-thumb">
                <NewsVisual item={entry} compact />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className={`crn-detail${previewing ? ' is-preview' : ''}`}>
        <div className="crn-detail-main">
          <p className="crn-date crn-detail-date">
            {fmtDate(item.date)} · {item.company} · {item.kind}
            {previewing && <span className="crn-preview-tag"> · Preview, click to pin</span>}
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
          <NewsVisual item={item} sources={sources} />
        </div>
      </div>
    </div>
  );
}
