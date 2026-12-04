import { useEffect, type ReactNode } from 'react';
import joinsRaw from '../data/learn-joins.json';
import handoffRaw from '../data/learn-handoff.json';
import incidentRaw from '../data/learn-incident.json';
import pipelineRaw from '../data/learn-pipeline.json';
import type { LearnHandoffModule, LearnIncidentModule, LearnJoinsModule, LearnPipelineModule } from '../types';
import { HandoffModule } from './learn/HandoffModule';
import { IncidentModule } from './learn/IncidentModule';
import { JoinsModule } from './learn/JoinsModule';
import { PipelineModule } from './learn/PipelineModule';
import './optical-story.css';
import './learn.css';

const joins = joinsRaw as LearnJoinsModule;
const pipeline = pipelineRaw as LearnPipelineModule;
const handoff = handoffRaw as LearnHandoffModule;
const incident = incidentRaw as LearnIncidentModule;

/** Built modules, in page order. Unbuilt ones are left out on purpose. */
const MODULES: { id: string; title: string; node: ReactNode }[] = [
  { id: 'learn-joins', title: joins.title, node: <JoinsModule data={joins} /> },
  { id: 'learn-pipeline', title: pipeline.title, node: <PipelineModule data={pipeline} /> },
  { id: 'learn-incident', title: incident.title, node: <IncidentModule data={incident} /> },
  { id: 'learn-handoff', title: handoff.title, node: <HandoffModule data={handoff} /> },
];

export function LearnPage() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);

  return (
    <div className="optical-story learn">
      <header className="learn-head">
        <h1>Learn by poking at it</h1>
        <p>Short lessons you can click through. Each one starts in plain words and goes deeper if you open it.</p>
      </header>

      <nav className="story-nav" aria-label="Learn modules">
        {MODULES.map((module) => (
          <a key={module.id} href={`#${module.id}`}>{module.title}</a>
        ))}
      </nav>

      {MODULES.map((module) => <div key={module.id} style={{ display: 'contents' }}>{module.node}</div>)}
    </div>
  );
}
