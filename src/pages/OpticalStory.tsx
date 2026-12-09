import { cloneElement, isValidElement, useState, type ReactElement, type ReactNode } from 'react';
import vendorsJson from '../data/optical.json';
import type { OpticalVendor } from '../types';

// Bench stages map onto the four journey stops: sending, turning into light, distance, arrival.
const NODE_STOP: Record<string, number> = {
  phone: 0,
  radio: 0,
  metro: 1,
  'long-haul': 2,
  edge: 3,
  server: 3,
};

type BenchSlotProps = {
  onPreviewNode?: (id: string | null) => void;
  onSelectNode?: (id: string) => void;
};

const STOPS = [
  {
    label: 'Send',
    title: 'You send a photo.',
    text: 'Your phone turns the picture into bits: a long string of tiny yes-or-no answers. The picture might start on Wi-Fi, but much of its trip can happen inside glass.',
  },
  {
    label: 'Turn into light',
    title: 'A laser carries the bits.',
    text: 'At the network, a box called a transponder turns those bits into changes in laser light. Several colors of light can share one fiber, like lanes on a road.',
  },
  {
    label: 'Cross the distance',
    title: 'Light travels through glass.',
    text: 'The glass strand is called optical fiber. Light gets weaker along the way. An amplifier boosts it. On some long trips, a regenerator reads the bits and sends them out again as a fresh signal.',
  },
  {
    label: 'Arrive',
    title: 'The photo comes back.',
    text: 'A receiver turns the light back into bits. They can travel on to your friend’s phone, where they become the picture you sent.',
  },
];

const SIGNAL = [
  { name: 'Phone', line: 'You take a photo.' },
  { name: 'Radio', line: 'It leaves by radio.' },
  { name: 'Laser', line: 'A laser writes it on light.' },
  { name: 'Glass', line: 'The light crosses the country.' },
  { name: 'Cloud', line: 'It lands in a data center.' },
];

const PHOTO = `${import.meta.env.BASE_URL}story/photo.jpg`;

const CIENA_SOURCE = (vendorsJson as OpticalVendor[]).find((vendor) => vendor.id === 'ciena')!.source;

function SignalIcon({ stage }: { stage: number }) {
  const common = {
    className: 'signal-icon',
    viewBox: '0 0 28 28',
    width: 28,
    height: 28,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (stage === 0) {
    return (
      <svg {...common}>
        <rect x="8" y="4" width="12" height="20" rx="2.5" />
        <path d="M11.5 7.5h5" />
        <circle cx="14" cy="20" r="1" />
      </svg>
    );
  }
  if (stage === 1) {
    return (
      <svg {...common}>
        <circle cx="8" cy="19" r="1.8" fill="currentColor" stroke="none" />
        <path d="M12 14.5a7 7 0 0 1 0 9" />
        <path d="M15.5 11a11 11 0 0 1 0 16" />
      </svg>
    );
  }
  if (stage === 2) {
    return (
      <svg {...common}>
        <rect x="4" y="11" width="9" height="6" rx="1" />
        <path d="M13 14h10" />
        <path d="M20 11l3 3-3 3" />
      </svg>
    );
  }
  if (stage === 3) {
    return (
      <svg {...common}>
        <circle cx="12" cy="14" r="8" />
        <circle cx="12" cy="14" r="3.5" />
        <path d="M20 14c3 0 4 2 4 5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="7" y="4" width="14" height="20" rx="1.5" />
      <path d="M7 10h14M7 15h14M7 20h14" />
      <path d="M10 7h2M10 12h2M10 17h2" />
    </svg>
  );
}

export function OpticalStory({ bench }: { bench: ReactNode }) {
  // activeStop is the committed stop; previewStop follows hover/focus and falls back to it.
  const [activeStop, setActiveStop] = useState(0);
  const [previewStop, setPreviewStop] = useState<number | null>(null);
  const shownStop = previewStop ?? activeStop;
  // The bench arrives as a built element from the page; it only needs the preview and select callbacks.
  const benchSlot =
    bench && isValidElement<BenchSlotProps>(bench)
      ? cloneElement(bench as ReactElement<BenchSlotProps>, {
          onPreviewNode: (id) => setPreviewStop(id ? NODE_STOP[id] ?? null : null),
          onSelectNode: (id) => {
            const stop = NODE_STOP[id];
            if (stop != null) {
              setActiveStop(stop);
              setPreviewStop(null);
            }
          },
        })
      : bench;

  return (
    <>
      <header className="story-hero">
        <div className="story-hero-copy">
          <p className="story-eyebrow">Optical · in plain words</p>
          <h1 aria-label="How a photo becomes light">How a photo becomes light</h1>
          <p className="story-lede">
            You take a picture. It leaves your phone, turns into light, and crosses the country
            through glass. Here is that trip, and what it costs.
          </p>
          <ul className="story-facts">
            <li>
              <a href={CIENA_SOURCE} rel="noreferrer"><strong>1.6 Tb/s</strong></a>
              {' '}— one colour, short metro spans
            </li>
            <li><strong>≈5 µs</strong> — one kilometre of glass</li>
            <li><strong>≈200,000 km/s</strong> — light in fiber</li>
          </ul>
          <p className="story-facts-note">Approximate: light in silica travels at about two-thirds of its speed in a vacuum.</p>
        </div>
        <figure className="show-stage story-hero-figure">
          <span className="show-spot" aria-hidden="true" />
          <div className="show-stage-inner">
            <div className="show-object">
              <img src={PHOTO} width="720" height="480" alt="" fetchPriority="high" />
            </div>
            <span className="show-plinth" aria-hidden="true" />
          </div>
          <figcaption>A photo, before it becomes light.</figcaption>
        </figure>
      </header>

      {benchSlot}

      <ol className="signal-strip" aria-label="The five stages of one photo">
        {SIGNAL.map((stage, index) => (
          <li key={stage.name}>
            <SignalIcon stage={index} />
            <strong>{stage.name}</strong>
            <span>{stage.line}</span>
          </li>
        ))}
      </ol>

      <nav className="story-rail" aria-label="Optical guide chapters">
        <a href="#journey"><span>01</span> The trip</a>
        <a href="#bench"><span>02</span> Bench</a>
        <a href="#route"><span>03</span> What it costs</a>
        <a href="#vendors"><span>04</span> Vendors</a>
        <a href="#ciena"><span>05</span> Inside Ciena</a>
        <a href="#developments"><span>06</span> News</a>
        <a href="#maryland-dc"><span>07</span> Maryland</a>
      </nav>

      <section className="story-journey" id="journey" aria-labelledby="journey-title">
        <h2 id="journey-title">From phone to fiber</h2>
        <div className="story-stage-art" data-stop={shownStop} aria-hidden="true">
          <div className="story-device story-sender">
            <img src={PHOTO} alt="" width="720" height="480" loading="lazy" />
          </div>
          <div className="story-link">
            <span className="story-transponder">Bits → light</span>
            {[0, 1, 2, 3, 4].map((lane) => (
              <span key={lane}><i /></span>
            ))}
            <span className="story-amp">Amp</span>
          </div>
          <div className="story-device story-receiver">
            <img src={PHOTO} alt="" width="720" height="480" loading="lazy" />
          </div>
        </div>

        <ol className="journey-cards">
          {STOPS.map((item, index) => (
            <li key={item.label}>
              <button
                type="button"
                className={`journey-select${index === shownStop ? ' is-active' : ''}`}
                aria-pressed={index === activeStop}
                onMouseEnter={() => setPreviewStop(index)}
                onMouseLeave={() => setPreviewStop(null)}
                onFocus={() => setPreviewStop(index)}
                onBlur={() => setPreviewStop(null)}
                onClick={() => {
                  setActiveStop(index);
                  setPreviewStop(null);
                }}
              >
                <span className="journey-card-label">{`0${index + 1} · ${item.label}`}</span>
                <span className="journey-card-title">{item.title}</span>
                <span className="journey-card-copy">{item.text}</span>
              </button>
            </li>
          ))}
        </ol>

        <p className="story-credit">Sample photo: <a href="https://unsplash.com/photos/X0OoHrPvgXE">Luca Zanon / Unsplash</a>.</p>
      </section>

      <section className="story-physical" aria-labelledby="physical-title">
        <header className="story-section-head">
          <h2 id="physical-title">What the light travels through</h2>
          <p>Many glass strands can fit inside one cable. Crews pull that cable through pipes under streets to connect buildings.</p>
        </header>
        <div className="story-photos">
          <figure>
            <img src={`${import.meta.env.BASE_URL}story/fiber.jpg`} width="960" height="248" loading="lazy"
              alt="A cut-open fiber cable with bundles of hair-thin strands inside colored sleeves" />
            <figcaption>
              <strong>Inside a fiber cable.</strong> The colored sleeves group strands so crews can tell them apart.
              {' '}<a href="https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg">Photo by Infestor</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).
            </figcaption>
          </figure>
          <figure>
            <img src={`${import.meta.env.BASE_URL}story/installation.jpg`} width="960" height="637" loading="lazy"
              alt="Workers feed a coil of fiber cable into a manhole on a Manhattan street at night" />
            <figcaption>
              <strong>Putting fiber under a street.</strong> An installation crew at work in Manhattan.
              {' '}<a href="https://commons.wikimedia.org/wiki/File:Stealth_Fiber_Crew_installing_fiber_cable_underneath_the_streets_of_Manhattan.jpg">Photo by Stealth Communications</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>).
            </figcaption>
          </figure>
        </div>
      </section>
    </>
  );
}
