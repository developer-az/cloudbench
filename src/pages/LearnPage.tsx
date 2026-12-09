import { Fragment, useEffect, useState, type ReactNode } from 'react';
import cienaDataRaw from '../data/ciena.json';
import cienaRaw from '../data/learn-ciena.json';
import compareRaw from '../data/learn-compare.json';
import opticalRaw from '../data/optical.json';
import vendorsRaw from '../data/vendors.json';
import handoffRaw from '../data/learn-handoff.json';
import incidentRaw from '../data/learn-incident.json';
import joinsRaw from '../data/learn-joins.json';
import lightRaw from '../data/learn-light.json';
import pipelineRaw from '../data/learn-pipeline.json';
import tripRaw from '../data/learn-trip.json';
import { CHAPTERS } from '../lib/chapters';
import type {
  CienaSnapshot,
  LearnCienaModule,
  LearnCompareModule,
  OpticalVendor,
  VendorSnapshot,
  LearnHandoffModule,
  LearnIncidentModule,
  LearnJoinsModule,
  LearnLightModule,
  LearnPipelineModule,
  LearnTripModule,
} from '../types';
import { CienaModule } from './learn/CienaModule';
import { CompareModule } from './learn/CompareModule';
import { HandoffModule } from './learn/HandoffModule';
import { IncidentModule } from './learn/IncidentModule';
import { JoinsModule } from './learn/JoinsModule';
import { LightModule } from './learn/LightModule';
import { PipelineModule } from './learn/PipelineModule';
import { Topology } from './learn/Topology';
import { TripModule } from './learn/TripModule';
import './optical-story.css';
import './learn.css';
import './learn-chapter-map.css';

const ciena = cienaDataRaw as CienaSnapshot;
const hub = cienaRaw as LearnCienaModule;
const compare = compareRaw as LearnCompareModule;
const opticalVendors = opticalRaw as OpticalVendor[];
const profiles = (vendorsRaw as VendorSnapshot).vendors;
const trip = tripRaw as LearnTripModule;
const joins = joinsRaw as LearnJoinsModule;
const light = lightRaw as LearnLightModule;
const incident = incidentRaw as LearnIncidentModule;
const pipeline = pipelineRaw as LearnPipelineModule;
const handoff = handoffRaw as LearnHandoffModule;

const TITLES: Record<string, string> = Object.fromEntries(
  [hub, compare, trip, joins, light, incident, pipeline, handoff].map((module) => [`learn-${module.slug}`, module.title]),
);

type ChapterId = (typeof CHAPTERS)[number]['id'];

const SITE_IDS = light.network.nodes.map((node) => node.id);
const SPAN_IDS = light.network.spans.map((span) => span.id);

// Only these three lessons point at the mesh in their data or code; the rest stay neutral.
const EMPHASIS: Partial<Record<ChapterId, { sites?: string[]; spans?: string[]; text: string }>> = (() => {
  const sites = [...new Set(joins.equipment.map((box) => box.site))].filter((site) => SITE_IDS.includes(site));
  return {
    'learn-joins': { sites, text: `Ringed sites with equipment in this lesson: ${sites.join(', ')}.` },
    'learn-light': { spans: SPAN_IDS, text: `Highlighted spans: all of ${SPAN_IDS.join(', ')}.` },
    'learn-incident': { spans: ['L1'], text: 'Highlighted span: L1, the one the cut exercise targets.' },
  };
})();

const chapterLabel = (id: ChapterId) => {
  const index = CHAPTERS.findIndex((chapter) => chapter.id === id);
  return index === 0 ? TITLES[id]! : `${index} · ${TITLES[id]}`;
};

const chapterFromHash = (): ChapterId =>
  CHAPTERS.find((chapter) => `#${chapter.id}` === window.location.hash)?.id ?? CHAPTERS[0].id;

function ChapterDock() {
  const [activeChapter, setActiveChapter] = useState(chapterFromHash);
  const [hoveredChapter, setHoveredChapter] = useState<ChapterId | null>(null);

  useEffect(() => {
    const sync = () => setActiveChapter(chapterFromHash());
    window.addEventListener('hashchange', sync);
    window.addEventListener('popstate', sync);
    return () => {
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  const shown = hoveredChapter ?? activeChapter;
  const emphasis = EMPHASIS[shown];
  const siteName = (id: string) => light.network.nodes.find((node) => node.id === id)!.name;

  return (
    <aside className="learn-map-dock" aria-label="Chapter map">
      <div className="learn-map-nav" role="group" aria-label="Learn chapters">
        {CHAPTERS.map(({ id }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === activeChapter}
            onClick={() => setActiveChapter(id)}
            onMouseEnter={() => setHoveredChapter(id)}
            onMouseLeave={() => setHoveredChapter(null)}
            onFocus={() => setHoveredChapter(id)}
            onBlur={() => setHoveredChapter(null)}
          >
            {chapterLabel(id)}
          </button>
        ))}
      </div>
      <figure className="learn-map-preview">
        <div aria-hidden="true">
          <Topology network={light.network} focus={emphasis?.spans} focusNodes={emphasis?.sites} />
        </div>
        <figcaption>
          {TITLES[shown]}
          {!emphasis && ' · example network'}
        </figcaption>
      </figure>
      <a className="learn-map-jump" href={`#${activeChapter}`}>Go to this chapter</a>
      <p className="learn-map-status" role="status">Selected: {chapterLabel(activeChapter)}</p>
      <dl className="learn-map-key">
        <dt>Emphasis</dt>
        <dd>{emphasis?.text ?? 'None. This is an example network, not tied to this lesson.'}</dd>
        <dt>Sites</dt>
        <dd>{light.network.nodes.map((node) => `${node.id} ${node.name}`).join(', ')}</dd>
        <dt>Spans</dt>
        <dd>{light.network.spans.map((span) => `${span.id} ${siteName(span.a)} to ${siteName(span.z)} ${span.km} km`).join('; ')}</dd>
      </dl>
    </aside>
  );
}

export function LearnPage({ onOpenOptical }: { onOpenOptical?: () => void }) {
  const nodes: Record<(typeof CHAPTERS)[number]['slug'], ReactNode> = {
    ciena: <CienaModule data={hub} ciena={ciena} titles={TITLES} />,
    compare: <CompareModule data={compare} vendors={opticalVendors} profiles={profiles} ciena={ciena} />,
    trip: <TripModule data={trip} onOpenOptical={onOpenOptical} />,
    joins: <JoinsModule data={joins} network={light.network} />,
    light: <LightModule data={light} vendors={opticalVendors} />,
    incident: <IncidentModule data={incident} network={light.network} rates={light.rates} />,
    pipeline: <PipelineModule data={pipeline} />,
    handoff: <HandoffModule data={handoff} />,
  };

  return (
    <div className="optical-story learn has-chapter-map">
      <header className="learn-hero">
        <div className="learn-hero-copy">
          <p className="learn-kicker">Learn · a working story</p>
          <h1>Run a Ciena network, one problem at a time</h1>
          <p>
            Follow one made-up operator as it lights a 1.6 Tb/s service, takes inventory, survives a fiber cut,
            watches the light and hands work across time zones. Each chapter uses a real Ciena product idea,
            real photos, and sources you can open.
          </p>
          <a className="story-action" href="#learn-ciena">Start with Ciena's layers ↓</a>
        </div>
        <div className="learn-hero-photos">
          <img src={`${import.meta.env.BASE_URL}learn/waveserver-rack.jpg`} width="900" height="1200" alt="Three Ciena Waveserver units in a data-center rack with yellow fiber cords" fetchPriority="high" />
          <img src={`${import.meta.env.BASE_URL}learn/ciena-6500-rack.jpg`} width="900" height="1200" alt="A Ciena 6500 shelf in a rack below fiber patch panels" fetchPriority="high" />
        </div>
      </header>
      <p className="learn-hero-credit">
        Photos: <a href="https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg">Waveserver rack</a> and{' '}
        <a href="https://commons.wikimedia.org/wiki/File:Ciena_6500.jpg">6500 rack</a> by C0pMer,{' '}
        <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, resized.
      </p>

      <ChapterDock />

      {CHAPTERS.map((chapter) => <Fragment key={chapter.id}>{nodes[chapter.slug]}</Fragment>)}
    </div>
  );
}
