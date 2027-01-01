import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import cienaRaw from '../data/learn-ciena.json';
import compareRaw from '../data/learn-compare.json';
import handoffRaw from '../data/learn-handoff.json';
import incidentRaw from '../data/learn-incident.json';
import joinsRaw from '../data/learn-joins.json';
import lightRaw from '../data/learn-light.json';
import pipelineRaw from '../data/learn-pipeline.json';
import tripRaw from '../data/learn-trip.json';
import { OPTICAL_DEBRIEF_HASH, OPTICAL_HASH } from '../lib/optical-restoration';
import { CienaWall } from './CienaWall';
import { hoverOpen } from './hoverIntent';
import { ExhibitLink } from './nav';
import { actChapterLabel } from './router';
import type { StorySlug } from './router';
import { CienaLab } from './story-labs/CienaLab';
import { CompareLab } from './story-labs/CompareLab';
import { HandoffLab } from './story-labs/HandoffLab';
import { IncidentLab } from './story-labs/IncidentLab';
import { JoinsLab } from './story-labs/JoinsLab';
import { LightLab } from './story-labs/LightLab';
import { OpticalRestoration } from './story-labs/OpticalRestoration';
import { PipelineLab } from './story-labs/PipelineLab';
import { TripLab } from './story-labs/TripLab';
import './story-act.css';
import './story-labs/story-labs.css';

interface SourceRef {
  id: string;
  label: string;
  url: string;
  published: string;
  readOn: string;
}

interface ChapterModule {
  slug: string;
  title: string;
  plainWords: string;
  story: string;
  madeUp: string;
  sources: SourceRef[];
}

const ciena = cienaRaw as unknown as ChapterModule;
const compare = compareRaw as unknown as ChapterModule;
const trip = tripRaw as unknown as ChapterModule;
const joins = joinsRaw as unknown as ChapterModule;
const light = lightRaw as unknown as ChapterModule;
const incident = incidentRaw as unknown as ChapterModule;
const handoff = handoffRaw as unknown as ChapterModule;
const pipelineModule = pipelineRaw as unknown as ChapterModule;

const pad = (value: number) => String(value).padStart(2, '0');

const madeUpWords = (raw: string) =>
  raw.replace(/^Made-up data:\s*(none in this chapter\.\s*)?/, '');

const pickSources = (module: ChapterModule, ids: string[]) =>
  ids
    .map((id) => module.sources.find((source) => source.id === id))
    .filter((source): source is SourceRef => Boolean(source));

const TITLES: Record<string, string> = {
  [cienaRaw.slug]: ciena.title,
  [compareRaw.slug]: compare.title,
  [tripRaw.slug]: trip.title,
  [joinsRaw.slug]: joins.title,
  [lightRaw.slug]: light.title,
  [incidentRaw.slug]: incident.title,
  [pipelineRaw.slug]: pipelineModule.title,
  [handoffRaw.slug]: handoff.title,
};

interface ChapterView {
  slug: string;
  title: string;
  plain: string;
  excerpt: string;
  madeUpTag: string;
  madeUp: string;
  sources: SourceRef[];
}

// Every excerpt below is a verbatim span of the chapter's own `story`.
const CHAPTER_VIEWS: ChapterView[] = [
  {
    slug: ciena.slug,
    title: ciena.title,
    plain: ciena.plainWords,
    excerpt:
      'Ciena does two jobs. It builds the equipment that turns data into light and sends it down fiber. And it sells the software that tells a network operator what that equipment is doing.',
    madeUpTag: 'No made-up data',
    madeUp: madeUpWords(ciena.madeUp),
    sources: pickSources(ciena, ['sec-fy2025', 'wavelogic-6-extreme']),
  },
  {
    slug: compare.slug,
    title: compare.title,
    plain: compare.plainWords,
    excerpt:
      'Ciena is not alone. Nokia, which now owns Infinera, plus Huawei, ZTE and Cisco sell similar boxes. To judge Ciena fairly, ask every company the same four questions.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(compare.madeUp),
    sources: pickSources(compare, ['ciena-wl6', 'nokia-ice7']),
  },
  {
    slug: trip.slug,
    title: trip.title,
    plain: trip.plainWords,
    excerpt:
      'You type an address and a photo appears. In between, your request is looked up, wrapped, cut into pieces and handed from machine to machine. On the long hops it finally becomes light.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(trip.madeUp),
    sources: pickSources(trip, ['photo-waveserver', 'rfc-9110']),
  },
  {
    slug: joins.slug,
    title: joins.title,
    plain: joins.plainWords,
    excerpt:
      'Chesapeake Wave runs four Ciena boxes and keeps a list of them in a database. A manager asks one question: how much can the network carry? The dashboard answers 66.4 Tb/s.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(joins.madeUp),
    sources: pickSources(joins, ['pg-join', 'waveserver']),
  },
  {
    slug: light.slug,
    title: light.title,
    plain: light.plainWords,
    excerpt:
      'Chesapeake Wave is a made-up operator. Its customer wants 1.6 Tb/s between the Ashburn and Columbia data centers by Friday. You are the network engineer.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(light.madeUp),
    sources: pickSources(light, ['itu-g694', 'wavelogic-family']),
  },
  {
    slug: incident.slug,
    title: incident.title,
    plain: incident.plainWords,
    excerpt:
      'It is 2 a.m. A backhoe digs through the span between Ashburn and Columbia. In a few seconds the screens show a dozen alarms.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(incident.madeUp),
    sources: pickSources(incident, ['bp-platform', 'bp-dtw25']),
  },
  {
    slug: pipelineModule.slug,
    title: pipelineModule.title,
    plain: pipelineModule.plainWords,
    excerpt:
      'Every line port on a Ciena shelf reports how much light it receives and how clean the signal is. A pipeline collects those readings, checks them, and turns them into one number per channel: how much margin is left. A bad row can make a healthy channel look dead, or a dying one look fine.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(pipelineModule.madeUp),
    sources: pickSources(pipelineModule, ['liquid-spectrum', 'pg-constraints']),
  },
  {
    slug: handoff.slug,
    title: handoff.title,
    plain: handoff.plainWords,
    excerpt:
      "Ciena's engineers work across time zones. Meera is in Gurugram, India. Noor is in Ottawa, Canada.",
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(handoff.madeUp),
    sources: pickSources(handoff, ['fowler-ci', 'ciena-worldwide']),
  },
];

const tabId = (slug: string) => `story-tab-${slug}`;

function labFor(slug: string): ReactNode {
  switch (slug) {
    case ciena.slug:
      return <CienaLab titles={TITLES} />;
    case compare.slug:
      return <CompareLab />;
    case trip.slug:
      return <TripLab />;
    case joins.slug:
      return <JoinsLab />;
    case light.slug:
      return <LightLab />;
    case incident.slug:
      return <IncidentLab />;
    case pipelineModule.slug:
      return <PipelineLab />;
    case handoff.slug:
      return <HandoffLab />;
    default:
      return null;
  }
}

export function StoryAct({
  request,
  opticalRequest,
  debriefRequested,
}: {
  /** A `#learn-*` deep link opens its chapter; the nonce re-opens it on a repeat request. */
  request?: { slug: StorySlug; nonce: number } | null;
  opticalRequest?: { hash: string; nonce: number } | null;
  debriefRequested: boolean;
}) {
  const [active, setActive] = useState(0);
  const requestNonce = request?.nonce;
  useEffect(() => {
    if (!request) return;
    const index = CHAPTER_VIEWS.findIndex((item) => item.slug === request.slug);
    if (index >= 0) setActive(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestNonce]);
  const [fresh, setFresh] = useState(false);
  const first = useRef(true);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // The new chapter starts a few pixels low and fades in; the first render stays still.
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

  const chapter = CHAPTER_VIEWS[active]!;

  const onNavKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = CHAPTER_VIEWS.length - 1;
    let next: number;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = active === last ? 0 : active + 1;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = active === 0 ? last : active - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section id="exhibit-story" className="story-act" aria-labelledby="story-title">
      <div className="story-inner">
        <header className="story-head">
          <p className="story-chapter">{actChapterLabel('exhibit-story')}</p>
          <div className="story-mast">
            <h2 id="story-title">Try running an optical link.</h2>
            <p className="story-deck">
              Start with the modeled Chesapeake service. See the spectrum it needs, cut the working span, and inspect what it takes to restore traffic.
            </p>
          </div>
          <ExhibitLink hash={OPTICAL_HASH} className="optical-feature-link">
            <span>Featured optical lab</span> Run the Chesapeake restoration drill <span aria-hidden="true">↘</span>
          </ExhibitLink>
          <nav className="exhibit-next" aria-label="Continue from Learn">
            <ExhibitLink hash="#learn-chapters">Browse all Learn labs</ExhibitLink>
            <ExhibitLink hash={OPTICAL_DEBRIEF_HASH}>See the backup tradeoff</ExhibitLink>
            <ExhibitLink hash="#atlas-mbc-chain-east">See Maryland fiber in Atlas</ExhibitLink>
            <ExhibitLink hash="#arena-optical">Compare rate and reach in Arena</ExhibitLink>
            <ExhibitLink hash="#cost">Estimate the link and cloud costs</ExhibitLink>
          </nav>
        </header>

        <OpticalRestoration request={opticalRequest} debriefRequested={debriefRequested} />

        <div className="story-layout">
          <div className="story-index">
            <p className="story-index-label" id="story-index-label">
              Chapters
            </p>
            <div
              className="story-index-list"
              role="tablist"
              aria-orientation="vertical"
              aria-labelledby="story-index-label"
              onKeyDown={onNavKey}
            >
              {CHAPTER_VIEWS.map((item, index) => (
                <button
                  key={item.slug}
                  type="button"
                  role="tab"
                  id={tabId(item.slug)}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  className={`story-index-row${index === active ? ' is-active' : ''}`}
                  aria-selected={index === active}
                  aria-controls="story-panel"
                  aria-label={`${pad(index + 1)}. ${item.title}`}
                  tabIndex={index === active ? 0 : -1}
                  onClick={() => setActive(index)}
                  {...hoverOpen(() => setActive(index))}
                >
                  <span className="story-index-n">{pad(index + 1)}</span>
                  <span className="story-index-title">{item.title}</span>
                </button>
              ))}
            </div>
          </div>

          <article
            id="story-panel"
            className="story-panel"
            role="tabpanel"
            aria-labelledby={tabId(chapter.slug)}
          >
            <div className={`story-body${fresh ? ' is-fresh' : ''}`}>
              <p className="story-kicker">
                {pad(active + 1)} / {pad(CHAPTER_VIEWS.length)}
              </p>
              <h3 className="story-title">{chapter.title}</h3>
              <p className="story-plain">{chapter.plain}</p>

              {labFor(chapter.slug)}

              <p className="story-excerpt">{chapter.excerpt}</p>
              <p className="story-madeup">
                <span className="story-madeup-tag">{chapter.madeUpTag}</span>
                {chapter.madeUp}
              </p>

              <div className="story-foot">
                <div className="story-sources">
                  {chapter.sources.map((source) => (
                    <a
                      key={source.id}
                      className="story-source"
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span className="story-source-label">{source.label}</span>
                      <span className="story-source-meta">
                        {source.published} · read {source.readOn}
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </article>
        </div>

        <CienaWall />
      </div>
    </section>
  );
}
