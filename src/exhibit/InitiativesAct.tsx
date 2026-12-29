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
import { actChapterLabel } from './router';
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
      <rect x="0.5" y="0.5" width={size - 1} height={size - 1} rx="10" fill="#fffdf9" stroke="rgba(20,17,13,0.16)" />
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

/**
 * The power-per-bit argument as a picture: today the signal crosses the board electrically to reach a
 * pluggable caged at the faceplate; with co-packaged optics the light engines sit beside the switch
 * silicon and only fiber travels. No trace lengths are claimed — the geometry is the claim.
 */
function NubisDiagram() {
  const mono = 'IBM Plex Mono, ui-monospace, monospace';
  const halo = { paintOrder: 'stroke', stroke: '#f3f0e9', strokeWidth: 4, strokeLinejoin: 'round' } as const;
  return (
    <>
    <p className="init-diagram-hint">Scroll the schematic to compare both switch designs.</p>
    <div className="init-diagram-wrap" role="region" aria-label="Two switch designs" tabIndex={0}>
    <svg
      className="init-diagram"
      viewBox="0 0 940 318"
      role="img"
      aria-label="Two ways to get light out of a switch. Left: electricity travels a long trace across the circuit board to a pluggable module caged at the front panel, where it becomes light. Right: optical engines sit on the same package as the switch chip, millimetres away, and only fiber leaves. Schematic, not to scale."
    >
      <defs>
        {/* The long copper run fades left to right: signal weakens with distance, which is the power problem. */}
        <linearGradient id="initatt" gradientUnits="userSpaceOnUse" x1="182" y1="0" x2="314" y2="0">
          <stop offset="0" stopColor="#b8782c" />
          <stop offset="0.55" stopColor="#d9a45c" />
          <stop offset="1" stopColor="#ecd3a8" />
        </linearGradient>
      </defs>
      <text x="16" y="30" fontFamily={mono} fontSize="12" letterSpacing="0.14em" fill="#6e675c">
        FRONT-PANEL PLUGGABLE
      </text>
      <text x="524" y="30" fontFamily={mono} fontSize="12" letterSpacing="0.14em" fill="#b8782c">
        NUBIS CPO · ON THE PACKAGE
      </text>

      {/* Left board: a circuit board, silicon to faceplate cages */}
      <rect x="16" y="48" width="400" height="204" rx="14" fill="#eef0e7" stroke="rgba(20,17,13,0.18)" strokeWidth="1.5" />
      <path d="M40 222 H150 V198 H300" fill="none" stroke="rgba(63,127,116,0.28)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M60 78 H200 V98 H330" fill="none" stroke="rgba(63,127,116,0.28)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {Array.from({ length: 13 }, (_, i) => 40 + i * 30).map((x) => (
        <g key={x}>
          {Array.from({ length: 7 }, (_, j) => 66 + j * 28).map((y) => (
            <circle key={y} cx={x} cy={y} r="1.7" fill="rgba(11,53,88,0.13)" />
          ))}
        </g>
      ))}
      <rect x="48" y="96" width="136" height="100" fill="none" stroke="rgba(20,17,13,0.22)" strokeWidth="1" strokeDasharray="4 3" />
      <rect x="306" y="88" width="86" height="150" fill="none" stroke="rgba(20,17,13,0.22)" strokeWidth="1" strokeDasharray="4 3" />
      {[
        [30, 62],
        [368, 62],
        [30, 238],
        [368, 238],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4" fill="#f3f0e9" stroke="rgba(20,17,13,0.35)" strokeWidth="1.2" />
      ))}

      {/* Faceplate with cage slots */}
      <rect x="380" y="48" width="36" height="204" rx="10" fill="#0b3558" />
      <rect x="389" y="101" width="18" height="20" rx="3" fill="#082a46" />
      <rect x="389" y="175" width="18" height="20" rx="3" fill="#082a46" />

      {/* Cages with modules plugged in, fibers leaving at the edge */}
      <g className="part">
        <title>Pluggable cage — a module you can swap at the front panel. It turns electricity into light, but only after the signal has crossed the whole board.</title>
        <rect x="314" y="94" width="66" height="34" rx="5" fill="rgba(11,53,88,0.07)" stroke="#0b3558" strokeWidth="1.5" />
        <rect x="340" y="101" width="34" height="20" rx="3" fill="#b8782c" />
        <rect x="340" y="109" width="34" height="3" fill="rgba(0,0,0,0.18)" />
        <rect x="374" y="106" width="9" height="10" rx="2" fill="#2f6a61" />
        <path d="M383 111 C396 104 406 108 416 105" fill="none" stroke="#3f7f74" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="314" y="168" width="66" height="34" rx="5" fill="rgba(11,53,88,0.07)" stroke="#0b3558" strokeWidth="1.5" />
        <rect x="340" y="175" width="34" height="20" rx="3" fill="#b8782c" />
        <rect x="340" y="183" width="34" height="3" fill="rgba(0,0,0,0.18)" />
        <rect x="374" y="180" width="9" height="10" rx="2" fill="#2f6a61" />
        <path d="M383 185 C396 178 406 182 416 179" fill="none" stroke="#3f7f74" strokeWidth="2.5" strokeLinecap="round" />
        <circle className="motion-dot" r="2.4" fill="#2fae97">
          <animateMotion dur="1.1s" repeatCount="indefinite" path="M383 111 C396 104 406 108 416 105" />
        </circle>
        <circle className="motion-dot" r="2.4" fill="#2fae97">
          <animateMotion dur="1.1s" begin="-0.55s" repeatCount="indefinite" path="M383 185 C396 178 406 182 416 179" />
        </circle>
      </g>
      <text x="347" y="80" textAnchor="middle" fontFamily={mono} fontSize="11" fill="#6e675c" {...halo}>
        pluggable cage
      </text>
      <text x="372" y="132" textAnchor="end" fontFamily={mono} fontSize="9.5" fill="#3f7f74" {...halo}>
        light leaves here
      </text>

      {/* The long electrical crossing: a bundle of copper traces */}
      <g className="part">
        <title>Copper traces — electricity carries the signal across the board. The longer the run, the weaker the signal arrives and the more power it takes to shout it.</title>
        <path d="M182 132 H238 V105 H314" fill="none" stroke="url(#initatt)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
        <path d="M182 140 H246 V111 H314" fill="none" stroke="url(#initatt)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M182 148 H254 V117 H314" fill="none" stroke="url(#initatt)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.55" />
        <path d="M182 176 H230 V185 H314" fill="none" stroke="url(#initatt)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
        <circle cx="214" cy="140" r="3" fill="#b8782c" />
        <circle cx="246" cy="126" r="3" fill="#b8782c" />
        <circle cx="280" cy="111" r="3" fill="#b8782c" />
        <circle cx="262" cy="185" r="2.5" fill="#b8782c" opacity="0.6" />
        <circle className="motion-dot" r="3" fill="#b8782c">
          <animateMotion dur="2.2s" repeatCount="indefinite" path="M182 140 H246 V111 H314" />
        </circle>
        <circle className="motion-dot" r="3" fill="#b8782c">
          <animateMotion dur="2.2s" begin="-0.73s" repeatCount="indefinite" path="M182 140 H246 V111 H314" />
        </circle>
        <circle className="motion-dot" r="3" fill="#b8782c">
          <animateMotion dur="2.2s" begin="-1.47s" repeatCount="indefinite" path="M182 140 H246 V111 H314" />
        </circle>
        <circle className="motion-dot" r="2.6" fill="#b8782c" opacity="0.6">
          <animateMotion dur="2.2s" begin="-1.1s" repeatCount="indefinite" path="M182 132 H238 V105 H314" />
        </circle>
      </g>
      <text x="240" y="200" textAnchor="middle" fontFamily={mono} fontSize="11.5" fontWeight="600" fill="#8a5a1e" {...halo}>
        long electrical trace
      </text>
      <text x="240" y="214" textAnchor="middle" fontFamily={mono} fontSize="9.5" fill="#6e675c" {...halo}>
        electricity, all the way across
      </text>
      <path d="M182 232 H314" stroke="#6e675c" strokeWidth="1.5" />
      <path d="M182 228 V236 M314 228 V236" stroke="#6e675c" strokeWidth="1.5" />
      <text x="248" y="246" textAnchor="middle" fontFamily={mono} fontSize="9" fill="#6e675c">
        most of the board width
      </text>

      {/* The chip itself */}
      <g className="part">
        <title>Switch ASIC — the brain of the switch. It decides where every packet goes, then hands the signal to the optics.</title>
        <rect x="56" y="104" width="118" height="84" rx="6" fill="#0b3558" stroke="#082a46" strokeWidth="1.5" />
        <rect x="68" y="116" width="94" height="60" rx="4" fill="none" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
        {Array.from({ length: 4 }, (_, i) => 118 + i * 16).map((y) => (
          <rect key={y} x="174" y={y} width="8" height="5" fill="rgba(188,211,232,0.6)" />
        ))}
        <text x="115" y="142" textAnchor="middle" fontSize="14.5" fontWeight="700" fill="#ffffff">
          Switch ASIC
        </text>
        <text x="115" y="161" textAnchor="middle" fontFamily={mono} fontSize="10.5" fill="#bcd3e8">
          the brain
        </text>
        <text x="115" y="175" textAnchor="middle" fontSize="9.5" fill="#8fb0cc">
          routes the packets
        </text>
      </g>
      <text x="16" y="280" fontSize="13.5" fill="#4a443a">
        Electricity walks the whole board,
      </text>
      <text x="16" y="298" fontSize="13.5" fill="#4a443a">
        then turns into light at the edge.
      </text>

      <text x="470" y="162" textAnchor="middle" fontSize="26" fill="#b8782c" aria-hidden="true">
        →
      </text>

      {/* Right board: engines on the package beside the die */}
      <rect x="524" y="48" width="400" height="204" rx="14" fill="#fffdf9" stroke="rgba(20,17,13,0.18)" strokeWidth="1.5" />
      <rect x="596" y="70" width="240" height="158" rx="12" fill="#f1e7d3" stroke="rgba(184,120,44,0.5)" strokeWidth="1.5" />
      <rect x="618" y="88" width="196" height="122" rx="8" fill="#fffdf9" stroke="rgba(11,53,88,0.18)" strokeWidth="1" />
      <path d="M630 100 H656 V118" fill="none" stroke="rgba(184,120,44,0.45)" strokeWidth="1.5" />
      <path d="M802 100 H776 V114" fill="none" stroke="rgba(184,120,44,0.45)" strokeWidth="1.5" />
      <path d="M630 204 H664 V184" fill="none" stroke="rgba(184,120,44,0.45)" strokeWidth="1.5" />
      <path d="M802 204 H782 V168" fill="none" stroke="rgba(184,120,44,0.45)" strokeWidth="1.5" />
      {Array.from({ length: 9 }, (_, i) => 632 + i * 22).map((x) => (
        <circle key={x} cx={x} cy="219" r="3" fill="rgba(184,120,44,0.55)" />
      ))}

      {/* Die and the short hops to its engines */}
      <g className="part">
        <title>Switch ASIC — the same brain, the same job. The difference is what sits next to it.</title>
        <rect x="672" y="126" width="96" height="56" rx="7" fill="#0b3558" />
        <text x="720" y="151" textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#ffffff">
          Switch ASIC
        </text>
        <text x="720" y="167" textAnchor="middle" fontFamily={mono} fontSize="9.5" fill="#bcd3e8">
          the brain
        </text>
      </g>
      <g className="part">
        <title>Optical engines — tiny lasers and detectors that turn electricity into light. On this package they sit millimetres from the chip, so the copper hop is short and cheap.</title>
        <line x1="720" y1="116" x2="720" y2="126" stroke="#b8782c" strokeWidth="4" strokeLinecap="round" />
        <line x1="768" y1="154" x2="782" y2="154" stroke="#b8782c" strokeWidth="4" strokeLinecap="round" />
        <line x1="720" y1="182" x2="720" y2="188" stroke="#b8782c" strokeWidth="4" strokeLinecap="round" />
        <rect x="709" y="94" width="22" height="22" rx="5" fill="#b8782c" stroke="#96631f" strokeWidth="1" />
        <rect x="713" y="98" width="14" height="14" rx="3" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
        <circle cx="720" cy="105" r="2" fill="#7c4d16" />
        <rect x="782" y="143" width="22" height="22" rx="5" fill="#b8782c" stroke="#96631f" strokeWidth="1" />
        <rect x="786" y="147" width="14" height="14" rx="3" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
        <circle cx="793" cy="154" r="2" fill="#7c4d16" />
        <rect x="709" y="188" width="22" height="22" rx="5" fill="#b8782c" stroke="#96631f" strokeWidth="1" />
        <rect x="713" y="192" width="14" height="14" rx="3" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="1" />
        <circle cx="720" cy="199" r="2" fill="#7c4d16" />

        {/* Fiber ports on the engines, light away */}
        <rect x="729" y="99" width="11" height="10" rx="2" fill="#2f6a61" />
        <rect x="729" y="99" width="11" height="3" rx="1.5" fill="rgba(0,0,0,0.25)" />
        <path d="M738 104 C800 88 860 96 918 86" fill="none" stroke="#3f7f74" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="802" y="149" width="11" height="10" rx="2" fill="#2f6a61" />
        <rect x="802" y="149" width="11" height="3" rx="1.5" fill="rgba(0,0,0,0.25)" />
        <path d="M811 154 C850 149 885 157 918 151" fill="none" stroke="#3f7f74" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="729" y="194" width="11" height="10" rx="2" fill="#2f6a61" />
        <rect x="729" y="194" width="11" height="3" rx="1.5" fill="rgba(0,0,0,0.25)" />
        <path d="M738 199 C800 213 860 203 918 211" fill="none" stroke="#3f7f74" strokeWidth="2.5" strokeLinecap="round" />
        <circle className="motion-dot" r="2.6" fill="#2fae97">
          <animateMotion dur="2.6s" repeatCount="indefinite" path="M738 104 C800 88 860 96 918 86" />
        </circle>
        <circle className="motion-dot" r="2.6" fill="#2fae97">
          <animateMotion dur="2.6s" begin="-1.3s" repeatCount="indefinite" path="M738 104 C800 88 860 96 918 86" />
        </circle>
        <circle className="motion-dot" r="2.6" fill="#2fae97">
          <animateMotion dur="2.2s" begin="-0.6s" repeatCount="indefinite" path="M811 154 C850 149 885 157 918 151" />
        </circle>
        <circle className="motion-dot" r="2.6" fill="#2fae97">
          <animateMotion dur="2.2s" begin="-1.7s" repeatCount="indefinite" path="M811 154 C850 149 885 157 918 151" />
        </circle>
        <circle className="motion-dot" r="2.6" fill="#2fae97">
          <animateMotion dur="2.6s" begin="-0.9s" repeatCount="indefinite" path="M738 199 C800 213 860 203 918 211" />
        </circle>
        <circle className="motion-dot" r="2.6" fill="#2fae97">
          <animateMotion dur="2.6s" begin="-2.2s" repeatCount="indefinite" path="M738 199 C800 213 860 203 918 211" />
        </circle>
      </g>
      <text x="720" y="60" textAnchor="middle" fontFamily={mono} fontSize="11.5" fontWeight="600" fill="#8a5a1e" {...halo}>
        optical engines beside the die
      </text>
      <text x="720" y="243" textAnchor="middle" fontFamily={mono} fontSize="9.5" fill="#8a5a1e" {...halo}>
        electrical hop: millimetres — same package
      </text>
      <text x="918" y="234" textAnchor="end" fontFamily={mono} fontSize="11" fill="#3f7f74" {...halo}>
        fiber out
      </text>
      <text x="524" y="280" fontSize="13.5" fill="#4a443a">
        Light starts right beside the chip —
      </text>
      <text x="524" y="298" fontSize="13.5" fill="#4a443a">
        the copper hop is millimetres.
      </text>
    </svg>
    </div>
    </>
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
          <p className="init-chapter">{actChapterLabel('exhibit-initiatives')}</p>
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
            {pillar === 'nubis' && (
              <>
                <h3>Inside the rack, the optics move next to the silicon.</h3>
                <p className="init-lead">
                  A faceplate pluggable spends electrical power crossing the board. Co-packaged optics put the
                  light engine on the package — the power-per-bit argument for rack-scale AI interconnects.
                </p>
                <NubisDiagram />
                <div className="init-stats">
                  <div>
                    <p className="init-stat-figure">$270M</p>
                    <p className="init-stat-label">All-cash for Nubis Communications — closed 7 Oct 2025</p>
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
                  Hover a format. The plot is geometry. The SNR column is a textbook model. The kilometres are the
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
                  Hover switches the loop between steady telemetry and fault isolation — and it stays switched until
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
