import { useEffect, type ReactNode } from 'react';
import joinsRaw from '../data/learn-joins.json';
import pipelineRaw from '../data/learn-pipeline.json';
import type { LearnJoinsModule, LearnPipelineModule } from '../types';
import { JoinsModule } from './learn/JoinsModule';
import { PipelineModule } from './learn/PipelineModule';
import './optical-story.css';
import './learn.css';

const joins = joinsRaw as LearnJoinsModule;
const pipeline = pipelineRaw as LearnPipelineModule;

/** Built modules, in page order. Unbuilt ones are left out on purpose. */
const MODULES: { id: string; title: string; node: ReactNode }[] = [
  { id: 'learn-joins', title: joins.title, node: <JoinsModule data={joins} /> },
  { id: 'learn-pipeline', title: pipeline.title, node: <PipelineModule data={pipeline} /> },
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
