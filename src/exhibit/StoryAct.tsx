import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { initialState } from '../lib/rwa';
import { Spectrum, SpectrumKey } from '../pages/learn/Spectrum';
import cienaRaw from '../data/learn-ciena.json';
import compareRaw from '../data/learn-compare.json';
import handoffRaw from '../data/learn-handoff.json';
import incidentRaw from '../data/learn-incident.json';
import joinsRaw from '../data/learn-joins.json';
import lightRaw from '../data/learn-light.json';
import pipelineRaw from '../data/learn-pipeline.json';
import tripRaw from '../data/learn-trip.json';
import { CienaWall } from './CienaWall';
import './story-act.css';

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

const ciena = cienaRaw as unknown as ChapterModule & { layers: { label: string }[] };
const compare = compareRaw as unknown as ChapterModule & { steps: { plain: string }[] };
const trip = tripRaw as unknown as ChapterModule & {
  nesting: { name: string }[];
  photo: { caption: string; alt: string };
};
const joins = joinsRaw as unknown as ChapterModule & {
  equipment: unknown[];
  wavelengths: unknown[];
};
const light = lightRaw as unknown as ChapterModule & {
  rates: { gbps: number; reachKm: number; slots: number }[];
  network: Parameters<typeof initialState>[0];
};
const incident = incidentRaw as unknown as ChapterModule;
const pipeline = pipelineRaw as unknown as ChapterModule & {
  requiredOsnrDb: number;
  files: { name: string; lines: string[][] }[];
};
const handoff = handoffRaw as unknown as ChapterModule & {
  checks: string[];
  people: { meera: { name: string; city: string }; noor: { name: string; city: string } };
};

const pad = (value: number) => String(value).padStart(2, '0');
const rateWords = (gbps: number) =>
  gbps >= 1000 ? `${(gbps / 1000).toFixed(1)} Tb/s` : `${gbps} Gb/s`;

// The module's sentence keeps its own wording; the tag above it says whether anything was invented.
const madeUpWords = (raw: string) =>
  raw.replace(/^Made-up data:\s*(none in this chapter\.\s*)?/, '');

const pickSources = (module: ChapterModule, ids: string[]) =>
  ids
    .map((id) => module.sources.find((source) => source.id === id))
    .filter((source): source is SourceRef => Boolean(source));

function LayersFigure({ layers }: { layers: { label: string }[] }) {
  return (
    <div className="story-fig story-fig--layers">
      <div className="story-fig-lead">
        <p className="story-fig-num">{layers.length}</p>
        <p className="story-fig-cap">layers</p>
      </div>
      <ol className="story-stack">
        {layers.map((layer, index) => (
          <li key={layer.label}>
            <span>{pad(index + 1)}</span>
            {layer.label}
          </li>
        ))}
      </ol>
    </div>
  );
}

// The published per-wavelength speeds; the caption is the module's own sentence about them.
function BeamFigure({ caption }: { caption: string }) {
  return (
    <div className="story-fig story-fig--beams">
      <div className="story-beams">
        <div className="story-beam">
          <p className="story-beam-who">Ciena · ZTE</p>
          <p className="story-beam-num">
            1.6<i>Tb/s</i>
          </p>
          <span className="story-beam-bar" style={{ width: '100%' }} />
        </div>
        <div className="story-beam">
          <p className="story-beam-who">Nokia · Infinera · Huawei · Cisco</p>
          <p className="story-beam-num">
            1.2<i>Tb/s</i>
          </p>
          <span className="story-beam-bar" style={{ width: '75%' }} />
        </div>
      </div>
      <p className="story-fig-meta">{caption}</p>
    </div>
  );
}

function RackFigure({
  photo,
  nesting,
}: {
  photo: { caption: string; alt: string };
  nesting: { name: string }[];
}) {
  return (
    <figure className="story-fig story-fig--photo">
      <img
        className="story-rack-img"
        src={`${import.meta.env.BASE_URL}learn/waveserver-rack.jpg`}
        width={900}
        height={1200}
        alt={photo.alt}
        loading="lazy"
      />
      <div className="story-envelopes">
        <div className="story-fig-lead">
          <p className="story-fig-num">{nesting.length}</p>
          <p className="story-fig-cap">envelopes</p>
        </div>
        <ol className="story-stack">
          {nesting.map((item) => (
            <li key={item.name}>{item.name}</li>
          ))}
        </ol>
      </div>
      <figcaption className="story-photo-cap">
        {photo.caption}
        <span className="story-photo-credit">
          {'"Waveserver rack" by '}
          <a href="https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg">C0pMer</a>,{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, via Wikimedia
          Commons, resized.
        </span>
      </figcaption>
    </figure>
  );
}

// 66.4 and 42.4 are the story's own two answers for the same network.
function TotalsFigure({ boxes, wavelengths }: { boxes: number; wavelengths: number }) {
  return (
    <div className="story-fig story-fig--totals">
      <div className="story-total story-total--wrong">
        <p className="story-total-num">
          <span className="story-total-strike">66.4</span>
          <i>Tb/s</i>
        </p>
        <p className="story-fig-cap">the dashboard</p>
      </div>
      <div className="story-total">
        <p className="story-total-num">
          42.4<i>Tb/s</i>
        </p>
        <p className="story-fig-cap">the real answer</p>
      </div>
      <p className="story-fig-meta">
        {boxes} boxes · {wavelengths} lit wavelengths
      </p>
    </div>
  );
}

function StoryLightFigure() {
  const [{ network, lightpaths }] = useState(() => initialState(light.network));
  const [gbps, setGbps] = useState(800);
  const rate = light.rates.find((item) => item.gbps === gbps) ?? light.rates[0]!;
  const path = ['L1'];
  const place = { start: 4, width: rate.slots };

  return (
    <div className="story-fig story-fig--spectrum story-fig--spectrum-live">
      <p className="story-madeup-tag">Made-up Chesapeake Wave data</p>
      <label className="story-spectrum-rate">
        <span>Rate on Ashburn → Columbia</span>
        <select value={gbps} onChange={(event) => setGbps(Number(event.target.value))}>
          {light.rates.map((item) => (
            <option key={item.gbps} value={item.gbps}>
              {rateWords(item.gbps)} · {item.reachKm.toLocaleString('en-US')} km reach
            </option>
          ))}
        </select>
      </label>
      <Spectrum network={network} path={path} lightpaths={lightpaths} place={place} />
      <SpectrumKey />
      <a className="story-read story-read--inline" href="#learn-light" target="_blank" rel="noreferrer">
        Open this lesson<span aria-hidden="true"> →</span>
      </a>
    </div>
  );
}

// The story's own tally: a dozen alarms from one cut span.
function AlarmFigure() {
  return (
    <div className="story-fig story-fig--alarms">
      <div className="story-alarm-row">
        <div className="story-fig-lead">
          <p className="story-fig-num">12</p>
          <p className="story-fig-cap">alarms</p>
        </div>
        <span className="story-alarm-arrow" aria-hidden="true">
          →
        </span>
        <div className="story-fig-lead">
          <p className="story-fig-num">1</p>
          <p className="story-fig-cap">cause</p>
        </div>
      </div>
      <p className="story-fig-meta">Ashburn-Columbia</p>
    </div>
  );
}

function OsnrFigure({
  required,
  file,
}: {
  required: number;
  file: { name: string; lines: string[][] };
}) {
  return (
    <div className="story-fig story-fig--osnr">
      <div className="story-fig-lead">
        <p className="story-fig-num">{required}</p>
        <p className="story-fig-cap">
          <span className="unit-case">dB</span> required
        </p>
      </div>
      <div className="story-readings">
        <p className="story-readings-head">{file.name} · id · shelf · rx dBm · OSNR dB</p>
        <ol>
          {file.lines.slice(0, 5).map((row, index) => (
            <li key={`${row[0]}-${index}`}>
              <span>{row[0]}</span>
              <span>{row[1]}</span>
              <span>{row[3]} dBm</span>
              <span className={row[4] ? undefined : 'is-empty'}>{row[4] || '—'}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function ChecksFigure({
  checks,
  people,
}: {
  checks: string[];
  people: { meera: { name: string; city: string }; noor: { name: string; city: string } };
}) {
  return (
    <div className="story-fig story-fig--checks">
      <div className="story-fig-lead">
        <p className="story-fig-num">{checks.length}</p>
        <p className="story-fig-cap">checks</p>
        <ol className="story-checks">
          {checks.map((check) => (
            <li key={check}>{check}</li>
          ))}
        </ol>
      </div>
      <ul className="story-people">
        <li>
          <b>{people.meera.name}</b>
          <span>{people.meera.city}</span>
        </li>
        <li>
          <b>{people.noor.name}</b>
          <span>{people.noor.city}</span>
        </li>
      </ul>
    </div>
  );
}

interface ChapterView {
  slug: string;
  title: string;
  plain: string;
  excerpt: string;
  madeUpTag: string;
  madeUp: string;
  sources: SourceRef[];
  figure: ReactNode;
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
    figure: <LayersFigure layers={ciena.layers} />,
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
    figure: <BeamFigure caption={compare.steps[0]?.plain ?? ''} />,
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
    figure: <RackFigure photo={trip.photo} nesting={trip.nesting} />,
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
    figure: (
      <TotalsFigure boxes={joins.equipment.length} wavelengths={joins.wavelengths.length} />
    ),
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
    figure: <StoryLightFigure />,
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
    figure: <AlarmFigure />,
  },
  {
    slug: pipeline.slug,
    title: pipeline.title,
    plain: pipeline.plainWords,
    excerpt:
      'Every line port on a Ciena shelf reports how much light it receives and how clean the signal is. A pipeline collects those readings, checks them, and turns them into one number per channel: how much margin is left. A bad row can make a healthy channel look dead, or a dying one look fine.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(pipeline.madeUp),
    sources: pickSources(pipeline, ['liquid-spectrum', 'pg-constraints']),
    figure: <OsnrFigure required={pipeline.requiredOsnrDb} file={pipeline.files[0]!} />,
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
    figure: <ChecksFigure checks={handoff.checks} people={handoff.people} />,
  },
];

const tabId = (slug: string) => `story-tab-${slug}`;

export function StoryAct({ onOpenAtlas }: { onOpenAtlas?: (target: string) => void }) {
  const [active, setActive] = useState(0);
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
          <p className="story-chapter">05 / Story</p>
          <div className="story-mast">
            <h2 id="story-title">The story behind the numbers.</h2>
            <p className="story-deck">
              Eight chapters from the Learn view: the chip that makes light, the rack it lives in, the
              cut that tests it, and the people who keep it running.
            </p>
          </div>
        </header>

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

              {chapter.figure}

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
                <a
                  className="story-read"
                  href={`#learn-${chapter.slug}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open this lesson<span aria-hidden="true"> →</span>
                </a>
              </div>
            </div>
          </article>
        </div>

        <CienaWall onOpenAtlas={onOpenAtlas} />

        <p className="story-close">
          The full chapters and sources open in the Learn reference, in a new tab.{' '}
          <a href="#learn" target="_blank" rel="noreferrer">
            Open the Learn reference ↗
          </a>
        </p>
      </div>
    </section>
  );
}
