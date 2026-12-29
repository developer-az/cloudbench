import type { ReactNode } from 'react';
import cienaRaw from '../data/learn-ciena.json';
import compareRaw from '../data/learn-compare.json';
import handoffRaw from '../data/learn-handoff.json';
import incidentRaw from '../data/learn-incident.json';
import joinsRaw from '../data/learn-joins.json';
import lightRaw from '../data/learn-light.json';
import pipelineRaw from '../data/learn-pipeline.json';
import tripRaw from '../data/learn-trip.json';
import { labPage } from './router';
import type { StorySlug } from './router';
import type { PageId } from './site';
import { CienaLab } from './story-labs/CienaLab';
import { CompareLab } from './story-labs/CompareLab';
import { HandoffLab } from './story-labs/HandoffLab';
import { IncidentLab } from './story-labs/IncidentLab';
import { JoinsLab } from './story-labs/JoinsLab';
import { LightLab } from './story-labs/LightLab';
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


const madeUpWords = (raw: string) =>
  raw.replace(/^Made-up data:\s*(none in this chapter\.\s*)?/, '');

const pickSources = (module: ChapterModule, ids: string[]) =>
  ids
    .map((id) => module.sources.find((source) => source.id === id))
    .filter((source): source is SourceRef => Boolean(source));

interface ChapterView {
  slug: StorySlug;
  excerpt: string;
  madeUpTag: string;
  madeUp: string;
  sources: SourceRef[];
}

// Every excerpt below is a verbatim span of the chapter's own `story`.
const CHAPTER_VIEWS: ChapterView[] = [
  {
    slug: 'ciena',
    excerpt:
      'Ciena does two jobs. It builds the equipment that turns data into light and sends it down fiber. And it sells the software that tells a network operator what that equipment is doing.',
    madeUpTag: 'No made-up data',
    madeUp: madeUpWords(ciena.madeUp),
    sources: pickSources(ciena, ['sec-fy2025', 'wavelogic-6-extreme']),
  },
  {
    slug: 'compare',
    excerpt:
      'Ciena is not alone. Nokia, which now owns Infinera, plus Huawei, ZTE and Cisco sell similar boxes. To judge Ciena fairly, ask every company the same four questions.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(compare.madeUp),
    sources: pickSources(compare, ['ciena-wl6', 'nokia-ice7']),
  },
  {
    slug: 'trip',
    excerpt:
      'You type an address and a photo appears. In between, your request is looked up, wrapped, cut into pieces and handed from machine to machine. On the long hops it finally becomes light.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(trip.madeUp),
    sources: pickSources(trip, ['photo-waveserver', 'rfc-9110']),
  },
  {
    slug: 'joins',
    excerpt:
      'Chesapeake Wave runs four Ciena boxes and keeps a list of them in a database. A manager asks one question: how much can the network carry? The dashboard answers 66.4 Tb/s.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(joins.madeUp),
    sources: pickSources(joins, ['pg-join', 'waveserver']),
  },
  {
    slug: 'light',
    excerpt:
      'Chesapeake Wave is a made-up operator. Its customer wants 1.6 Tb/s between data centers in the made-up towns of Millbrook and Northgate by Friday. You are the network engineer.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(light.madeUp),
    sources: pickSources(light, ['itu-g694', 'wavelogic-family']),
  },
  {
    slug: 'incident',
    excerpt:
      'It is 2 a.m. A backhoe digs through the span between Millbrook and Northgate. In a few seconds the screens show a dozen alarms.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(incident.madeUp),
    sources: pickSources(incident, ['bp-platform', 'bp-dtw25']),
  },
  {
    slug: 'pipeline',
    excerpt:
      'Every line port on a Ciena shelf reports how much light it receives and how clean the signal is. A pipeline collects those readings, checks them, and turns them into one number per channel: how much margin is left. A bad row can make a healthy channel look dead, or a dying one look fine.',
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(pipelineModule.madeUp),
    sources: pickSources(pipelineModule, ['liquid-spectrum', 'pg-constraints']),
  },
  {
    slug: 'handoff',
    excerpt:
      "Ciena's engineers work across time zones. Meera is in Gurugram, India. Noor is in Ottawa, Canada.",
    madeUpTag: 'Made-up example',
    madeUp: madeUpWords(handoff.madeUp),
    sources: pickSources(handoff, ['fowler-ci', 'ciena-worldwide']),
  },
];

function labFor(slug: StorySlug): ReactNode {
  switch (slug) {
    case 'ciena':
      return <CienaLab />;
    case 'compare':
      return <CompareLab />;
    case 'trip':
      return <TripLab />;
    case 'joins':
      return <JoinsLab />;
    case 'light':
      return <LightLab />;
    case 'incident':
      return <IncidentLab />;
    case 'pipeline':
      return <PipelineLab />;
    case 'handoff':
      return <HandoffLab />;
    default:
      return null;
  }
}

/** One lesson, on its own page. */
export function StoryAct({ page }: { page: PageId }) {
  const chapter = CHAPTER_VIEWS.find((item) => labPage(item.slug) === page);
  if (!chapter) return null;
  return (
    <section id={page} className="story-act" aria-labelledby="page-title">
      <div className="story-inner page-inner">
        <p className="story-excerpt">{chapter.excerpt}</p>
        {labFor(chapter.slug)}
        <details className="story-notes">
          <summary>About this example and its sources</summary>
          <p className="story-madeup">
            <span className="story-madeup-tag">{chapter.madeUpTag}</span>
            {chapter.madeUp}
          </p>
          <div className="story-sources">
            {chapter.sources.map((source) => (
              <a key={source.id} className="story-source" href={source.url} target="_blank" rel="noreferrer">
                <span className="story-source-label">{source.label}</span>
                <span className="story-source-meta">
                  {source.published} · read {source.readOn}
                </span>
              </a>
            ))}
          </div>
        </details>
      </div>
    </section>
  );
}
