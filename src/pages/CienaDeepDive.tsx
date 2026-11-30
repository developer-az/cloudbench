import { useState, type CSSProperties } from 'react';
import type { CienaDeployment, CienaProduct, CienaSnapshot, SoftwareProduct } from '../types';

const TABS = [
  { id: 'signal', label: 'Signal path' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'networks', label: 'Networks' },
  { id: 'software', label: 'Software' },
  { id: 'modulation', label: 'Modulation' },
  { id: 'glossary', label: 'Glossary' },
] as const;

type TabId = (typeof TABS)[number]['id'];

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

export function CienaDeepDive({ ciena }: { ciena: CienaSnapshot }) {
  const [tab, setTab] = useState<TabId>('signal');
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
    <section className="ciena-section" id="ciena" aria-labelledby="ciena-title">
      <div className="ciena-head">
        <div>
          <p className="eyebrow">Inside Ciena</p>
          <h2 id="ciena-title">The company this model started with.</h2>
        </div>
        <p className="ciena-intro">
          Six tabs, one layer at a time. Ciena is the worked example because it is the platform the
          wire model was built on.
        </p>
      </div>

      <div className="fact-strip">
        {ciena.facts.map((fact) => (
          <div key={fact.label} className="fact">
            <span className="fact-value">{fact.value}</span>
            <span className="fact-label">{fact.label}</span>
            <p className="fact-note">{fact.note}</p>
          </div>
        ))}
      </div>
      <p className="fact-foot">
        Fiscal 2025, ended 1 November 2025. Product figures are Ciena's published claims.
      </p>

      <div className="ciena-tabs" role="tablist" aria-label="Inside Ciena">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            id={`ciena-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`ciena-panel-${item.id}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div
        className="ciena-tab-panel"
        role="tabpanel"
        id={`ciena-panel-${tab}`}
        aria-labelledby={`ciena-tab-${tab}`}
      >
        {tab === 'signal' && (
          <>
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
          </>
        )}

        {tab === 'hardware' && <HardwarePanel products={ciena.products} />}

        {tab === 'networks' && <NetworksPanel deployments={ciena.deployments} />}

        {tab === 'software' && <SoftwarePanel software={ciena.software} />}

        {tab === 'modulation' && (
          <div className="modulation-panel">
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
              Capacity is roughly baud × bits per symbol. More bits per symbol means more capacity
              and less reach: the points sit closer together, so noise flips them more easily. That
              is why 1.6T reaches about 100 km while 800G reaches 2,000 km in the model. Submarine
              cables beat that with repeaters along the wet plant.
            </p>
          </div>
        )}

        {tab === 'glossary' && (
          <dl className="ciena-glossary">
            {ciena.glossary.map((item) => (
              <div key={item.term}>
                <dt>{item.term}</dt>
                <dd>{item.plain}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <details className="sources-fold">
        <summary>Sources and provenance</summary>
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
        <p className="logo-credit">
          Read {date(ciena.retrievedAt)}. Vendor logos are from Wikimedia Commons and remain the
          trademarks of their owners.
        </p>
      </details>
    </section>
  );
}

const LAYERS = ['Silicon', 'Module', 'Shelf', 'Line system', 'Routing'] as const;

function HardwarePanel({ products }: { products: CienaProduct[] }) {
  const [layer, setLayer] = useState<(typeof LAYERS)[number]>('Module');
  const items = products.filter((product) => product.layer === layer);

  return (
    <div className="hw3d">
      <div className="hw3d-scene" aria-label="Ciena hardware layers">
        {LAYERS.map((item, index) => (
          <button
            key={item}
            type="button"
            className={`hw3d-layer${item === layer ? ' is-active' : ''}`}
            style={{ '--i': index } as CSSProperties}
            aria-pressed={item === layer}
            onClick={() => setLayer(item)}
          >
            <span className="hw3d-layer-name">{item}</span>
            <span className="hw3d-layer-items">
              {products
                .filter((product) => product.layer === item)
                .map((product) => product.name)
                .join(' · ')}
            </span>
          </button>
        ))}
      </div>

      <div className="hw3d-detail">
        <p className="hw3d-hint">Click a layer to open it</p>
        {items.map((product) => (
          <article className="hw3d-product" key={product.name}>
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
  );
}

const NETWORK_KINDS = ['metro', 'longhaul', 'submarine', 'routing'] as const;

function NetworksPanel({ deployments }: { deployments: CienaDeployment[] }) {
  return (
    <div className="network-grid">
      {deployments.map((deployment, index) => (
        <article className="network-card" key={deployment.name}>
          <NetworkIcon kind={NETWORK_KINDS[index] ?? 'metro'} />
          <span className="network-scene">{deployment.scene}</span>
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
  );
}

function SoftwarePanel({ software }: { software: SoftwareProduct[] }) {
  return (
    <>
      <div className="software-grid">
        {software.map((product) => (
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
          <strong>Day 0.</strong> Model reach and spectrum before ordering.
        </li>
        <li>
          <strong>Day 1.</strong> Discover the hardware and light the wavelength.
        </li>
        <li>
          <strong>Day 2.</strong> Watch telemetry and move traffic when a span degrades.
        </li>
      </ol>
    </>
  );
}

function NetworkIcon({ kind }: { kind: (typeof NETWORK_KINDS)[number] }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 };

  if (kind === 'metro') {
    return (
      <svg viewBox="0 0 120 48" className="network-icon" aria-hidden="true">
        <rect x="8" y="16" width="24" height="24" {...common} />
        <rect x="88" y="16" width="24" height="24" {...common} />
        <path d="M32 28h56" {...common} strokeDasharray="4 5" />
        <circle cx="60" cy="28" r="3" fill="currentColor" />
      </svg>
    );
  }

  if (kind === 'longhaul') {
    return (
      <svg viewBox="0 0 120 48" className="network-icon" aria-hidden="true">
        <circle cx="10" cy="28" r="4" {...common} />
        <circle cx="110" cy="28" r="4" {...common} />
        <path d="M14 28h92" {...common} strokeDasharray="4 5" />
        <path d="M44 22l8 12M76 22l8 12" {...common} />
        <text x="60" y="16" textAnchor="middle" fontSize="7" fill="currentColor">
          amp
        </text>
      </svg>
    );
  }

  if (kind === 'submarine') {
    return (
      <svg viewBox="0 0 120 48" className="network-icon" aria-hidden="true">
        <path d="M6 30c12-12 20 12 32 0s20 12 32 0 20 12 32 0 12 6 12 6" {...common} />
        <path d="M6 38c12-10 20 10 32 0s20 10 32 0 20 10 32 0" {...common} opacity="0.45" />
        <text x="60" y="14" textAnchor="middle" fontSize="7" fill="currentColor">
          wet plant
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 48" className="network-icon" aria-hidden="true">
      <rect x="14" y="12" width="40" height="24" rx="3" {...common} />
      <path d="M54 24h22" {...common} />
      <path d="M76 24c10-10 22-10 32 0" {...common} />
      <circle cx="34" cy="24" r="3" fill="currentColor" />
    </svg>
  );
}

/** A small schematic per signal stage. */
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
