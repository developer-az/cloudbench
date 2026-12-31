import { useState } from 'react';
import { OPTICAL_DEFAULT, OPTICAL_STAGES, runOptical } from '../lib/optical-restoration';
import { BACKUP_KM, SERVICE_KM } from '../lib/story-price';
import { ModelCell } from './ModelCell';
import { ExhibitLink } from './nav';

const frames = runOptical(OPTICAL_DEFAULT, 'restore');
const BEATS = [
  ['Ready', 'Send the signal', 'Two cities need a working connection. Send the signal to see what the fiber does.'],
  ['On air', 'Cut the fiber', `The signal crosses ${SERVICE_KM} km of working fiber to Columbia.`],
  ['Fiber cut', 'Take the detour', 'The working fiber is cut. No signal gets through. The model has another route via Richmond.'],
  ['Back online', 'Play again', `Back on the air. The signal now takes the ${BACKUP_KM} km detour via Richmond.`],
] as const;

export function Prologue({ resume }: { resume?: { label: string; hash: string; go: () => void } }) {
  const [beat, setBeat] = useState(0);
  const [, action, description] = BEATS[beat]!;
  const frame = frames[OPTICAL_STAGES[beat]!]!;
  return (
    <section id="exhibit-top" className="opening notebook-opening" aria-labelledby="pro-title">
      <div className="opening-inner">
        <header className="opening-intro">
          <p className="opening-eyebrow">An exhibit about the networks behind the cloud</p>
          <h1 id="pro-title">Can you keep the <em>light on?</em></h1>
          <p className="opening-lede">A service needs {OPTICAL_DEFAULT.rate} Gb/s between Virginia and Maryland.
            Follow the signal through the network, then take over when the fiber breaks.</p>
          <ExhibitLink className="opening-trace" hash="#trace-inspector">Trace your connection <span aria-hidden="true">↗</span></ExhibitLink>
        </header>
        <div className="notebook-cell">
          <div className="notebook-input opening-console">
            <p className="notebook-prompt">In [1]</p>
            <h2>Follow the fiber. Fix the break.</h2>
            <p className="notebook-service">Ashburn, Virginia → Columbia, Maryland · Modeled service, {OPTICAL_DEFAULT.rate} Gb/s</p>
            <ol aria-label="Signal preview steps">
              {BEATS.map(([label], index) => <li key={label} aria-current={index === beat ? 'step' : undefined}>{label}</li>)}
            </ol>
            <div className="opening-play">
              <button type="button" className="notebook-run" onClick={() => setBeat((beat + 1) % BEATS.length)}>{action} <span aria-hidden="true">→</span></button>
              <p role="status">{description}</p>
            </div>
          </div>
          <ModelCell eager model={{ kind: 'network', network: frame.network, active: frame.lightpaths[0] }} notes={
            <><strong>Out [1] · 3D route model</strong> <span>Working fiber: {SERVICE_KM} km. Possible detour: {BACKUP_KM} km via Richmond. Schematic, not to scale.</span></>
          } />
        </div>
        <nav className="opening-links" aria-label="Start exploring">
          <ExhibitLink className="exhibit-beat-link" hash="#showcase">Start with the signal <span aria-hidden="true">↓</span></ExhibitLink>
          <ExhibitLink hash="#optical-restoration">Go straight to the operator drill <span aria-hidden="true">↗</span></ExhibitLink>
          <ExhibitLink hash="#fiber-3d">Look inside the fiber <span aria-hidden="true">↗</span></ExhibitLink>
          {resume && <ExhibitLink hash={resume.hash} onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            resume.go();
          }}>Continue where you left off: {resume.label}</ExhibitLink>}
        </nav>
      </div>
    </section>
  );
}
