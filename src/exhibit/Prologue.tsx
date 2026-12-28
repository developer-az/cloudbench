import { OPTICAL_DEFAULT } from '../lib/optical-restoration';
import { ExhibitLink } from './nav';

export function Prologue() {
  return (
    <section id="exhibit-top" className="pro" aria-labelledby="pro-title">
      <div className="pro-grid">
        <div>
          <p className="pro-eyebrow">An exhibit about the networks behind the cloud</p>
          <h1 id="pro-title">Keep the<br /> light on</h1>
          <p className="pro-lede">
            A service needs {OPTICAL_DEFAULT.rate} Gb/s between Virginia and Maryland.
            Follow the signal through the network, then take over when the fiber breaks.
          </p>
          <div className="pro-actions">
            <ExhibitLink className="exhibit-beat-link" hash="#showcase">
              Start with the signal <span aria-hidden="true">→</span>
            </ExhibitLink>
            <ExhibitLink className="pro-skip" hash="#optical-restoration">Go straight to the operator drill</ExhibitLink>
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
          <svg viewBox="0 0 530 128" aria-hidden="true" focusable="false">
            <path className="pro-mission-fiber" d="M24 26 H506" />
            <path className="pro-mission-detour" d="M24 26 C140 26 147 108 265 108 S390 26 506 26" />
            <path className="pro-mission-signal" d="M24 26 H506" />
            <path className="pro-mission-pulse" d="M24 26 H506" pathLength="100" />
            <circle cx="24" cy="26" r="7" /><circle cx="506" cy="26" r="7" />
          </svg>
          <p><i aria-hidden="true" /> Working fiber <i aria-hidden="true" /> Possible detour</p>
        </figure>
      </div>
    </section>
  );
}
