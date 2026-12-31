import { useState } from 'react';
import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { BACKUP_KM, SERVICE_KM } from '../lib/story-price';
import { ExhibitLink } from './nav';

const WORKING = 'M52 76 H948';
const DETOUR = 'M52 76 C229 76 229 192 451 192 H549 C771 192 771 76 948 76';
const BEATS = [
  ['Ready', 'Send the signal', 'Two cities need a working connection. Send the signal to see what the fiber does.'],
  ['On air', 'Cut the fiber', `The signal crosses ${SERVICE_KM} km of working fiber to Columbia.`],
  ['Fiber cut', 'Take the detour', 'The working fiber is cut. No signal gets through. The model has another route via Richmond.'],
  ['Back online', 'Play again', `Back on the air. The signal now takes the ${BACKUP_KM} km detour via Richmond.`],
] as const;

export function Prologue({ resume }: { resume?: { label: string; hash: string; go: () => void } }) {
  const [beat, setBeat] = useState(0);
  const [, action, description] = BEATS[beat]!;
  const cut = beat >= 2;
  return (
    <section id="exhibit-top" className="opening" aria-labelledby="pro-title">
      <div className="opening-inner">
        <header className="opening-intro">
          <p className="opening-eyebrow">An exhibit about the networks behind the cloud</p>
          <h1 id="pro-title">Can you keep the <em>light on?</em></h1>
          <p className="opening-lede">A service needs {OPTICAL_DEFAULT.rate} Gb/s between Virginia and Maryland.
            Follow the signal through the network, then take over when the fiber breaks.</p>
          <ExhibitLink className="opening-trace" hash="#trace-inspector">Trace your connection <span aria-hidden="true">↗</span></ExhibitLink>
        </header>
        <figure className="opening-scene">
          <figcaption>
            <span>Follow the fiber. Fix the break.</span>
            <span>Modeled service · {OPTICAL_DEFAULT.rate} Gb/s</span>
          </figcaption>
          <div className="opening-endpoints">
            <div><strong>Ashburn</strong> <span>Virginia</span></div>
            <div><strong>Columbia</strong> <span>Maryland</span></div>
          </div>
          <svg viewBox="0 0 1000 230" aria-hidden="true" focusable="false">
            <path className="opening-fiber" d="M52 76 H948 M52 84 H948 M52 68 H948" />
            <path className="opening-detour" d={DETOUR} />
            {cut ? <path className="opening-cut" d="M52 76 H478 M522 76 H948 M489 94 L511 58" />
              : beat === 1 && <path className="signal-line" d={WORKING} />}
            {beat === 3 && <path className="signal-line" d={DETOUR} />}
            {(beat === 1 || beat === 3) && <path key={beat} className="opening-pulse signal-pulse" pathLength="100" d={beat === 1 ? WORKING : DETOUR} />}
            <circle cx="52" cy="76" r="10" /><circle cx="948" cy="76" r="10" />
            <circle className="opening-junction" cx="500" cy="192" r="7" />
          </svg>
          <ul className="opening-key">
            <li><i aria-hidden="true" /> Working fiber · {SERVICE_KM} km</li>
            <li><i aria-hidden="true" /> Possible detour · {BACKUP_KM} km via Richmond</li>
            <li>Schematic, not to scale</li>
          </ul>
          <div className="opening-console">
            <ol aria-label="Signal preview steps">
              {BEATS.map(([label], index) => <li key={label} aria-current={index === beat ? 'step' : undefined}>{label}</li>)}
            </ol>
            <div className="opening-play">
              <button type="button" onClick={() => setBeat((beat + 1) % BEATS.length)}>{action} <span aria-hidden="true">→</span></button>
              <p role="status">{description}</p>
            </div>
          </div>
        </figure>
        <nav className="opening-links" aria-label="Start exploring">
          <ExhibitLink className="exhibit-beat-link" hash="#showcase">Start with the signal <span aria-hidden="true">↓</span></ExhibitLink>
          <ExhibitLink hash="#optical-restoration">Go straight to the operator drill <span aria-hidden="true">↗</span></ExhibitLink>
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
