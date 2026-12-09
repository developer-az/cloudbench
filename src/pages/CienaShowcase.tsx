import { Fragment, useState, type CSSProperties } from 'react';
import showcaseRaw from '../data/ciena-showcase.json';
import compareRaw from '../data/learn-compare.json';
import opticalRaw from '../data/optical.json';
import vendorsRaw from '../data/vendors.json';
import { formatRate } from '../lib/joins';
import type { CienaShowcaseModule, VendorSnapshot } from '../types';
import { VENDOR_COLORS } from './learn/CompareCharts';
import { SourceLinks } from './learn/shared';
import './optical-story.css';
import './ciena-showcase.css';
import './ciena-interaction.css';

const data = showcaseRaw as CienaShowcaseModule;
const compare = compareRaw as unknown as {
  software: Record<string, { name: string; sourceId: string }[]>;
  sources: { id: string; url: string }[];
};
const vendors = (vendorsRaw as VendorSnapshot).vendors;
const costModelIds = new Set((opticalRaw as { id: string }[]).map((vendor) => vendor.id));
const SEGMENT_COLORS = ['#0b3558', '#1f6aa8', '#5b9bd5', '#7fb7a8', '#c9a36a'];
const FEATURED = 'People first.';
// The fastest wavelength the site carries (WaveLogic 6, 1.6 Tb/s); the rate bars scale against it.
const TOP_RATE_GBPS = 1600;

const NAV = [
  ['showcase-stats', '01 In numbers'],
  ['showcase-onsite', '02 On site'],
  ['showcase-timeline', '03 How it was built'],
  ['showcase-principles', '04 What he believes'],
  ['showcase-company', '05 How the company works'],
  ['showcase-software', '06 Where software meets light'],
  ['showcase-field', '07 Against the field'],
  ['showcase-sources', '08 Sources'],
] as const;

// Era rail over the timeline: four spans that group the twelve years, in palette order.
const ERAS = [
  { from: 1992, to: 2000, range: '1992–2000', name: 'FOUNDING', color: '#0b3558' },
  { from: 2001, to: 2010, range: '2001–2010', name: 'SURVIVAL AND SCALE', color: '#1f6aa8' },
  { from: 2015, to: 2017, range: '2015–2017', name: 'SOFTWARE', color: '#5b9bd5' },
  { from: 2023, to: 2026, range: '2023–2026', name: 'AI', color: '#c9a36a' },
] as const;

const eraIndexFor = (year: string) => {
  const found = ERAS.findIndex((era) => Number(year) >= era.from && Number(year) <= era.to);
  return found === -1 ? ERAS.length - 1 : found;
};

const eraOf = (year: string) => ERAS[eraIndexFor(year)]!;

// The revenue legend, both bars and the source grouping share one three-way token.
type RevenueGroup = 'optical' | 'routing' | 'software';

const revenueGroupOf = (index: number): RevenueGroup =>
  index === 0 ? 'optical' : index === 1 ? 'routing' : 'software';

const RIBBON = '1992 founded · 1997 IPO · 2015 Blue Planet · 2023 1.6 Tb/s · 2025 Nubis';

const billions = (millions: number) => `$${(millions / 1000).toFixed(2)}B`;

// Labels are written uppercase in markup because the page stylesheet bans text-transform.
const shortNote = (note: string) => {
  const cut = note.indexOf('. ');
  return cut === -1 ? note : note.slice(0, cut + 1);
};

const Plate = ({ n, label }: { n: string; label: string }) => (
  <p className="sc-plate">
    <span>{n}</span> {label}
  </p>
);

export function CienaShowcase({ onOpenLearn }: { onOpenLearn: (section?: string) => void }) {
  const [openYear, setOpenYear] = useState<number | null>(0);
  const [eraIndex, setEraIndex] = useState(0);
  const [eraPreview, setEraPreview] = useState<number | null>(null);
  const [revenueInspect, setRevenueInspect] = useState<RevenueGroup | null>(null);
  const [stageId, setStageId] = useState(data.hinge[0]!.id);
  const stage = data.hinge.find((item) => item.id === stageId) ?? data.hinge[0]!;
  const { sources, hero } = data;
  const compareUrl = (id: string) => compare.sources.find((source) => source.id === id)?.url;
  const feature = data.principles.find((item) => item.title === FEATURED) ?? data.principles[0]!;
  const rest = data.principles.filter((item) => item !== feature);
  const segments = data.company.revenue.segments;
  const opticalSegment = segments[0]!;
  const softwareSegments = segments.slice(2);
  const softwarePercent = softwareSegments.reduce((total, seg) => total + seg.percent, 0);
  const routingSegment = segments[1]!;
  const [fieldStatement, ...fieldRest] = (data.field.intro.match(/[^.?!]+[.?!]/g) ?? []).map((s) => s.trim());
  const fieldQuestion = fieldRest.join(' ');
  // Every era reads its own members from the timeline, so the counts and first years cannot drift.
  const eraGroups = ERAS.map((era) => {
    const entries = data.timeline
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => Number(item.year) >= era.from && Number(item.year) <= era.to);
    return { era, entries, count: entries.length, first: entries[0]! };
  });
  const shownEra = eraGroups[eraPreview ?? eraIndex] ?? eraGroups[0]!;
  const previewing = eraPreview !== null && eraPreview !== eraIndex;
  const selectEra = (index: number) => {
    setEraIndex(index);
    setEraPreview(null);
    setOpenYear(eraGroups[index]!.first.index);
  };
  const inspectOn = (group: RevenueGroup) => () => setRevenueInspect(group);
  const inspectOff = (group: RevenueGroup) => () =>
    setRevenueInspect((current) => (current === group ? null : current));

  return (
    <div className="optical-story showcase">
      <header className="showcase-hero" id="showcase-hero" tabIndex={-1} aria-labelledby="showcase-hero-title">
        <div>
          <p className="showcase-kicker">{data.kicker}</p>
          <h1 id="showcase-hero-title">{data.title}</h1>
          <p className="sc-statement">{data.promise}</p>
          <p className="showcase-plain"><strong>In plain words:</strong> {data.plainWords}</p>
          <div className="showcase-actions">
            <button type="button" className="showcase-cta" onClick={() => onOpenLearn('learn-ciena')}>
              See it run a network ↓
            </button>
          </div>
          <p className="sc-hero-src">
            Sources:{' '}
            {hero.sourceIds.map((id, index) => {
              const source = sources.find((item) => item.id === id);
              return source ? (
                <Fragment key={id}>
                  {index > 0 && '; '}
                  <a href={source.url}>{source.label}</a>
                </Fragment>
              ) : null;
            })}
            .
          </p>
        </div>
        <figure className="show-stage">
          <span className="show-spot" aria-hidden="true" />
          <div className="show-stage-inner">
            <div className="show-object">
              <img
                src={`${import.meta.env.BASE_URL}learn/${hero.photo.src}`}
                width={hero.photo.width}
                height={hero.photo.height}
                alt={hero.photo.alt}
              />
            </div>
            <span className="show-plinth" aria-hidden="true" />
          </div>
          <figcaption>
            <span className="sc-fig-num">FIG. 1 — A 6500 SHELF</span>
            {hero.photo.caption}
            <SourceLinks ids={[hero.photo.sourceId]} sources={sources} />
          </figcaption>
        </figure>
        <div className="sc-era-rail">
          <div className="sc-era-picker" role="group" aria-label="Timeline eras">
            {eraGroups.map((group, index) => (
              <button
                type="button"
                key={group.era.range}
                className="sc-era-btn"
                style={{ '--era-color': group.era.color } as CSSProperties}
                aria-pressed={index === eraIndex}
                data-era-preview={eraPreview === index && index !== eraIndex ? 'true' : undefined}
                onMouseEnter={() => setEraPreview(index)}
                onMouseLeave={() => setEraPreview((current) => (current === index ? null : current))}
                onFocus={() => setEraPreview(index)}
                onBlur={() => setEraPreview((current) => (current === index ? null : current))}
                onClick={() => selectEra(index)}
              >
                <span className="sc-era-years">{group.era.range}</span>
                <span className="sc-era-name">{group.era.name}</span>
                <span className="sc-era-count">{group.count} moments</span>
              </button>
            ))}
          </div>
          <div className="sc-era-preview" aria-live="polite" aria-atomic="true">
            <p className="sc-era-preview-label">
              {previewing ? `Preview · ${shownEra.era.range}` : `Selected milestone · ${shownEra.era.range}`}
            </p>
            <p className="sc-era-preview-year">{shownEra.first.item.year}</p>
            <h2 className="sc-era-preview-title">{shownEra.first.item.title}</h2>
            <p className="sc-era-preview-change">{shownEra.first.item.change}</p>
            <button
              type="button"
              className="sc-era-preview-link"
              onClick={() => {
                selectEra(eraPreview ?? eraIndex);
                // The panel is still hidden until React commits, so focus (and its scroll) waits a frame.
                requestAnimationFrame(() => document.getElementById(`sc-tl-head-${shownEra.first.item.year}`)?.focus());
              }}
            >
              See this era in the timeline ↓
            </button>
          </div>
        </div>
      </header>

      <p className="sc-ribbon">{RIBBON}</p>

      <section tabIndex={-1} id="showcase-stats" aria-label="Ciena in numbers">
        <Plate n="01" label="IN NUMBERS" />
        <dl className="sc-tiles">
          {data.stats.map((stat, index) => (
            <div key={stat.label}>
              <span className="sc-tile-dot" style={{ background: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }} />
              <dt>{stat.label.toUpperCase()}</dt>
              <dd>{stat.value}</dd>
              <p>{stat.note}</p>
              <SourceLinks ids={stat.sourceIds} sources={sources} />
            </div>
          ))}
        </dl>
      </section>

      <section tabIndex={-1} id="showcase-onsite" aria-labelledby="showcase-onsite-title">
        <Plate n="02" label="ON SITE" />
        <h2 id="showcase-onsite-title">On site</h2>
        <p className="sc-statement">The gear is real and it lives in racks and on poles.</p>
        <div className="sc-onsite">
          <figure className="sc-onsite-plate">
            <img
              src={`${import.meta.env.BASE_URL}learn/waveserver-rack.jpg`}
              width="960"
              height="1280"
              alt="Three Ciena Waveserver units in a data-center rack with yellow fiber cords"
            />
            <figcaption>
              Three Waveserver units in a rack, fiber plugged in.
              <span className="sc-credit">
                <a href="https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg">Waveserver rack</a> by C0pMer,{' '}
                <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>.
              </span>
            </figcaption>
          </figure>
          <figure className="sc-onsite-plate">
            <img
              src={`${import.meta.env.BASE_URL}story/installation.jpg`}
              width="960"
              height="637"
              loading="lazy"
              alt="Workers feed a coil of fiber cable into a manhole on a Manhattan street at night"
            />
            <figcaption>
              A crew pulling fiber under a Manhattan street.
              <span className="sc-credit">
                <a href="https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg">Photo by Stealth Communications</a>,{' '}
                <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
              </span>
            </figcaption>
          </figure>
          <figure className="sc-onsite-plate">
            <img
              src={`${import.meta.env.BASE_URL}learn/aerial-fibre-pole.jpg`}
              width="1280"
              height="1579"
              loading="lazy"
              alt="Aerial fiber cable strung along utility poles"
            />
            <figcaption>
              Aerial fiber strung pole to pole, where digging is not worth it.
              <span className="sc-credit">
                <a href="https://commons.wikimedia.org/wiki/File:Aerial_ADSS_FTTH_Poland.jpg">Wikimedia Commons: Aerial ADSS FTTH Poland</a>, CC0.
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      <nav className="sc-index" aria-label="On this page">
        {NAV.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
      </nav>

      <section tabIndex={-1} id="showcase-timeline" aria-labelledby="showcase-timeline-title">
        <Plate n="03" label="HOW CIENA WAS BUILT" />
        <h2 id="showcase-timeline-title">How Ciena was built</h2>
        <p className="sc-statement">Twelve moments from a cable-TV bet in 1992 to the AI data center.</p>
        <ol className="sc-tl">
          {data.timeline.map((item, index) => {
            const open = index === openYear;
            const era = eraOf(item.year);
            const headId = `sc-tl-head-${item.year}`;
            const panelId = `sc-tl-panel-${item.year}`;
            return (
              <li key={item.year}>
                <button
                  type="button"
                  id={headId}
                  className="sc-tl-head"
                  aria-expanded={open}
                  aria-controls={panelId}
                  onClick={() => {
                    setOpenYear(open ? null : index);
                    setEraIndex(eraIndexFor(item.year));
                    setEraPreview(null);
                  }}
                >
                  <b className="sc-tl-year">{item.year}</b>
                  <span className="sc-tl-dot" style={{ background: era.color }} />
                  <span className="sc-tl-title">{item.title}</span>
                  <span className="sc-tl-change">{item.change}</span>
                </button>
                <div
                  className="sc-tl-panel"
                  id={panelId}
                  role="region"
                  aria-labelledby={headId}
                  hidden={!open}
                >
                  <p>{item.text}</p>
                  <SourceLinks ids={item.sourceIds} sources={sources} />
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section tabIndex={-1} id="showcase-principles" aria-labelledby="showcase-principles-title">
        <Plate n="04" label="WHAT GARY SMITH BELIEVES" />
        <h2 id="showcase-principles-title">What Gary Smith believes</h2>
        <p className="sc-statement">A synthesis of his interviews, not a company doctrine.</p>
        <figure className="sc-feature">
          <span className="sc-num" aria-hidden="true">01</span>
          <span className="sc-quote-mark" aria-hidden="true">“</span>
          <blockquote><p>“{feature.quote}”</p></blockquote>
          <p className="sc-practice">{feature.practice}</p>
          <figcaption>
            <cite>{feature.attribution}</cite>
            <SourceLinks ids={feature.sourceIds} sources={sources} />
          </figcaption>
        </figure>
        <ol className="sc-principles">
          {rest.map((item, index) => (
            <li key={item.title}>
              <article className="sc-principle">
                <span className="sc-num">{String(index + 2).padStart(2, '0')}</span>
                <h3>{item.title}</h3>
                <p>{item.practice}</p>
                <details className="sc-quote">
                  <summary>Read the quote</summary>
                  <blockquote>“{item.quote}”</blockquote>
                  <cite>{item.attribution}</cite>
                </details>
                <SourceLinks ids={item.sourceIds} sources={sources} />
              </article>
            </li>
          ))}
        </ol>
      </section>

      <section tabIndex={-1} id="showcase-company" aria-labelledby="showcase-company-title">
        <Plate n="05" label="HOW THE COMPANY WORKS" />
        <h2 id="showcase-company-title">How the company works</h2>
        <p className="sc-statement">{data.company.revenue.total} in revenue. {data.company.revenue.year}.</p>
        <figure className="sc-figure sc-revenue-inspect" data-inspect={revenueInspect ?? undefined}>
          <div className="showcase-revenue-bar" aria-hidden="true">
            {segments.map((segment, index) => {
              const light = index >= 2;
              const group = revenueGroupOf(index);
              return (
                <span
                  key={segment.label}
                  className={`showcase-revenue-seg${revenueInspect === group ? ' is-inspect' : ''}`}
                  data-revenue={group}
                  onMouseEnter={inspectOn(group)}
                  onMouseLeave={inspectOff(group)}
                  style={{
                    width: `${segment.percent}%`,
                    background: SEGMENT_COLORS[index % SEGMENT_COLORS.length],
                    color: light ? '#0b3558' : '#fff',
                  }}
                >
                  {segment.percent >= 6 && <span>{segment.percent.toFixed(1)}%</span>}
                </span>
              );
            })}
          </div>
          <div className="sc-group">
            <div className="sc-group-bar" aria-hidden="true">
              <span
                data-revenue="optical"
                className={revenueInspect === 'optical' ? 'is-inspect' : undefined}
                onMouseEnter={inspectOn('optical')}
                onMouseLeave={inspectOff('optical')}
                style={{ width: `${opticalSegment.percent}%`, background: SEGMENT_COLORS[0] }}
              />
              <span
                data-revenue="software"
                className={revenueInspect === 'software' ? 'is-inspect' : undefined}
                onMouseEnter={inspectOn('software')}
                onMouseLeave={inspectOff('software')}
                style={{ width: `${softwarePercent}%`, background: SEGMENT_COLORS[3] }}
              />
              <span
                data-revenue="routing"
                className={revenueInspect === 'routing' ? 'is-inspect' : undefined}
                onMouseEnter={inspectOn('routing')}
                onMouseLeave={inspectOff('routing')}
                style={{ width: `${routingSegment.percent}%`, background: 'color-mix(in srgb, var(--muted) 35%, transparent)' }}
              />
            </div>
          </div>
          <ul className="showcase-revenue-legend">
            {segments.map((segment, index) => {
              const group = revenueGroupOf(index);
              return (
                <li
                  key={segment.label}
                  data-revenue={group}
                  tabIndex={0}
                  className={revenueInspect === group ? 'is-inspect' : undefined}
                  onMouseEnter={inspectOn(group)}
                  onMouseLeave={inspectOff(group)}
                  onFocus={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) inspectOn(group)();
                  }}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) inspectOff(group)();
                  }}
                >
                  <span className="showcase-swatch" style={{ background: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }} />
                  <span>{segment.label}</span>
                  <span className="sc-legend-value">{billions(segment.value)}</span>
                  <span className="showcase-pct">{segment.percent.toFixed(1)}%</span>
                  <span className="sc-legend-src">
                    {segment.sourceIds.map((id, srcIndex) => {
                      const source = sources.find((item) => item.id === id);
                    return source ? (
                      <Fragment key={id}>
                        {srcIndex > 0 && ' · '}
                        <a className="showcase-legend-source" href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
                      </Fragment>
                    ) : null;
                  })}
                </span>
                </li>
              );
            })}
          </ul>
          <figcaption className="sc-caption">
            <span className="sc-fig-num">FIG. 2 — FY2025 REVENUE BY REPORTING LINE</span>
            <span className="sc-group-title">Site grouping</span>
            <span className="sc-group-line">{opticalSegment.label} {opticalSegment.percent.toFixed(1)}%</span>
            <span className="sc-group-line">software and services {softwarePercent.toFixed(1)}% ({softwareSegments.map((seg) => seg.label).join(' + ')})</span>
            <span className="sc-group-line">{routingSegment.label} {routingSegment.percent.toFixed(1)}%</span>
          </figcaption>
        </figure>
        <dl className="sc-facts">
          {data.company.facts.map((fact) => (
            <div className="showcase-fact" key={fact.label}>
              <dt>{fact.label.toUpperCase()}</dt>
              <dd>{fact.value}</dd>
              <p>{shortNote(fact.note)}</p>
              {shortNote(fact.note) !== fact.note && (
                <details className="sc-more">
                  <summary>Full note</summary>
                  <p>{fact.note}</p>
                </details>
              )}
              <SourceLinks ids={fact.sourceIds} sources={sources} />
            </div>
          ))}
        </dl>
        <h3 className="sc-minor">What it bought, and why</h3>
        <ol className="sc-acq">
          {data.company.acquisitions.map((item, index) => (
            <li key={item.name} style={{ borderTopColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }}>
              <b className="sc-acq-year">{item.year}</b>
              <strong className="sc-acq-name">{item.name}</strong>
              <p>{item.why}</p>
              <SourceLinks ids={item.sourceIds} sources={sources} />
            </li>
          ))}
        </ol>
      </section>

      <section tabIndex={-1} id="showcase-software" aria-labelledby="showcase-software-title">
        <Plate n="06" label="WHERE THE SOFTWARE MEETS THE LIGHT" />
        <h2 id="showcase-software-title">Where the software meets the light</h2>
        <p className="sc-statement">Hardware makes capacity. Software makes it a service.</p>
        <p className="sc-body">The loop runs from plan to build to measure to assure, then back to plan.</p>
        <figure className="sc-figure">
          <div className="sc-hinge" role="group" aria-label="Stages of the loop">
            {data.hinge.map((item, index) => (
              <button
                type="button"
                key={item.id}
                className="sc-hinge-node"
                aria-pressed={item.id === stage.id}
                onClick={() => setStageId(item.id)}
              >
                <span className="sc-hinge-step">Step {index + 1}</span>
                <strong>{item.label}</strong>
                <span className="sc-chip">{item.product}</span>
              </button>
            ))}
          </div>
          <figcaption className="sc-fig-num">FIG. 3 — WHERE SOFTWARE MEETS LIGHT</figcaption>
        </figure>
        <div className="showcase-hinge-detail" aria-live="polite" aria-atomic="true">
          <h3>{stage.label}</h3>
          <p><strong>{stage.product}</strong></p>
          <p>{stage.role}</p>
          <SourceLinks ids={stage.sourceIds} sources={sources} />
          <button type="button" className="showcase-cta" onClick={() => onOpenLearn(stage.learnId)}>
            Open this chapter in Learn →
          </button>
        </div>
      </section>

      <section tabIndex={-1} id="showcase-field" aria-labelledby="showcase-field-title">
        <Plate n="07" label="CIENA AGAINST THE FIELD" />
        <h2 id="showcase-field-title">Ciena against the field</h2>
        <p className="sc-statement">{fieldStatement}</p>
        {fieldQuestion && <p className="sc-body">{fieldQuestion}</p>}
        <aside className="sc-note">
          <p>{data.field.note.text}</p>
          <SourceLinks ids={data.field.note.sourceIds} sources={sources} />
        </aside>
        <figure className="sc-figure">
          <div className="showcase-table-wrap" role="region" aria-label="Vendor comparison" tabIndex={0}>
            <table className="showcase-table">
              <caption className="showcase-hidden">Six optical vendors: position, top rate, platform, software and cost-model coverage</caption>
              <thead>
                <tr>
                  <th scope="col">Vendor</th>
                  <th scope="col">Position</th>
                  <th scope="col">Top rate</th>
                  <th scope="col">Platform</th>
                  <th scope="col">Software</th>
                  <th scope="col">In the cost model</th>
                </tr>
              </thead>
              <tbody>
                {vendors.map((vendor) => {
                  const inModel = costModelIds.has(vendor.id);
                  const share = Math.min(100, (vendor.maxGbps / TOP_RATE_GBPS) * 100);
                  return (
                    <tr key={vendor.id}>
                      <th scope="row">
                        <a className="sc-vendor" href={vendor.source} target="_blank" rel="noreferrer">
                          <img
                            className="sc-logo"
                            src={`${import.meta.env.BASE_URL}logos/${vendor.id}.svg`}
                            alt={vendor.name}
                            loading="lazy"
                          />
                        </a>
                      </th>
                      <td><span className="sc-position">{data.field.position[vendor.id]}</span></td>
                      <td className="sc-rate">
                        <b>{formatRate(vendor.maxGbps)}</b>
                        <span className="sc-rate-track" aria-hidden="true">
                          <i
                            style={{
                              width: `${share}%`,
                              background: vendor.id === 'ciena' ? 'var(--story-action)' : VENDOR_COLORS[vendor.id] ?? 'var(--muted)',
                            }}
                          />
                        </span>
                      </td>
                      <td>{vendor.platform}</td>
                      <td>
                        {(compare.software[vendor.id] ?? []).map((item) => (
                          <a className="sc-chip" key={item.name} href={compareUrl(item.sourceId)} target="_blank" rel="noreferrer">{item.name}</a>
                        ))}
                      </td>
                      <td>
                        <span className={`sc-cost-dot${inModel ? ' is-yes' : ' is-no'}`} aria-hidden="true" />
                        <span className="showcase-hidden">{inModel ? 'Yes' : 'No'}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <figcaption className="sc-fig-num">FIG. 4 — TOP CLAIMED RATE PER WAVELENGTH</figcaption>
        </figure>
        <aside className="sc-tm-note">
          <p>Wordmarks are their owners' trademarks, shown for identification.</p>
          <p className="story-credit">
            Source:{' '}
            {vendors.map((vendor, index) => {
              const source = sources.find((item) => item.id === `logo-${vendor.id}`);
              return source ? (
                <Fragment key={vendor.id}>
                  {index > 0 && '; '}
                  <a href={source.url}>{vendor.name}</a>
                </Fragment>
              ) : null;
            })}
            .
          </p>
        </aside>
        <div className="showcase-findings">
          {data.field.findings.map((finding) => (
            <article className="showcase-finding" key={finding.title}>
              <h3>{finding.title}</h3>
              <p>{finding.text}</p>
              <SourceLinks ids={finding.sourceIds} sources={sources} />
            </article>
          ))}
        </div>
        <div className="showcase-actions">
          <button type="button" className="showcase-cta" onClick={() => onOpenLearn('learn-compare')}>
            Open the interactive comparison →
          </button>
        </div>
      </section>

      <section tabIndex={-1} id="showcase-sources" aria-labelledby="showcase-sources-title">
        <Plate n="08" label="WHAT THIS PAGE IS AND IS NOT" />
        <h2 id="showcase-sources-title">What this page is and is not</h2>
        <div className="sc-cols">
          <div>
            <h3 className="sc-minor">What this is not</h3>
            <ul className="showcase-limits">
              {data.limits.map((limit) => <li key={limit}>{limit}</li>)}
            </ul>
          </div>
          <div>
            <details className="sc-sources">
              <summary>Sources · {sources.length} dated references</summary>
              <ul className="showcase-sources-list">
                {sources.map((source) => (
                  <li key={source.id}>
                    <a href={source.url}>{source.label}</a> ({source.published}, read on {source.readOn})
                    <small>{source.supports}</small>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </div>
        <p className="sc-close">Sources read 5 December 2026. Ciena is not affiliated with this project.</p>
      </section>
    </div>
  );
}
