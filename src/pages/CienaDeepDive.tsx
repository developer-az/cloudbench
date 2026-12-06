import { useState } from 'react';
import type { CienaDeployment, CienaProduct, CienaSnapshot, SoftwareProduct } from '../types';
import { RackScene } from './RackScene';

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
      <header className="story-section-head">
        <h2 id="ciena-title">Inside Ciena</h2>
        <p>Ciena sells the equipment that carries the light and the software that helps network operators run it.</p>
      </header>

      <dl className="story-software">
        <div><dt>Plan and control a network</dt><dd><a href="https://www.ciena.com/products/navigator-ncs">Navigator NCS</a> helps teams see their network, plan paths, and set up and monitor connections.</dd></div>
        <div><dt>Run services across equipment</dt><dd><a href="https://www.blueplanet.com/">Blue Planet</a> tracks equipment and services, helps turn services on, and helps teams find problems across vendors.</dd></div>
        <div><dt>Test changes before a rollout</dt><dd><a href="https://www.ciena.com/products/emulation-cloud">Emulation Cloud</a> lets developers try out integrations in a virtual environment before working with live gear.</dd></div>
      </dl>
      <details className="story-disclosure story-lab" data-ui>
      <summary>Open the engineering lab</summary>
      <p>Explore each part of the signal path, open the hardware stack, or see how the software fits together.</p>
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

      <div className="ciena-tabs" role="group" aria-label="Engineering lab topics">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="ciena-tab-panel">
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
                <RackScene stage={stage.id} />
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
      </details>
    </section>
  );
}

const LAYERS = ['Silicon', 'Module', 'Shelf', 'Line system', 'Routing'] as const;

function HardwarePanel({ products }: { products: CienaProduct[] }) {
  const [layer, setLayer] = useState<(typeof LAYERS)[number]>('Module');
  const items = products.filter((product) => product.layer === layer);

  return (
    <div className="hw-stack">
      <div className="hw-stack-list" role="group" aria-label="Ciena hardware layers">
        {LAYERS.map((item, index) => (
          <button
            key={item}
            type="button"
            className={`hw-stack-layer${item === layer ? ' is-active' : ''}`}
            aria-pressed={item === layer}
            onClick={() => setLayer(item)}
          >
            <span className="hw-stack-num">{String(index + 1).padStart(2, '0')}</span>
            <span className="hw-stack-name">{item}</span>
            <span className="hw-stack-items">
              {products
                .filter((product) => product.layer === item)
                .map((product) => product.name)
                .join(' · ')}
            </span>
          </button>
        ))}
      </div>

      <div className="hw-stack-detail">
        <p className="hw-stack-hint">Choose a layer to open it</p>
        {items.map((product) => (
          <article className="hw-stack-product" key={product.name}>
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
