import { useState } from 'react';
import type { ShowcaseNewsItem, ShowcaseSource } from '../types';

interface Props {
  items: ShowcaseNewsItem[];
  sources: ShowcaseSource[];
  onSelectTimeline: (year: string) => void;
  onFocusRevenue: () => void;
  onOpenAtlas: (target: string) => void;
}

// UTC keeps an ISO date on the day it names.
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

export function CienaRecentNews({ items, sources, onSelectTimeline, onFocusRevenue, onOpenAtlas }: Props) {
  const [active, setActive] = useState(0);
  const item = items[active]!;
  const itemSources = item.sourceIds
    .map((id) => sources.find((source) => source.id === id))
    .filter((source): source is ShowcaseSource => Boolean(source));

  const action = item.revenueTarget
    ? { label: 'Open the revenue mix', run: onFocusRevenue }
    : item.atlasLinkId
      ? { label: 'View trial in Atlas', run: () => onOpenAtlas(item.atlasLinkId!) }
      : { label: `Open the ${item.timelineYear} milestone`, run: () => onSelectTimeline(item.timelineYear) };

  return (
    <div className="crn">
      <p className="crn-kicker">Recent news</p>

      <ul className="crn-list" aria-label="Recent news">
        {items.map((entry, index) => (
          <li key={entry.id}>
            <button
              type="button"
              className="crn-row"
              aria-pressed={index === active}
              onClick={() => setActive(index)}
            >
              <span className="crn-mark" aria-hidden="true" />
              <span className="crn-date">{fmtDate(entry.date)}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="crn-detail">
        <p className="crn-date crn-detail-date">{fmtDate(item.date)}</p>
        <h4 className="crn-title">{item.title}</h4>
        <p className="crn-summary">{item.summary}</p>
        <button type="button" className="crn-action" onClick={action.run}>
          {action.label}
        </button>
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
    </div>
  );
}
