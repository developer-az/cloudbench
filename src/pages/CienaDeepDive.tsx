import { useState } from 'react';
import type { CienaSnapshot } from '../types';

const QAM = {
  qpsk: {
    label: 'QPSK',
    bits: 2,
    points: 4,
    note: 'Four points, far apart. The most robust mode, so the longest reach at a given baud.',
  },
  '16': {
    label: '16QAM',
    bits: 4,
    points: 16,
    note: 'Sixteen points. Twice the bits per symbol of QPSK, with less margin against noise.',
  },
  '64': {
    label: '64QAM',
    bits: 6,
    points: 64,
    note: 'Sixty-four points, close together. The most capacity per symbol and the shortest reach.',
  },
} as const;

type QamKey = keyof typeof QAM;
const QAM_ORDER: QamKey[] = ['qpsk', '16', '64'];

const date = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * The Ciena explainer, kept out of the comparison so the optical page can lead with the market
 * board and drop this in underneath. Everything here is Ciena's own published material or a
 * standard; the route cost lives in OpticalPage.
 */
export function CienaDeepDive({ ciena }: { ciena: CienaSnapshot }) {
  const [stageId, setStageId] = useState(ciena.stages[1]?.id ?? ciena.stages[0]!.id);
  const [qam, setQam] = useState<QamKey>('16');

  const stage = ciena.stages.find((item) => item.id === stageId) ?? ciena.stages[0]!;
  const stageIndex = ciena.stages.findIndex((item) => item.id === stage.id);
  const qamInfo = QAM[qam];
  const side = 2 ** (qamInfo.bits / 2);
  const dotRadius = side >= 8 ? 1.9 : side >= 4 ? 3.1 : 4.6;
  const constellation = Array.from({ length: side * side }, (_, index) => ({
    x: index % side,
    y: Math.floor(index / side),
  }));

  return (
    <>
      <section className="ciena-section" id="ciena" aria-labelledby="ciena-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Inside Ciena</p>
            <h2 id="ciena-title">The company this model started with.</h2>
          </div>
          <p className="ciena-intro">
            Ciena does not rent you servers. It builds the machines that turn data into light, the
            line system that carries the light, and the software that runs it. Most of its revenue
            is optical networking.
          </p>
        </div>

        <div className="fact-strip">
          {ciena.facts.map((fact) => (
            <div key={fact.label} className="fact">
              <span className="fact-value">{fact.value}</span>
              <span className="fact-label">{fact.label}</span>
              <p className="fact-note">{fact.note}</p>
              <a className="fact-source" href={fact.source} target="_blank" rel="noreferrer">
                Source ↗
              </a>
            </div>
          ))}
        </div>
        <p className="fact-foot">
          Company figures are fiscal 2025, ended 1 November 2025 — the last full year reported.
          Product figures are Ciena's published claims, not measurements.
        </p>
      </section>

      <section className="ciena-section" id="signal" aria-labelledby="signal-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Follow the light</p>
            <h2 id="signal-title">One signal, eight stops.</h2>
          </div>
          <p className="ciena-intro">
            Pick a stage to see what it does and which box does it. The left side is ordinary
            Ethernet; the middle is light; the right side is Ethernet again.
          </p>
        </div>

        <ol className="signal-path" aria-label="Signal path stages">
          {ciena.stages.map((item, index) => (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={item.id === stage.id}
                onClick={() => setStageId(item.id)}
              >
                <span className="stage-num">{String(index + 1).padStart(2, '0')}</span>
                <span className="stage-name">{item.name}</span>
                <span className="stage-what">{item.what}</span>
              </button>
            </li>
          ))}
        </ol>

        <div className="stage-panel" aria-live="polite">
          <div className="stage-copy">
            <p className="stage-kicker">
              Stage {stageIndex + 1} of {ciena.stages.length} · {stage.what}
            </p>
            <h3>{stage.name}</h3>
            <p>{stage.plain}</p>
            <p className="stage-hardware">
              <span>Hardware</span> {stage.hardware}
            </p>
            {stage.link && (
              <a href={stage.link} target="_blank" rel="noreferrer">
                Product page ↗
              </a>
            )}
          </div>
          <div className="stage-diagram" aria-hidden="true">
            <SignalGlyph stage={stage.id} />
          </div>
        </div>
      </section>

      <section className="ciena-section" id="hardware" aria-labelledby="hardware-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Hardware</p>
            <h2 id="hardware-title">From silicon to the fibre.</h2>
          </div>
          <p className="ciena-intro">
            Five layers, each doing a different job. The same signal passes through all of them; a
            product page tells you which layer a box belongs to.
          </p>
        </div>

        <div className="hw-map">
          {(['Silicon', 'Module', 'Shelf', 'Line system', 'Routing'] as const).map((layer) => (
            <div className="hw-row" key={layer}>
              <span className="hw-layer">{layer}</span>
              <div className="hw-items">
                {ciena.products
                  .filter((product) => product.layer === layer)
                  .map((product) => (
                    <article className="hw-card" key={product.name}>
                      <h3>{product.name}</h3>
                      <p className="hw-spec">{product.spec}</p>
                      <p className="hw-plain">{product.plain}</p>
                      <a href={product.link} target="_blank" rel="noreferrer">
                        Product page ↗
                      </a>
                    </article>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="ciena-section" id="deployments" aria-labelledby="deployments-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Networks</p>
            <h2 id="deployments-title">Same parts, four different jobs.</h2>
          </div>
          <p className="ciena-intro">
            The layer map is the inside of a box. This is where the boxes go: metro, long haul,
            submarine and the router itself.
          </p>
        </div>

        <div className="deploy-grid">
          {ciena.deployments.map((deployment) => (
            <article className="deploy-card" key={deployment.name}>
              <span className="deploy-scene">{deployment.scene}</span>
              <h3>{deployment.name}</h3>
              <p>{deployment.plain}</p>
              <p className="deploy-parts">
                <span>Parts</span>
                {deployment.parts}
              </p>
              <a href={deployment.link} target="_blank" rel="noreferrer">
                Ciena's version ↗
              </a>
            </article>
          ))}
        </div>
      </section>

      <section className="ciena-section" id="qam" aria-labelledby="qam-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Modulation</p>
            <h2 id="qam-title">Why more speed means less reach.</h2>
          </div>
          <p className="ciena-intro">
            A wavelength carries symbols, not bits. The modulation decides how many bits ride on
            each symbol — and how much noise the receiver can tolerate.
          </p>
        </div>

        <div className="qam-panel">
          <div className="qam-controls" role="group" aria-label="Modulation format">
            {QAM_ORDER.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === qam}
                onClick={() => setQam(key)}
              >
                {QAM[key].label}
              </button>
            ))}
          </div>

          <div className="qam-visual">
            <svg
              viewBox="0 0 140 140"
              role="img"
              aria-label={`${qamInfo.label} constellation with ${qamInfo.points} points`}
            >
              <line x1="70" y1="10" x2="70" y2="130" className="qam-axis" />
              <line x1="10" y1="70" x2="130" y2="70" className="qam-axis" />
              {constellation.map((point, index) => (
                <circle
                  key={index}
                  cx={20 + (point.x / Math.max(1, side - 1)) * 100}
                  cy={20 + (point.y / Math.max(1, side - 1)) * 100}
                  r={dotRadius}
                  className="qam-dot"
                />
              ))}
            </svg>
            <div className="qam-readout">
              <p className="qam-bits">{qamInfo.bits} bits / symbol</p>
              <p>{qamInfo.points} symbols in the alphabet.</p>
              <p className="qam-note">{qamInfo.note}</p>
            </div>
          </div>
        </div>

        <p className="qam-explain">
          Capacity is roughly baud × bits per symbol. Going from QPSK to 64QAM triples the bits per
          symbol at the same baud, but each point sits closer to its neighbours, so a little noise
          flips it into the wrong one. That is why a 1.6T wavelength reaches about 100 km while an
          800G wavelength reaches 2,000 km in the model: the faster mode needs a cleaner signal.
          Submarine cables go much further by spacing repeaters along the wet plant; 2,000 km is a
          terrestrial long-haul planning number, not a physical limit.
        </p>
      </section>

      <section className="ciena-section" id="software" aria-labelledby="software-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Software</p>
            <h2 id="software-title">The network is also a program.</h2>
          </div>
          <p className="ciena-intro">
            Hardware alone would be a very expensive set of lamps. The software discovers it,
            provisions wavelengths, watches the light and automates the multi-vendor parts.
          </p>
        </div>

        <div className="software-grid">
          {ciena.software.map((product) => (
            <article className="software-card" key={product.name}>
              <span className="software-role">{product.role}</span>
              <h3>{product.name}</h3>
              <p>{product.plain}</p>
              <a href={product.link} target="_blank" rel="noreferrer">
                Product page ↗
              </a>
            </article>
          ))}
        </div>

        <ol className="lifecycle">
          <li>
            <strong>Day 0 — design.</strong> PlannerPlus models reach, spectrum and regenerators
            before anything is ordered. The route you built above is the same question at a much
            smaller scale.
          </li>
          <li>
            <strong>Day 1 — turn up.</strong> Zero-touch provisioning and the L0 control plane
            discover the hardware and light the wavelength end to end.
          </li>
          <li>
            <strong>Day 2 — run.</strong> Streaming telemetry, alarms and assurance compare the
            live signal with the plan. When a span degrades, the control plane can move traffic
            before a customer notices.
          </li>
        </ol>
      </section>

      <section className="ciena-section" id="glossary" aria-labelledby="glossary-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Plain English</p>
            <h2 id="glossary-title">The words on this page.</h2>
          </div>
          <p className="ciena-intro">
            Optical networking hides behind acronyms. These are the ones that matter for reading
            the numbers.
          </p>
        </div>

        <dl className="ciena-glossary">
          {ciena.glossary.map((item) => (
            <div key={item.term}>
              <dt>{item.term}</dt>
              <dd>{item.plain}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="ciena-section" id="ciena-sources" aria-labelledby="ciena-sources-title">
        <div className="ciena-head">
          <div>
            <p className="eyebrow">Provenance</p>
            <h2 id="ciena-sources-title">Where this comes from.</h2>
          </div>
          <p className="ciena-intro">
            Product and company claims are Ciena's own, read on {date(ciena.retrievedAt)}.
            Standards are ITU-T and OIF. Nothing here is a quote.
          </p>
        </div>

        <div className="table-wrap">
          <table className="wire-table ciena-source-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>What it supports</th>
                <th>Link</th>
              </tr>
            </thead>
            <tbody>
              {ciena.sources.map((source) => (
                <tr key={source.label}>
                  <td>{source.label}</td>
                  <td>{source.note}</td>
                  <td>
                    <a href={source.url} target="_blank" rel="noreferrer">
                      Open ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** A small schematic per stage, so the panel is not just prose. */
function SignalGlyph({ stage }: { stage: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.2 };

  if (stage === 'client' || stage === 'out') {
    return (
      <svg viewBox="0 0 200 100">
        <rect x="14" y="28" width="62" height="44" rx="4" {...common} />
        <path d="M26 40h38M26 50h26M26 60h32" {...common} />
        <path d="M76 50h44" {...common} />
        <path d="M120 50l-8-6v12z" fill="currentColor" stroke="none" />
        <rect x="126" y="34" width="60" height="32" rx="4" {...common} />
        <text x="156" y="54" textAnchor="middle" fontSize="8" fill="currentColor">
          400/800G
        </text>
      </svg>
    );
  }

  if (stage === 'dsp') {
    return (
      <svg viewBox="0 0 200 100">
        <rect x="12" y="22" width="44" height="56" rx="3" {...common} />
        <text x="34" y="54" textAnchor="middle" fontSize="8" fill="currentColor">
          DSP
        </text>
        <path d="M56 50h18" {...common} />
        <circle cx="92" cy="50" r="18" {...common} />
        <path d="M92 32v36M74 50h36M79 37l26 26M105 37L79 63" {...common} opacity="0.55" />
        <path d="M110 50h18" {...common} />
        <path d="M128 50c12-18 30-18 42 0s30 18 42 0" {...common} />
        <text x="160" y="84" textAnchor="middle" fontSize="7" fill="currentColor">
          light
        </text>
      </svg>
    );
  }

  if (stage === 'mux') {
    return (
      <svg viewBox="0 0 200 100">
        <path d="M12 24h40l24 26-24 26H12" {...common} />
        <path d="M12 34h32l18 16-18 16H12" {...common} opacity="0.55" />
        <path d="M12 44h24l12 6-12 6H12" {...common} opacity="0.35" />
        <path d="M76 50h38" {...common} />
        <path d="M114 50l-8-6v12z" fill="currentColor" stroke="none" />
        <rect x="120" y="18" width="66" height="64" rx="3" {...common} />
        <path d="M132 50h42" {...common} />
        <text x="153" y="90" textAnchor="middle" fontSize="7" fill="currentColor">
          one fibre
        </text>
      </svg>
    );
  }

  if (stage === 'amp') {
    return (
      <svg viewBox="0 0 200 100">
        <path d="M10 50h54" {...common} />
        <path d="M64 50l26-22v44z" {...common} />
        <path d="M90 28v44" {...common} />
        <path d="M96 50h50" {...common} />
        <text x="77" y="88" textAnchor="middle" fontSize="7" fill="currentColor">
          EDFA
        </text>
        <path d="M152 34v32M164 26v48M176 34v32" {...common} opacity="0.5" />
      </svg>
    );
  }

  if (stage === 'roadm') {
    return (
      <svg viewBox="0 0 200 100">
        <path d="M10 50h44" {...common} />
        <circle cx="70" cy="50" r="16" {...common} />
        <path d="M54 50h32M70 34v32" {...common} opacity="0.5" />
        <path d="M86 50h32M102 66v18M70 66v18" {...common} />
        <path d="M118 50h72" {...common} />
        <text x="70" y="92" textAnchor="middle" fontSize="7" fill="currentColor">
          drop
        </text>
        <text x="102" y="92" textAnchor="middle" fontSize="7" fill="currentColor">
          add
        </text>
        <text x="160" y="42" textAnchor="middle" fontSize="7" fill="currentColor">
          pass
        </text>
      </svg>
    );
  }

  if (stage === 'fibre') {
    return (
      <svg viewBox="0 0 200 100">
        <path d="M10 50h180" {...common} opacity="0.3" />
        <path d="M10 50c22-16 40 16 62 0s40 16 62 0 34 12 56 0" {...common} />
        <circle cx="10" cy="50" r="3" fill="currentColor" />
        <text x="100" y="82" textAnchor="middle" fontSize="8" fill="currentColor">
          5 µs per km
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 200 100">
      <path d="M10 50c18-12 34 12 52 0s34 12 52 0 34 12 52 0" {...common} />
      <rect x="120" y="28" width="56" height="44" rx="4" {...common} />
      <path d="M132 50h32" {...common} />
      <text x="148" y="86" textAnchor="middle" fontSize="7" fill="currentColor">
        coherent RX + FEC
      </text>
    </svg>
  );
}
