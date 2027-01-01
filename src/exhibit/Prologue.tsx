import { useState } from 'react';
import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { BACKUP_KM, SERVICE_KM } from '../lib/story-price';
import { ExhibitLink } from './nav';

export function Prologue({ resume }: { resume?: { label: string; hash: string; go: () => void } }) {
  const [detour, setDetour] = useState(false);
  return (
    <section id="exhibit-top" className="pro" aria-labelledby="pro-title">
      <div className="pro-grid signal-instrument">
        <div className="pro-intro">
          <p className="pro-eyebrow">An exhibit about the networks behind the cloud</p>
          <h1 id="pro-title"><span>Follow the fiber.</span> <em>Fix the break.</em></h1>
          <p className="pro-lede">
            A service needs {OPTICAL_DEFAULT.rate} Gb/s between Virginia and Maryland.
            Follow the signal through the network, then take over when the fiber breaks.
          </p>
          <div className="pro-actions">
            <ExhibitLink className="exhibit-beat-link" hash="#showcase">
              Start with the signal <span aria-hidden="true">→</span>
            </ExhibitLink>
            <ExhibitLink className="pro-trace" hash="#trace-inspector">Trace your connection <span aria-hidden="true">↗</span></ExhibitLink>
            <ExhibitLink className="pro-skip" hash="#optical-restoration">Go straight to the operator drill <span aria-hidden="true">↓</span></ExhibitLink>
            {resume && <ExhibitLink className="pro-skip pro-resume" hash={resume.hash}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                resume.go();
              }}>
              Continue where you left off: {resume.label}
            </ExhibitLink>}
          </div>
        </div>
        <figure className="pro-mission">
          <figcaption>
            <span>Keep the light on <small>Modeled service</small></span>
            <strong>{OPTICAL_DEFAULT.rate} <small>Gb/s</small></strong>
          </figcaption>
          <div className="pro-mission-endpoints">
            <div><strong>Ashburn</strong><span>Virginia</span></div>
            <div><strong>Columbia</strong><span>Maryland</span></div>
          </div>
          <svg viewBox="0 0 600 172" aria-hidden="true" focusable="false">
            <path className="pro-mission-fiber" d="M20 24 H580 M20 32 H580 M20 64 H580 M20 72 H580" />
            <path className="pro-mission-detour" d="M20 48 C145 48 142 134 275 134 H325 C458 134 455 48 580 48" />
            <path className={`signal-line${detour ? ' is-cut' : ''}`} d={detour ? 'M20 48 H282 M318 48 H580' : 'M20 48 H580'} />
            {detour && <>
              <path className="pro-mission-break" d="M292 67 L308 29" />
              <path className="signal-line" d="M20 48 C145 48 142 134 275 134 H325 C458 134 455 48 580 48" />
            </>}
            <path key={String(detour)} className="signal-pulse" pathLength="100"
              d={detour ? 'M20 48 C145 48 142 134 275 134 H325 C458 134 455 48 580 48' : 'M20 48 H580'} />
            <circle cx="20" cy="48" r="9" /><circle cx="580" cy="48" r="9" />
            <circle className="pro-mission-junction" cx="300" cy="134" r="6" />
          </svg>
          <ul className="pro-mission-key">
            <li><i aria-hidden="true" /> Working fiber · {SERVICE_KM} km</li>
            <li><i aria-hidden="true" /> Possible detour · {BACKUP_KM} km via Richmond</li>
          </ul>
          <div className="pro-preview">
            <button type="button" aria-pressed={detour} onClick={() => setDetour(!detour)}>Preview the detour</button>
            <p role="status">{detour ? 'After a cut and recovery, the signal takes the detour.' : 'Signal on the working fiber. Schematic, not to scale.'}</p>
          </div>
        </figure>
      </div>
    </section>
  );
}
