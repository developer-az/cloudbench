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
import { ExhibitLink } from './nav';
import { SectionLabel } from './SectionLabel';
import { WorkshopFlow } from './WorkshopFlow';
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
    src: 'learn/ciena-6500-rack.webp',
    alt: 'A Ciena 6500 shelf photographed in a rack',
    caption: '6500 shelf.',
    credit: 'C0pMer',
    href: 'https://commons.wikimedia.org/wiki/File:Ciena_6500.jpg',
    license: 'CC BY-SA 4.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    src: 'learn/waveserver-rack.webp',
    alt: 'A data-center rack: a router at the top and three Ciena Waveserver units below it, with yellow fiber patch cords',
    caption: 'Waveserver units in a rack.',
    credit: 'C0pMer',
    href: 'https://commons.wikimedia.org/wiki/File:Ciena_6500_alt.jpg',
    license: 'CC BY-SA 4.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    src: 'story/fiber.webp',
    alt: 'A cut-open fiber cable with bundles of hair-thin strands inside colored sleeves',
    caption: 'Inside a fiber cable.',
    credit: 'Infestor',
    href: 'https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg',
    license: 'CC BY-SA 4.0',
    licenseHref: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    src: 'story/installation.webp',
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
      <rect x="0.5" y="0.5" width={size - 1} height={size - 1} rx="10" fill="#ffffff" stroke="rgba(16,20,29,0.16)" />
      <line x1={size / 2} y1={pad} x2={size / 2} y2={size - pad} stroke="#d8dde6" />
      <line x1={pad} y1={size / 2} x2={size - pad} y2={size / 2} stroke="#d8dde6" />
      {points.map((point, index) => {
        const weight = weights?.[index] ?? 1 / points.length;
        const radius = mode.shaped ? 1.4 + (weight / maxW) * 7.2 : mode.order > 16 ? 3.1 : 6;
        return (
          <circle
            key={`${point.bits}-${point.i}-${point.q}`}
            cx={at(point.i)}
            cy={at(-point.q)}
            r={radius}
            fill={mode.shaped && weight < maxW * 0.45 ? '#c87a10' : '#1f3a68'}
          />
        );
      })}
    </svg>
  );
}

type Part = 'asic' | 'copper' | 'cage' | 'engine' | 'fiber';
const PARTS: readonly { id: Part; name: string; text: string }[] = [
  { id: 'asic', name: 'Switch ASIC', text: 'The brain of the switch. It decides where every packet goes, then hands the signal to the optics. It does the same job in both designs; the difference is what sits next to it.' },
  { id: 'copper', name: 'Copper traces', text: 'Electricity carries the signal across the board. The longer the run, the weaker the signal arrives and the more power it takes to push it through.' },
  { id: 'cage', name: 'Pluggable module', text: 'A module you can swap at the front panel. It turns electricity into light, but only after the signal has crossed the whole board.' },
  { id: 'engine', name: 'Optical engines', text: 'They turn electricity into light. On this package they sit millimetres from the chip, so the copper hop is short.' },
  { id: 'fiber', name: 'Fiber', text: 'Once the signal is light, it leaves over glass. With the engines on the package, glass takes over almost at once.' },
];

const CHIP_Y = [112, 140, 168];
/** Chip on the left, front panel on the right in both, so the only thing that changes is where copper ends and glass begins. */
const BOARD_RUNS = [
  { y: 74, copper: 'M182 112H246L284 74H470', fiber: 'M640 74H736' },
  { y: 140, copper: 'M182 140H470', fiber: 'M640 140H736' },
  { y: 206, copper: 'M182 168H246L284 206H470', fiber: 'M640 206H736' },
];
const PACKAGE_RUNS = [
  { y: 74, copper: 'M182 112L206 84', fiber: 'M250 74H736' },
  { y: 140, copper: 'M182 140H206', fiber: 'M250 140H736' },
  { y: 206, copper: 'M182 168L206 196', fiber: 'M250 206H736' },
];

function SwitchBoard({ design, part }: { design: 'pluggable' | 'package'; part: Part | null }) {
  const pluggable = design === 'pluggable';
  const runs = pluggable ? BOARD_RUNS : PACKAGE_RUNS;
  const show = (id: Part) => ({ className: 'cpo-part', 'data-part': id, 'data-dim': part !== null && part !== id ? true : undefined });
  return (
    <svg className="cpo-board" viewBox="0 0 740 330" role="img" aria-label={pluggable
      ? 'Switch chip, long copper traces, and three pluggable modules at the edge of the board.'
      : 'Switch chip with optical engines beside it on one package, and fiber crossing the rest of the board.'}>
      <rect className="cpo-pcb" x="8" y="20" width="640" height="240" rx="14" />
      <g className="cpo-vias" aria-hidden="true">
        {Array.from({ length: 19 }, (_, i) => Array.from({ length: 7 }, (_, j) => <circle key={`${i}-${j}`} cx={32 + i * 33} cy={38 + j * 34} r="1.6" />))}
      </g>
      {!pluggable && <><rect className="cpo-package" x="26" y="38" width="240" height="204" rx="12" />
        <text className="cpo-note" x="40" y="231">One package</text></>}
      <rect className="cpo-faceplate" x="632" y="20" width="18" height="240" rx="5" />

      <g {...show('fiber')}>
        {runs.map(({ y, fiber }) => <g key={y}>
          <path className="cpo-fiber-glow" d={fiber} /><path className="cpo-fiber" d={fiber} />
          <circle className="motion-dot cpo-photon" r="4"><animateMotion dur={pluggable ? '.5s' : '1.6s'} begin={`-${y / 90}s`} repeatCount="indefinite" path={fiber} /></circle>
        </g>)}
        {!pluggable && <text x="450" y="62" textAnchor="middle">Fiber</text>}
      </g>
      <g {...show('copper')}>
        {runs.map(({ y, copper }) => <g key={y}>
          {[-5, 0, 5].map((dy) => <path key={dy} className="cpo-copper" d={copper} transform={`translate(0 ${dy})`} />)}
          {pluggable && [0, 1, 2].map((n) => <circle key={n} className="motion-dot cpo-electron" r="4.5"><animateMotion dur="2.4s" begin={`-${n * .8 + y / 200}s`} repeatCount="indefinite" path={copper} /></circle>)}
        </g>)}
        {pluggable && <text x="376" y="62" textAnchor="middle">Copper</text>}
      </g>
      <g {...show('asic')}>
        <rect className="cpo-chip" x="44" y="82" width="138" height="116" rx="8" />
        <rect className="cpo-die" x="62" y="98" width="102" height="84" rx="4" />
        {CHIP_Y.map((y) => <rect key={y} className="cpo-pin" x="176" y={y - 8} width="8" height="16" rx="2" />)}
        <text x="113" y="136" textAnchor="middle">Switch</text><text x="113" y="157" textAnchor="middle">ASIC</text>
      </g>
      {pluggable ? <g {...show('cage')}>
        {runs.map(({ y }) => <g key={y}>
          <rect className="cpo-cage" x="466" y={y - 25} width="172" height="50" rx="5" />
          <rect className="cpo-module" x="478" y={y - 17} width="164" height="34" rx="4" />
          <path className="cpo-fins" d={`M580 ${y - 10}V${y + 10}M590 ${y - 10}V${y + 10}M600 ${y - 10}V${y + 10}M610 ${y - 10}V${y + 10}M620 ${y - 10}V${y + 10}`} />
          <text x="526" y={y + 5} textAnchor="middle">Module</text>
        </g>)}
      </g> : <g {...show('engine')}>
        {runs.map(({ y }) => <g key={y}>
          <rect className="cpo-module" x="206" y={y - 20} width="44" height="40" rx="5" />
          <circle className="cpo-lens" cx="228" cy={y} r="8" />
        </g>)}
        <text className="cpo-engine-name" x="282" y="118">Optical engines</text>
      </g>}

      {/* The same crossing as a measure: amber is electrical, blue is light. Positions only, no lengths are claimed. */}
      <g className="cpo-measure">
        <path className="is-copper" d={pluggable ? 'M182 290H478' : 'M182 290H206'} />
        <path className="is-fiber" d={pluggable ? 'M642 290H736' : 'M250 290H736'} />
        <text x={pluggable ? 330 : 176} y="316" textAnchor={pluggable ? 'middle' : 'end'}>electrical</text>
        <text x={pluggable ? 689 : 493} y="316" textAnchor="middle">light</text>
      </g>
    </svg>
  );
}

/**
 * The power-per-bit argument as a picture: today the signal crosses the board electrically to reach a
 * pluggable caged at the faceplate; with co-packaged optics the light engines sit beside the switch
 * silicon and only fiber travels. No trace lengths are claimed; the geometry is the claim.
 */
function NubisDiagram() {
  const [part, setPart] = useState<Part | null>(null);
  return (
    <div className="cpo night" role="group" aria-label="Two switch designs, schematic and not to scale">
      <div className="cpo-pair">
        <figure>
          <h4>Front-panel pluggable</h4>
          <SwitchBoard design="pluggable" part={part} />
          <figcaption>Electricity crosses most of the board on copper traces. The pluggable module turns it into light at the edge.</figcaption>
        </figure>
        <figure>
          <h4>Nubis CPO · on the package</h4>
          <SwitchBoard design="package" part={part} />
          <figcaption>Optical engines sit millimetres from the switch chip on the same package. Only fiber carries the signal onward.</figcaption>
        </figure>
      </div>
      <div className="cpo-parts" role="group" aria-label="Pick out one part">
        {PARTS.map(({ id, name }) => <button key={id} type="button" data-part={id} aria-pressed={part === id} onClick={() => setPart(part === id ? null : id)}>{name}</button>)}
      </div>
      <p className="cpo-text" role="status">{PARTS.find(({ id }) => id === part)?.text ?? 'Choose a part to pick it out in both designs. Schematic, not to scale.'}</p>
    </div>
  );
}

export function InitiativesAct() {
  const [pillar, setPillar] = useState<Pillar>('nubis');
  const [qam, setQam] = useState<QamMode>('16QAM');
  const [loopPinned, setLoopPinned] = useState<LoopMode>('steady');
  const pillarRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const loopMode = loopPinned;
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
          <SectionLabel id="exhibit-initiatives" className="init-chapter" />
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
            className="init-rail quiet-tabs choice-strip"
            role="tablist"
            aria-orientation="horizontal"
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
                aria-selected={pillar === item.id}
                tabIndex={pillar === item.id ? 0 : -1}
                onClick={() => setPillar(item.id)}
                onFocus={() => setPillar(item.id)}
                // Hover sticks: the last pillar hovered stays selected instead of reverting on leave.
                {...hoverOpen(() => setPillar(item.id))}
              >
                {item.title}
              </button>
            ))}
          </div>

          <div key={pillar} className="init-stage" role="tabpanel">
            {pillar === 'qam' && <WorkshopFlow label="Selected constellation" steps={[
              ['Format', qam], ['Symbol locations', points.length], ['Input to optics', 'One selected symbol'],
            ]} />}
            {pillar === 'hyper' && <WorkshopFlow label="What the lanes do" steps={[
              ['Split', 'Several optical rails'], ['Carry', 'Parallel signals'], ['Join', 'Aggregate link'],
            ]} />}
            {pillar === 'software' && <WorkshopFlow label="Control loop, not a traffic path" steps={[
              ['Read', 'Telemetry'], ['Decide', loopMode === 'fault' ? 'Isolate the fault' : 'Track network state'], ['Act', 'Control the equipment'],
            ]} />}
            {pillar === 'nubis' && (
              <>
                <h3>Inside the rack, the optics move next to the silicon.</h3>
                <p className="init-lead">
                  A faceplate pluggable spends electrical power crossing the board. Co-packaged optics put the
                  light engine on the package. That is the power-per-bit argument for rack-scale AI interconnects.
                </p>
                <NubisDiagram />
                <WorkshopFlow label="Follow the board-level signal" steps={[
                  ['Electrical', 'Switch silicon'], ['Conversion', 'Optics beside the switch'], ['Optical', 'Fiber leaves the package'],
                ]} />
                <div className="init-stats">
                  <div>
                    <p className="init-stat-figure">$270M</p>
                    <p className="init-stat-label">All-cash for Nubis Communications, closed 7 Oct 2025</p>
                  </div>
                  <div>
                    <p className="init-stat-figure">6.4 Tb/s</p>
                    <p className="init-stat-label">Full duplex, for connectivity inside and between racks</p>
                  </div>
                  <div>
                    <p className="init-stat-figure">200 Gb/s</p>
                    <p className="init-stat-label">Per lane over active copper, up to 4 metres</p>
                  </div>
                </div>
                <p className="init-sources">
                  <span>Ciena publishes no watts-per-bit figure for Nubis in these sources.</span>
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
                  Point at or tap a format. The plot is geometry. The SNR column is a textbook model. The kilometres are the
                  WaveLogic 6 planning table, and the highlight is a teaching placement — not a measured reach for
                  that constellation.
                </p>
                <div className="init-qam choice-strip" role="group" aria-label="Modulation">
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
                        Reach tradeoff. Planning model from the site’s optical data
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
                <p className="init-lead">Vendor claims, set beside the traditional baseline they claim to beat.</p>
                <div className="init-density">
                  <div className="init-density-col">
                    <p className="init-density-figure">1×</p>
                    <p>One, if a rack unit carried a single rail.</p>
                  </div>
                  <div className="init-density-col is-claim">
                    <p className="init-density-figure">32×</p>
                    <p>Thirty-two, the claim beside it.</p>
                  </div>
                </div>
                <div className="init-stats init-stats--4">
                  <div>
                    <p className="init-stat-figure">4</p>
                    <p className="init-stat-label">Fiber pairs per module, up to</p>
                  </div>
                  <div>
                    <p className="init-stat-figure">128</p>
                    <p className="init-stat-label">Fiber pairs per rack, up to</p>
                  </div>
                  <div>
                    <p className="init-stat-figure">−75%</p>
                    <p className="init-stat-label">Power, up to</p>
                  </div>
                  <div>
                    <p className="init-stat-figure">−85%</p>
                    <p className="init-stat-label">Space, up to</p>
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
                  Pointing or tapping switches the loop between steady telemetry and fault isolation — and it stays switched until
                  you point elsewhere. Nothing here is a live alarm count.
                </p>
                <div className="init-modes choice-strip" role="group" aria-label="Loop mode">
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
                      onClick={() => setLoopPinned(id)}
                      {...hoverOpen(() => setLoopPinned(id))}
                    >
                      {label}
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
        <ExhibitLink className="reference-story-link" hash="#showcase">Follow the signal into the fiber <span aria-hidden="true">→</span></ExhibitLink>
      </div>
    </section>
  );
}
