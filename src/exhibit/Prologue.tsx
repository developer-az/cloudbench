import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { ExhibitLink } from './nav';

export function Prologue({ resume }: { resume?: { label: string; hash: string; go: () => void } }) {
  return (
    <section id="exhibit-top" className="pro" aria-labelledby="pro-title">
      <div className="pro-grid signal-instrument">
        <div>
          <p className="pro-eyebrow">An exhibit about the networks behind the cloud</p>
          <h1 id="pro-title">Keep the<br /> <em>light on</em></h1>
          <p className="pro-lede">
            A service needs {OPTICAL_DEFAULT.rate} Gb/s between Virginia and Maryland.
            Follow the signal through the network, then take over when the fiber breaks.
          </p>
          <div className="pro-actions">
            <ExhibitLink className="exhibit-beat-link" hash="#showcase">
              Start with the signal <span aria-hidden="true">→</span>
            </ExhibitLink>
            <ExhibitLink className="pro-skip" hash="#optical-restoration">Go straight to the operator drill</ExhibitLink>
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
            <span>Modeled service</span>
            <strong>{OPTICAL_DEFAULT.rate} <small>Gb/s</small></strong>
          </figcaption>
          <div className="pro-mission-endpoints">
            <div><strong>Ashburn</strong><span>Virginia</span></div>
            <div><strong>Columbia</strong><span>Maryland</span></div>
          </div>
          <svg viewBox="0 0 630 180" aria-hidden="true" focusable="false">
            <path className="pro-mission-fiber" d="M20 42 H610 M20 54 H610 M20 66 H610" />
            <path className="pro-mission-detour" d="M20 54 C180 54 157 150 315 150 S450 54 610 54" />
            <path className="signal-line" d="M20 54 H610" />
            <path className="pro-mission-pulse signal-pulse" d="M20 54 H610" pathLength="100" />
            <circle cx="20" cy="54" r="11" /><circle cx="610" cy="54" r="11" />
            <circle className="pro-mission-junction" cx="315" cy="150" r="5" />
          </svg>
          <p><i aria-hidden="true" /> Working fiber <i aria-hidden="true" /> Possible detour</p>
        </figure>
      </div>
    </section>
  );
}
