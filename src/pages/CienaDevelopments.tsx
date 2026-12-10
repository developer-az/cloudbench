import { useMemo, useState } from 'react';
import fieldNewsRaw from '../data/field-news.json';
import type { FieldNewsItem, FieldNewsModule } from '../lib/field-news';

const fieldNews = fieldNewsRaw as FieldNewsModule;

const KIND_HEIGHT: Record<string, number> = {
  engineering: 44,
  trial: 30,
  financial: 56,
  regional: 24,
  field: 28,
  filing: 32,
};

function stripKind(kind: string, category: FieldNewsItem['category']): keyof typeof KIND_HEIGHT {
  if (category === 'maryland') return 'regional';
  if (category === 'field') return 'field';
  if (kind === 'Live trial') return 'trial';
  if (kind === 'Financial results') return 'financial';
  if (kind.includes('blog') || kind.includes('Engineering')) return 'engineering';
  if (kind === 'Filing') return 'filing';
  return 'engineering';
}

const NEWS = fieldNews.items.map((item) => ({
  id: item.id,
  date: item.date,
  kind: item.kind,
  category: item.category,
  url: item.sourceIds[0] ? fieldNews.sources.find((s) => s.id === item.sourceIds[0])?.url ?? item.id : item.id,
}));

const NEWS_START = Math.min(...NEWS.map((item) => Number(item.date.slice(0, 4))));
const NEWS_END = Math.max(...NEWS.map((item) => Number(item.date.slice(0, 4))));
const NEWS_SPAN = NEWS_END + 1 - NEWS_START;

function newsLeft(date: string): number {
  const year = Number(date.slice(0, 4));
  const dayOfYear =
    (Date.UTC(year, Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) - Date.UTC(year, 0, 1)) /
    86_400_000;
  return ((year - NEWS_START + dayOfYear / 365) / NEWS_SPAN) * 100;
}

type StripKind = keyof typeof KIND_HEIGHT;

const NEWS_COUNTS = NEWS.reduce(
  (counts, item) => {
    const key = stripKind(item.kind, item.category);
    counts[key] += 1;
    return counts;
  },
  { engineering: 0, trial: 0, financial: 0, regional: 0, field: 0, filing: 0 } as Record<StripKind, number>,
);

const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function CienaDevelopments() {
  const [activeId, setActiveId] = useState(fieldNews.items[fieldNews.items.length - 1]?.id ?? '');
  const active = useMemo(
    () => fieldNews.items.find((item) => item.id === activeId) ?? fieldNews.items[fieldNews.items.length - 1],
    [activeId],
  );

  const regional = fieldNews.items.filter((item) => item.category === 'maryland');
  const globalItems = fieldNews.items.filter((item) => item.category !== 'maryland');

  const sourceUrl = (item: FieldNewsItem) =>
    fieldNews.sources.find((source) => source.id === item.sourceIds[0])?.url ?? '#';

  return (
    <section className="story-developments" id="developments" aria-labelledby="developments-title">
      <h2 id="developments-title">What Ciena is working on</h2>
      <p>
        Selected updates checked <time dateTime={fieldNews.retrievedAt}>{fmtDay(fieldNews.retrievedAt)}</time>. Follow the{' '}
        <a href="https://www.ciena.com/insights/list?type=blogs">official Ciena blog</a> or{' '}
        <a href="https://www.ciena.com/about/newsroom/press-releases">newsroom</a> for new posts.
      </p>
      <div className="story-news">
        <p className="story-news-label">
          Selected updates, {NEWS_START}-{NEWS_END} — not a full count.
        </p>
        <div className="story-news-plot" role="list" aria-label="Timeline of selected updates">
          {NEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="listitem"
              className={`story-news-tick${item.id === active?.id ? ' is-active' : ''}`}
              data-kind={stripKind(item.kind, item.category)}
              style={{
                left: `${newsLeft(item.date).toFixed(2)}%`,
                height: `${KIND_HEIGHT[stripKind(item.kind, item.category)]}px`,
              }}
              aria-pressed={item.id === active?.id}
              aria-label={`${fmtDay(item.date)}, ${item.kind}`}
              onClick={() => setActiveId(item.id)}
            />
          ))}
        </div>
        {active && (
          <p className="story-news-active" role="status">
            <time dateTime={active.date}>{fmtDay(active.date)}</time> · {active.company} · {active.kind}:{' '}
            <strong>{active.title}</strong>
          </p>
        )}
        <p className="story-news-summary">
          {NEWS.length} selected updates between {NEWS_START} and {NEWS_END}: {NEWS_COUNTS.engineering} engineering
          blogs, {NEWS_COUNTS.trial} live trial, {NEWS_COUNTS.financial} financial results, {NEWS_COUNTS.regional}{' '}
          Maryland and D.C., and {NEWS_COUNTS.field + NEWS_COUNTS.filing} field markers.
        </p>
      </div>
      <section className="story-region" id="maryland-dc" aria-labelledby="region-title">
        <h3 id="region-title">Ciena in Maryland and the D.C. area</h3>
        <p>From the Columbia area to the Capital Beltway: an office move and two examples of what local fiber networks do.</p>
        <ul className="story-updates">
          {regional.map((item) => {
            const source = fieldNews.sources.find((s) => s.id === item.sourceIds[0]);
            return (
              <li className="story-river-item" key={item.id}>
                <p className="story-river-date">
                  <time dateTime={item.date}>{fmtDay(item.date)}</time>
                  <span>{item.kind}</span>
                </p>
                <div className="story-river-copy">
                  <h4>{item.title}</h4>
                  <p>{item.summary}</p>
                  <a href={sourceUrl(item)}>{source?.label ?? 'Source'} ↗</a>
                  {item.followUpUrl && (
                    <p>
                      <a href={item.followUpUrl}>Read the customer story ↗</a>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <h3 className="story-global-title">Engineering, field, and company updates</h3>
      <ul className="story-updates">
        {globalItems.map((item) => (
          <li className="story-river-item" key={item.id}>
            <p className="story-river-date">
              <time dateTime={item.date}>{fmtDay(item.date)}</time>
              <span>
                {item.company} · {item.kind}
              </span>
            </p>
            <div className="story-river-copy">
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              {item.detail && (
                <details className="story-disclosure">
                  <summary>Technical context</summary>
                  <p>{item.detail}</p>
                </details>
              )}
              <a href={sourceUrl(item)}>Read the original source ↗</a>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}