import { useEffect, type ReactNode } from 'react';
import handoffRaw from '../data/learn-handoff.json';
import incidentRaw from '../data/learn-incident.json';
import joinsRaw from '../data/learn-joins.json';
import opsimRaw from '../data/learn-opsim.json';
import pipelineRaw from '../data/learn-pipeline.json';
import tripRaw from '../data/learn-trip.json';
import type {
  LearnHandoffModule,
  LearnIncidentModule,
  LearnJoinsModule,
  LearnOpsimModule,
  LearnPipelineModule,
  LearnTripModule,
} from '../types';
import { HandoffModule } from './learn/HandoffModule';
import { IncidentModule } from './learn/IncidentModule';
import { JoinsModule } from './learn/JoinsModule';
import { OpsimModule } from './learn/OpsimModule';
import { PipelineModule } from './learn/PipelineModule';
import { TripModule } from './learn/TripModule';
import './optical-story.css';
import './learn.css';

const trip = tripRaw as LearnTripModule;
const joins = joinsRaw as LearnJoinsModule;
const pipeline = pipelineRaw as LearnPipelineModule;
const incident = incidentRaw as LearnIncidentModule;
const handoff = handoffRaw as LearnHandoffModule;
const opsim = opsimRaw as LearnOpsimModule;

export function LearnPage({ onOpenOptical }: { onOpenOptical?: () => void }) {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  /** Built modules, in the spec's page order. Unbuilt ones are left out on purpose. */
  const modules: { id: string; title: string; node: ReactNode }[] = [
    { id: 'learn-trip', title: trip.title, node: <TripModule data={trip} onOpenOptical={onOpenOptical} /> },
    { id: 'learn-opsim', title: opsim.title, node: <OpsimModule data={opsim} /> },
    { id: 'learn-joins', title: joins.title, node: <JoinsModule data={joins} /> },
    { id: 'learn-pipeline', title: pipeline.title, node: <PipelineModule data={pipeline} /> },
    { id: 'learn-incident', title: incident.title, node: <IncidentModule data={incident} /> },
    { id: 'learn-handoff', title: handoff.title, node: <HandoffModule data={handoff} /> },
  ];

  return (
    <div className="optical-story learn">
      <header className="learn-head">
        <h1>Learn by poking at it</h1>
        <p>Short lessons you can click through. Each one starts in plain words and goes deeper if you open it.</p>
      </header>

      <nav className="story-nav" aria-label="Learn modules">
        {modules.map((module) => (
          <a key={module.id} href={`#${module.id}`}>{module.title}</a>
        ))}
      </nav>

      {modules.map((module) => <div key={module.id} style={{ display: 'contents' }}>{module.node}</div>)}
    </div>
  );
}
