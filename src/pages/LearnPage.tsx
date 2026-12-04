import { useEffect } from 'react';
import joinsRaw from '../data/learn-joins.json';
import type { LearnJoinsModule } from '../types';
import { JoinsModule } from './learn/JoinsModule';
import './optical-story.css';
import './learn.css';

const joins = joinsRaw as LearnJoinsModule;

/** Modules that are built, in page order. Unbuilt ones are left out on purpose. */
const MODULES = [{ id: 'learn-joins', title: joins.title }];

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

      <JoinsModule data={joins} />
    </div>
  );
}
