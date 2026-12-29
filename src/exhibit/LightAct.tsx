import { useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { FIBRE_MS_PER_KM } from '../lib/wire';
import { hoverOpen } from './hoverIntent';
import { ExhibitLink } from './nav';

// An example distance, not a claim about a real route.
const EXAMPLE_KM = 500;
const EXAMPLE_MS = EXAMPLE_KM * FIBRE_MS_PER_KM;

const fmtMs = (value: number) => value.toFixed(1);

const stationPhoto = (name: string) =>
  `${import.meta.env.BASE_URL}${name.replace(/\.jpg$/, '.webp')}`;

const stationKeys = ['phone', 'radio', 'metro', 'long-haul', 'edge', 'server'] as const;

export function LightAct() {
  const [pinnedStation, setPinnedStation] = useState<string>('long-haul');
  const [stationCursor, setStationCursor] = useState(() => stationKeys.indexOf('long-haul'));
  // Only the glass has a modeled propagation time; the other stages are described, not timed.
  const stations = [
      {
        id: 'phone',
        name: 'Phone',
        owner: 'You',
        img: stationPhoto('story/photo.jpg'),
        detail: 'The photo is a grid of colored dots. The phone turns it into bits.',
      },
      {
        id: 'radio',
        name: 'Radio',
        owner: 'Carrier',
        img: stationPhoto('story/installation.jpg'),
        detail: 'The bits ride radio waves to the nearest tower.',
      },
      {
        id: 'metro',
        name: 'Metro fiber',
        owner: 'Carrier',
        img: stationPhoto('learn/aerial-fibre-pole.jpg'),
        detail: 'A short run of glass carries them across town.',
      },
      {
        id: 'long-haul',
        name: 'Long haul',
        owner: 'Ciena + carrier',
        img: stationPhoto('story/fiber.jpg'),
        detail: 'The 500 km example. Light in fiber takes about 5 microseconds a kilometer.',
      },
      {
        id: 'edge',
        name: 'Cloud edge',
        owner: 'Cloud',
        img: stationPhoto('learn/waveserver-rack.jpg'),
        detail: 'The cloud’s front door reads the address and picks a server.',
      },
      {
        id: 'server',
        name: 'Server',
        owner: 'Cloud',
        img: stationPhoto('learn/ciena-6500-rack.jpg'),
        detail: 'The photo is stored on a server your friend’s phone can fetch.',
      },
    ];

  const activeStationId = pinnedStation;
  const activeStation = stations.find((station) => station.id === activeStationId) ?? stations[0]!;
  const activeIndex = stationKeys.indexOf(activeStationId as (typeof stationKeys)[number]);

  const onStationsKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const buttons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('button.lx-station'),
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index === -1) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? buttons.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  };

  return (
    <section id="exhibit-light" className="lx" aria-labelledby="page-title">
      <div className="lx-inner page-inner">

        <div className="lx-path">
          <div
            className="lx-stations"
            role="group"
            aria-label="The six pieces on the path"
            onKeyDown={onStationsKey}
          >
            <span className="lx-rail-line" aria-hidden="true" />
            {/* The tab stop follows the last station pointed at or focused. */}
            {stations.map((station, index) => (
              <button
                key={station.id}
                type="button"
                className={`lx-station${
                  station.id === activeStationId ? ' is-active' : ''
                }${index === activeIndex ? ' is-lit' : ''}`}
                aria-pressed={station.id === pinnedStation}
                tabIndex={index === stationCursor ? 0 : -1}
                onClick={() => {
                  setPinnedStation(station.id);
                  setStationCursor(index);
                }}
                onFocus={() => {
                  setPinnedStation(station.id);
                  setStationCursor(index);
                }}
                // Hover sticks: the last station pointed at stays on stage.
                {...hoverOpen(() => {
                  setPinnedStation(station.id);
                  setStationCursor(index);
                })}
              >
                <span className="lx-node" aria-hidden="true" />
                <span className="lx-name">{station.name}</span>
                <span className="lx-owner">{station.owner}</span>
                {station.id === 'long-haul' ? (
                  <span className="lx-ms">
                    {fmtMs(EXAMPLE_MS)}
                    <span className="unit-case"> ms</span>
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="lx-meter">
            <div className="lx-total">
              <span className="lx-kicker">Light in fiber, one way</span>
              <span className="lx-figure">
                {fmtMs(EXAMPLE_MS)}
                <i>ms</i>
              </span>
              <span className="lx-note">
                Propagation only: 5 microseconds a kilometer.
              </span>
              <div className="lx-total-foot">
                <p className="lx-scope">Only one-way propagation through glass is modeled here.</p>
                <ExhibitLink className="lx-atlas-link" hash="#atlas-measure-us-east-1">
                  See measured times on the map
                </ExhibitLink>
              </div>
            </div>
            <div className="lx-focus" aria-live="polite">
              <div className="lx-focus-head">
                <span className="lx-kicker">{activeStation.name}</span>
                <span className="lx-focus-owner">{activeStation.owner}</span>
              </div>
              <figure key={activeStation.id} className="lx-chip-fig">
                <img
                  className="lx-station-chip"
                  src={activeStation.img}
                  alt=""
                  width={560}
                  height={245}
                  loading="lazy"
                />
                <figcaption>{activeStation.name}</figcaption>
              </figure>
              <p className="lx-detail">{activeStation.detail}</p>
            </div>
          </div>
        </div>

        <p className="lx-caption">
          Fiber photo by{' '}
          <a href="https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg" target="_blank" rel="noreferrer">Infestor</a>,{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.
        </p>
      </div>
    </section>
  );
}
