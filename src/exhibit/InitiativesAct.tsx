import { useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import opticalRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import {
  averageEnergy,
  bitsPerSymbol,
  constellation,
  entropyBits,
  relativeSnrDb,
  shapingWeights,
  weightedEnergy,
} from '../lib/qam';
import { hoverOpen } from './hoverIntent';
import './initiatives-act.css';

type Pillar = 'nubis' | 'qam' | 'hyper' | 'software';
type QamMode = 'QPSK' | '16QAM' | '64QAM' | '1.6T PCS';
type LoopMode = 'steady' | 'fault';

const BASE = import.meta.env.BASE_URL;

const PILLARS: Array<{ id: Pillar; title: string }> = [
  { id: 'nubis', title: 'Nubis CPO' },
  { id: 'qam', title: 'QAM explorer' },
  { id: 'hyper', title: 'Hyper-Rail' },
  { id: 'software', title: 'Software loop' },
];

/** Teaching λ for the shaped plot. Not a WaveLogic register. */
const PCS_LAMBDA = 0.03;

const QAM_MODES: Array<{
  id: QamMode;
  order: 4 | 16 | 64;
  shaped: boolean;
  /** Which planning-model row this format is placed against. A teaching placement, not a measurement. */
  rateGbps: number;
}> = [
  { id: 'QPSK', order: 4, shaped: false, rateGbps: 400 },
  { id: '16QAM', order: 16, shaped: false, rateGbps: 800 },
  { id: '64QAM', order: 64, shaped: false, rateGbps: 1200 },
  { id: '1.6T PCS', order: 64, shaped: true, rateGbps: 1600 },
];

const cienaModel = (opticalRaw as OpticalVendor[]).find((vendor) => vendor.id === 'ciena');

const PHOTOS: Array<{ src: string; alt: string; caption: string; credit: string; href: string; license: string; licenseHref: string }> = [
  {
    src: 'learn/ciena-6500-rack.jpg',
    alt: 'A Ciena 6500 shelf photographed in a rack',
    caption: '6500 shelf.',
    credit: 'C0pMer',
    href: 'https://commons.wikimedia.org/wiki/File:Ciena_6500.jpg',
    license: 'CC BY-SA 4.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    src: 'learn/waveserver-rack.jpg',
    alt: 'A data-center rack: a router at the top and three Ciena Waveserver units below it, with yellow fiber patch cords',
    caption: 'Waveserver units in a rack.',
    credit: 'C0pMer',
    href: 'https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg',
    license: 'CC BY-SA 4.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    src: 'story/fiber.jpg',
    alt: 'A cut-open fiber cable with bundles of hair-thin strands inside colored sleeves',
    caption: 'Inside a fiber cable.',
    credit: 'Infestor',
    href: 'https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg',
    license: 'CC BY-SA 4.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    src: 'story/installation.jpg',
    alt: 'Workers feed a coil of fiber cable into a manhole on a Manhattan street at night',
    caption: 'A crew pulling fiber under a street.',
    credit: 'Stealth Communications',
    href: 'https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg',
    license: 'CC BY-SA 3.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
];

const LOOP: Array<{ id: string; name: string; href: string; steady: string; fault: string }> = [
  {
    id: 'line',
    name: 'RLS / 6500',
    href: 'https://www.ciena.com/products/rls',
    steady: 'The shelf and the line system report the light they are carrying.',
    fault: 'A line loses signal. The shelf is where the fault is seen first.',
  },
  {
    id: 'ncs',
    name: 'Navigator NCS',
    href: 'https://www.ciena.com/products/navigator-ncs',
    steady: 'Domain control: inventory, a planned path, provisioning, telemetry.',
    fault: 'The controller sees which optical path the alarm belongs to.',
  },
  {
    id: 'bp',
    name: 'Blue Planet',
    href: 'https://www.blueplanet.com/cloud-native-platform',
    steady: 'Inventory and assurance across the whole network, not only Ciena gear.',
    fault: 'Assurance groups the alarms so one cause is not a dozen tickets.',
  },
  {
    id: 'emu',
    name: 'Emulation Cloud',
    href: 'https://www.ciena.com/products/emulation-cloud',
    steady: 'Idle in this picture. A hosted copy of the hardware, for a test that is not live.',
    fault: 'The change is tried on that hosted copy before it touches the live shelf.',
  },
];

const snrText = (order: number) => {
  const db = relativeSnrDb(order);
  if (Math.abs(db) < 0.05) return '0 dB';
  const sign = db > 0 ? '+' : '−';
  return `${sign}${Math.abs(db).toFixed(1)} dB`;
};

function Constellation({ mode }: { mode: (typeof QAM_MODES)[number] }) {
  const points = constellation(mode.order);
  const weights = mode.shaped ? shapingWeights(points, PCS_LAMBDA) : null;
  const maxW = weights ? Math.max(...weights) : 1;
  const extent = Math.max(...points.map((point) => Math.abs(point.i)));
  const pad = 22;
  const size = 280;
  const span = size - pad * 2;
  const at = (value: number) => pad + ((value + extent) / (2 * extent)) * span;
  const label = mode.shaped
    ? `Shaped 64-QAM. Dot area is probability at teaching λ ${PCS_LAMBDA}. Inner points are more likely.`
    : `${mode.id} constellation, ${mode.order} points, Gray-labelled.`;

  return (
    <svg className="init-constellation" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <rect x="0.5" y="0.5" width={size - 1} height={size - 1} fill="#fbfaf6" stroke="rgba(20,17,13,0.18)" />
      <line x1={size / 2} y1={pad} x2={size / 2} y2={size - pad} stroke="#d8d1c4" />
      <line x1={pad} y1={size / 2} x2={size - pad} y2={size / 2} stroke="#d8d1c4" />
      {points.map((point, index) => {
        const weight = weights?.[index] ?? 1 / points.length;
        const radius = mode.shaped ? 1.4 + (weight / maxW) * 7.2 : mode.order > 16 ? 3.1 : 6;
        return (
          <circle
            key={`${point.bits}-${point.i}-${point.q}`}
            cx={at(point.i)}
            cy={at(-point.q)}
            r={radius}
            fill={mode.shaped && weight < maxW * 0.45 ? '#b8782c' : '#0b3558'}
          />
        );
      })}
    </svg>
  );
}

function NubisDiagram() {
  return (
    <div className="init-pair">
      <figure>
        <svg viewBox="0 0 300 210" role="img" aria-label="Front-panel pluggables. Long traces run from the switch silicon to cages on the faceplate.">
          <rect x="8" y="28" width="284" height="150" fill="#fbfaf6" stroke="#14110d" strokeWidth="1.25" />
          <rect x="248" y="28" width="44" height="150" fill="#e7e2d7" />
          <rect x="118" y="78" width="52" height="52" fill="#14110d" />
          <text x="144" y="108" textAnchor="middle" fill="#f3f0e9" fontSize="11" fontFamily="IBM Plex Mono, ui-monospace, monospace">
            XPU
          </text>
          {[52, 78, 130, 156].map((y) => (
            <g key={y}>
              <path d={`M170 104 C 200 104, 210 ${y}, 248 ${y}`} fill="none" stroke="#0b3558" strokeWidth="1.6" />
              <rect x="252" y={y - 8} width="28" height="16" fill="#b8782c" stroke="#14110d" />
            </g>
          ))}
          <text x="150" y="18" textAnchor="middle" fill="#14110d" fontSize="13" fontFamily="Manrope, sans-serif" fontWeight="700">
            Front-panel pluggables
          </text>
        </svg>
        <figcaption>The electrical path crosses the board to reach a cage on the faceplate.</figcaption>
      </figure>
      <figure>
        <svg viewBox="0 0 300 210" role="img" aria-label="Co-packaged optics. Optical engines sit on the package beside the switch silicon, and fiber leaves the package.">
          <rect x="8" y="28" width="284" height="150" fill="#fbfaf6" stroke="#14110d" strokeWidth="1.25" />
          <rect x="78" y="58" width="144" height="100" fill="#e7e2d7" stroke="#14110d" />
          <rect x="118" y="78" width="52" height="52" fill="#14110d" />
          <text x="144" y="108" textAnchor="middle" fill="#f3f0e9" fontSize="11" fontFamily="IBM Plex Mono, ui-monospace, monospace">
            XPU
          </text>
          {[
            [86, 66],
            [196, 66],
            [86, 140],
            [196, 140],
          ].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="18" height="10" fill="#b8782c" stroke="#14110d" />
          ))}
          <path d="M96 66 C 70 40, 40 48, 24 36" fill="none" stroke="#b8782c" strokeWidth="2" />
          <path d="M214 66 C 246 36, 270 40, 286 28" fill="none" stroke="#b8782c" strokeWidth="2" />
          <text x="150" y="18" textAnchor="middle" fill="#14110d" fontSize="13" fontFamily="Manrope, sans-serif" fontWeight="700">
            Nubis CPO
          </text>
        </svg>
        <figcaption>Optical engines sit on the package, beside the silicon. The electrical hop is the short one.</figcaption>
      </figure>
    </div>
  );
}

function DensityCells({ on }: { on: number }) {
  return (
    <div className="init-cells" aria-hidden="true">
      {Array.from({ length: 32 }, (_, index) => (
        <span key={index} className={index < on ? 'is-on' : undefined} />
      ))}
    </div>
  );
}

export function InitiativesAct() {
  const [pillar, setPillar] = useState<Pillar>('nubis');
  const [qam, setQam] = useState<QamMode>('16QAM');
  const [loopPinned, setLoopPinned] = useState<LoopMode>('steady');
  const [loopPreview, setLoopPreview] = useState<LoopMode | null>(null);
  const pillarRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const loopMode = loopPreview ?? loopPinned;
  const mode = QAM_MODES.find((item) => item.id === qam) ?? QAM_MODES[1]!;
  const points = constellation(mode.order);
  const weights = mode.shaped ? shapingWeights(points, PCS_LAMBDA) : null;
  const bits = weights ? entropyBits(weights) : bitsPerSymbol(mode.order);
  const shapingDb =
    weights === null ? null : 10 * Math.log10(weightedEnergy(points, weights) / averageEnergy(mode.order));

  const onPillarKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = PILLARS.findIndex((item) => item.id === pillar);
    const last = PILLARS.length - 1;
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    else return;
    event.preventDefault();
    const id = PILLARS[next]!.id;
    setPillar(id);
    pillarRefs.current[next]?.focus();
  };

  return (
    <section id="exhibit-initiatives" className="init-act" aria-labelledby="init-title">
      <div className="init-inner">
        <header className="init-head">
          <p className="init-chapter">05 / Initiatives</p>
          <div className="init-mast">
            <h2 id="init-title" tabIndex={-1}>
              Where Ciena is pushing next.
            </h2>
            <p className="init-deck">
              Four instruments: co-packaged optics, a constellation you can switch, a density claim next to the
              photographs, and the software loop from the shelf to a lab copy.
            </p>
          </div>
        </header>

        <div className="init-layout">
          <div
            className="init-rail"
            role="tablist"
            aria-orientation="vertical"
            aria-label="Initiative pillars"
            onKeyDown={onPillarKey}
          >
            {PILLARS.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                ref={(node) => {
                  pillarRefs.current[index] = node;
                }}
                className={`init-pillar${pillar === item.id ? ' is-active' : ''}`}
                aria-selected={pillar === item.id}
                tabIndex={pillar === item.id ? 0 : -1}
                onClick={() => setPillar(item.id)}
                {...hoverOpen(() => setPillar(item.id))}
              >
                <span>{String(index + 1).padStart(2, '0')}</span>
                {item.title}
              </button>
            ))}
          </div>

          <div className="init-stage" role="tabpanel">
            {pillar === 'nubis' && (
              <>
                <h3>Inside the rack, the optics move next to the silicon.</h3>
                <p className="init-lead">
                  A faceplate pluggable spends electrical power crossing the board. Co-packaged optics put the
                  light engine on the package, which is the power-per-bit argument for rack-scale AI interconnects.
                  Ciena does not publish a watts-per-bit number for Nubis in the sources below.
                </p>
                <NubisDiagram />
                <ul className="init-facts">
                  <li>
                    <b>$270 million</b> all-cash for Nubis Communications, announced 22 September 2025. The deal
                    closed 7 October 2025.
                  </li>
                  <li>
                    Ciena’s release describes Nubis CPO and near-packaged modules as low-power and low-latency, up
                    to <b>6.4 Tb/s</b> full duplex, for connectivity inside and between racks.
                  </li>
                  <li>
                    The same release describes active copper cables that carry <b>200 Gb/s per lane</b> up to{' '}
                    <b>4 metres</b>.
                  </li>
                </ul>
                <p className="init-sources">
                  <a
                    href="https://ciena.com/about/newsroom/press-releases/ciena-to-acquire-nubis-communications-to-expand-its-inside-the-data-center-strategy-and-further-address-growing-ai-workloads"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Ciena to acquire Nubis, 22 September 2025
                  </a>
                  <a
                    href="https://www.sec.gov/Archives/edgar/data/936395/000162828025044494/cien-20251007.htm"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Form 8-K, completion 7 October 2025
                  </a>
                </p>
              </>
            )}

            {pillar === 'qam' && (
              <>
                <h3>Same light, denser symbols, shorter practical reach.</h3>
                <p className="init-lead">
                  Hover a format. The plot is geometry. The SNR column is a textbook model. The kilometres are the
                  WaveLogic 6 planning table, and the highlight is a teaching placement — not a measured reach for
                  that constellation.
                </p>
                <div className="init-qam" role="group" aria-label="Modulation">
                  {QAM_MODES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={qam === item.id}
                      onClick={() => setQam(item.id)}
                      {...hoverOpen(() => setQam(item.id))}
                    >
                      {item.id}
                    </button>
                  ))}
                </div>
                <div className="init-qam-stage">
                  <Constellation mode={mode} />
                  <div>
                    <dl className="init-spec">
                      <div>
                        <dt>Bits per symbol</dt>
                        <dd>
                          {mode.shaped ? bits.toFixed(2) : bits}
                          {mode.shaped ? <small> average, shaped. Uniform 64-QAM is 6.</small> : null}
                        </dd>
                      </div>
                      <div>
                        <dt>Extra SNR versus QPSK</dt>
                        <dd>
                          {snrText(mode.order)}
                          <small>
                            Textbook: 10·log10((M − 1) / 3), same noise and the same gap between neighbours. Not a
                            Ciena OSNR mask.
                            {shapingDb !== null
                              ? ` Shaping at λ ${PCS_LAMBDA} changes average power by ${shapingDb.toFixed(1)} dB on this grid.`
                              : ''}
                          </small>
                        </dd>
                      </div>
                    </dl>
                    <table className="init-reach">
                      <caption>
                        Reach tradeoff. Planning model in optical.json
                        {cienaModel ? ` — ${cienaModel.note}` : ''}. The marked row is where this format sits in the
                        lesson, not a trial result.
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Rate</th>
                          <th scope="col">Model reach</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cienaModel?.rates.map((row) => (
                          <tr key={row.gbps} className={row.gbps === mode.rateGbps ? 'is-marked' : undefined}>
                            <th scope="row">{row.gbps >= 1000 ? `${row.gbps / 1000} Tb/s` : `${row.gbps} Gb/s`}</th>
                            <td>{row.reachKm.toLocaleString('en-US')} km</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                <p className="init-sources">
                  <a href="https://www.ciena.com/products/wavelogic/wavelogic-6/wavelogic-6-extreme" target="_blank" rel="noreferrer">
                    WaveLogic 6 Extreme
                  </a>
                  <span>
                    Product-page claim, separate from this plot: 50% less space and power per bit, and 1.6 Tb/s per
                    wavelength.
                  </span>
                </p>
              </>
            )}

            {pillar === 'hyper' && (
              <>
                <h3>Thirty-two times the rails, in the vendor’s comparison.</h3>
                <p className="init-lead">
                  Ciena’s Hyper-Rail post says the line system supports up to four fiber pairs per module and up to
                  128 fiber pairs per rack, and up to 32× the rack density of traditional approaches, with up to 75%
                  less power and up to 85% less space. Those are vendor claims. The grid is a count of that 32, not
                  a drawing of the chassis.
                </p>
                <div className="init-density">
                  <div>
                    <p>One, if a rack unit carried a single rail.</p>
                    <DensityCells on={1} />
                  </div>
                  <div>
                    <p>Thirty-two, the claim beside it.</p>
                    <DensityCells on={32} />
                  </div>
                </div>
                <p className="init-sources">
                  <a
                    href="https://www.ciena.com/insights/blog/2026/rls-hyper-rail-solving-the-challenges-of-multi-rail-photonics"
                    target="_blank"
                    rel="noreferrer"
                  >
                    RLS Hyper-Rail, Paulina Gomez, 17 September 2026
                  </a>
                </p>
                <ul className="init-photos">
                  {PHOTOS.map((photo) => (
                    <li key={photo.src}>
                      <figure>
                        <img src={`${BASE}${photo.src}`} alt={photo.alt} loading="lazy" />
                        <figcaption>
                          {photo.caption}{' '}
                          <a href={photo.href} target="_blank" rel="noreferrer">
                            {photo.credit}
                          </a>
                          ,{' '}
                          <a href={photo.licenseHref} target="_blank" rel="noreferrer">
                            {photo.license}
                          </a>
                          , resized.
                        </figcaption>
                      </figure>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {pillar === 'software' && (
              <>
                <h3>From the shelf, around the loop, back only after a test.</h3>
                <p className="init-lead">
                  Hover switches the loop from steady telemetry to fault isolation. A click keeps the view. Nothing
                  here is a live alarm count.
                </p>
                <div className="init-modes" role="group" aria-label="Loop mode">
                  {(
                    [
                      ['steady', 'Steady telemetry'],
                      ['fault', 'Fault isolation'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={loopPinned === id}
                      onClick={() => {
                        setLoopPinned(id);
                        setLoopPreview(null);
                      }}
                      {...hoverOpen(
                        () => setLoopPreview(id),
                        () => setLoopPreview(null),
                      )}
                    >
                      {label}
                      {loopPreview === id && loopPinned !== id ? <small> preview</small> : null}
                    </button>
                  ))}
                </div>
                <ol className={`init-loop is-${loopMode}`}>
                  {LOOP.map((step, index) => (
                    <li key={step.id} className={loopMode === 'fault' && (step.id === 'line' || step.id === 'bp' || step.id === 'emu') ? 'is-hot' : undefined}>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <a href={step.href} target="_blank" rel="noreferrer">
                          {step.name}
                        </a>
                        <p>{loopMode === 'fault' ? step.fault : step.steady}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <p className="init-loop-note" role="status">
                  {loopMode === 'fault'
                    ? 'Fault isolation: the loss of signal is named at the shelf, grouped in Blue Planet, and rehearsed in Emulation Cloud.'
                    : 'Steady telemetry: RLS and the 6500 report, Navigator NCS watches the optical layer, Blue Planet keeps the wider inventory.'}
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
