import { useMemo, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import { BENCH_CITIES, BENCH_ORIGIN_ID, benchRoutes } from '../lib/bench';
import type { BenchCity } from '../lib/bench';
import { formatCents } from '../lib/money';
import { FIBRE_MS_PER_KM } from '../lib/wire';
import type { OpticalVendor } from '../types';
import { hoverOpen } from './hoverIntent';
import { ExhibitLink } from './nav';
import { ModelCell } from './ModelCell';
import { WorkshopFlow } from './WorkshopFlow';
import { SectionLabel } from './SectionLabel';
import { useAnimatedNumber } from './useAnimatedNumber';

// The current Optical view prices the route at 3.2 Tb/s; reusing it keeps every exhibit figure identical.
const CAPACITY_GBPS = 3200;
const FIBER = `${import.meta.env.BASE_URL}story/fiber.jpg`;
const FIBER_WEBP = `${import.meta.env.BASE_URL}story/fiber.webp`;
const stationPhoto = (name: string) =>
  `${import.meta.env.BASE_URL}${name.replace(/\.jpg$/, '.webp')}`;

// With nothing loaded, the long-haul stage shows this example distance, not a claim about a city.
const EXAMPLE_KM = 500;
const EXAMPLE_MS = EXAMPLE_KM * FIBRE_MS_PER_KM;

const fmtMs = (value: number) => value.toFixed(1);

const mapX = (lon: number) => ((lon + 125) / 59) * 1000;
const mapY = (lat: number) => ((50 - lat) / 26) * 520;
const position = (city: BenchCity) => ({
  left: `${((city.lon + 125) / 59) * 100}%`,
  top: `${((50 - city.lat) / 26) * 100}%`,
});

const stationKeys = ['phone', 'radio', 'metro', 'long-haul', 'edge', 'server'] as const;

export function LightAct({ vendors }: { vendors: OpticalVendor[] }) {
  const [pinnedStation, setPinnedStation] = useState<string>('long-haul');
  const [stationCursor, setStationCursor] = useState(() => stationKeys.indexOf('long-haul'));
  const [pinnedCity, setPinnedCity] = useState<string | null>(null);

  const routes = useMemo(() => benchRoutes(vendors, CAPACITY_GBPS, 50), [vendors]);
  const origin = BENCH_CITIES.find((city) => city.id === BENCH_ORIGIN_ID)!;
  const loadedRoute = pinnedCity ? routes.find((route) => route.city.id === pinnedCity) ?? null : null;
  const longHaulMs = loadedRoute ? loadedRoute.latencyMs : EXAMPLE_MS;
  const longHaulKm = loadedRoute ? loadedRoute.distanceKm : EXAMPLE_KM;

  // Only the glass has a modelled propagation time; the other stages are described, not timed.
  const stations = useMemo(
    () => [
      {
        id: 'phone',
        name: 'Phone',
        owner: 'You',
        img: stationPhoto('story/photo.jpg'),
        detail: 'The photo is a grid of coloured dots. The phone turns it into bits.',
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
        ms: longHaulMs,
        detail: loadedRoute
          ? `One laser, one colour, ${longHaulKm.toLocaleString('en-US')} km of glass. Light in fibre takes about 5 microseconds a kilometre.`
          : 'The 500 km example. Light in fibre takes about 5 microseconds a kilometre.',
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
    ],
    [longHaulMs, longHaulKm, loadedRoute],
  );

  const activeStationId = pinnedStation;
  const activeStation = stations.find((station) => station.id === activeStationId) ?? stations[0]!;
  const activeIndex = stationKeys.indexOf(activeStationId as (typeof stationKeys)[number]);

  const activeCityId = pinnedCity ?? routes[0]!.city.id;
  const activeRoute = routes.find((route) => route.city.id === activeCityId) ?? routes[0]!;
  const animatedMs = useAnimatedNumber(longHaulMs);
  const animatedKm = useAnimatedNumber(activeRoute.distanceKm);
  const animatedCents = useAnimatedNumber(activeRoute.monthlyCents);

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

  const pickCity = (route: (typeof routes)[number]) => {
    setPinnedCity(route.city.id);
  };

  return (
    <section id="exhibit-light" className="lx" aria-labelledby="lx-title">
      <div className="lx-inner">
        <header className="lx-head">
          <div className="lx-mast">
            <SectionLabel id="exhibit-light" className="lx-chapter" />
            <h2 id="lx-title" tabIndex={-1}>The path</h2>
          </div>
          <p className="lx-deck">
            Six pieces carry one photo. Only the glass carries a modelled time; the rest are
            described, not timed.
          </p>
        </header>

        <div className="lx-path">
          <div
            className="lx-stations"
            role="group"
            aria-label="The six pieces on the path"
            onKeyDown={onStationsKey}
          >
            <span className="lx-rail-line" aria-hidden="true" />
            {/* The tab stop follows the last station chosen or focused. */}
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
              >
                <span className="lx-node" aria-hidden="true" />
                <span className="lx-name">{station.name}</span>
                <span className="lx-owner">{station.owner}</span>
                {station.id === 'long-haul' ? (
                  <span className="lx-ms">
                    {fmtMs(animatedMs)}
                    <span className="unit-case"> ms</span>
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <WorkshopFlow lit={1} label={`Photo path · stop ${activeIndex + 1} of ${stations.length}`} steps={[
            ['Previous', stations[activeIndex - 1]?.name ?? 'Photo starts here'],
            ['Selected stop', activeStation.name],
            ['Next', stations[activeIndex + 1]?.name ?? 'Photo arrives here'],
          ]} />
          <div className="lx-meter">
            <div className="lx-total">
              <span className="lx-kicker">Light in fibre, one way</span>
              <span className="lx-figure">
                {fmtMs(animatedMs)}
                <i>ms</i>
              </span>
              <span className="lx-note">
                Propagation only: 5 microseconds a kilometre.
              </span>
              <div className="lx-total-foot">
                <p className="lx-scope">Only one-way propagation through glass is modelled here.</p>
                <ExhibitLink className="lx-atlas-link" hash="#atlas-measure-us-east-1">
                  See the measured handshakes in Atlas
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
              {activeStation.id === 'long-haul' && <p className="lx-detail">The photo shows a whole cable. <ExhibitLink hash="#fiber-3d">See one of its fibers in 3D <span aria-hidden="true">↓</span></ExhibitLink></p>}
            </div>
          </div>
        </div>

        <section id="fiber-3d" className="notebook-cell fiber-cell night" aria-labelledby="fiber-3d-title">
          <div className="notebook-input">
            <p className="notebook-prompt">Try it</p>
            <h3 id="fiber-3d-title" tabIndex={-1}>Look inside one optical fiber</h3>
            <p>A cable holds many of these. Turn the fiber to see the three layers, or choose Cross-section to look down its center. Show the light to see where the signal comes out.</p>
          </div>
          <figure className="cable">
            <div className="cable-photo">
              <img src={FIBER_WEBP} alt="A cut cable. Colored sleeves come out of a black jacket, and the green one is peeled back to show the thin glass fibers packed inside it." width={960} height={248} loading="lazy" decoding="async" />
              <svg viewBox="0 0 960 248" aria-hidden="true">
                <path d="M62 214V196M560 20V54M784 20V52M921 20V34" />
                <ellipse className="is-one" cx="921" cy="62" rx="24" ry="28" />
              </svg>
              {[['1', 'Cable', 6.5, 90], ['2', 'One sleeve', 58.3, 9], ['3', 'Its fibers', 81.7, 9], ['4', 'One fiber', 94, 9]].map(([n, name, x, y]) =>
                <b key={n} data-n={n} style={{ left: `${x}%`, top: `${y}%` }} aria-hidden="true"><i>{n}</i> {name}</b>)}
            </div>
            <ol>
              <li><strong>The cable</strong><span>Everything inside the black jacket.</span></li>
              <li><strong>One sleeve</strong><span>A single colored tube. The green one is peeled back here.</span></li>
              <li><strong>Its fibers</strong><span>Each sleeve is packed with hair-thin glass fibers.</span></li>
              <li data-model><strong>One fiber</strong><span>Just one of those. This is the 3D model below.</span></li>
            </ol>
            <figcaption>Photo by <a href="https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg" target="_blank" rel="noreferrer">Infestor</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a></figcaption>
          </figure>
          <ModelCell model={{ kind: 'fiber' }} notes={<>
            <strong>One fiber, cut away in 3D</strong>
            <span>This is a single strand, not the cable or a sleeve. The outer coating protects the glass. The cladding surrounds the core that guides light. Layer sizes are exaggerated for teaching.</span>
          </>} />
        </section>
        <div className="lx-distance">
          <header className="lx-distance-head">
            <h3>Where the distance goes</h3>
            <p>
              Every city is priced from Ashburn, Virginia. Choose one to load its distance and its
              monthly cost.
            </p>
          </header>

          <div className="lx-map-case">
            <div className="lx-map" role="group" aria-label="Schematic routes from Ashburn">
              <span className="lx-map-coord lx-map-coord--tl">37° N · 123° W</span>
              <span className="lx-map-coord lx-map-coord--bl">Schematic · straight-line km</span>
              <svg className="lx-map-art" viewBox="0 0 1000 520" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <defs>
                  <pattern id="lx-grid" width="62.5" height="52" patternUnits="userSpaceOnUse">
                    <path className="lx-grid-line" d="M62.5 0H0V52" fill="none" />
                  </pattern>
                </defs>
                <rect width="1000" height="520" fill="url(#lx-grid)" />
                {routes.map((route) => (
                  <line
                    key={route.city.id}
                    className={`lx-route${activeCityId === route.city.id ? ' is-active' : ''}`}
                    x1={mapX(origin.lon)}
                    y1={mapY(origin.lat)}
                    x2={mapX(route.city.lon)}
                    y2={mapY(route.city.lat)}
                  />
                ))}
                <circle className="lx-origin-ring" cx={mapX(origin.lon)} cy={mapY(origin.lat)} r="15" />
                <circle className="lx-origin-dot" cx={mapX(origin.lon)} cy={mapY(origin.lat)} r="5" />
              </svg>

              <span className="lx-origin-label" style={position(origin)}>
                Ashburn<span className="lx-origin-suffix"> · origin</span>
              </span>

              {routes.map((route) => (
                <button
                  key={route.city.id}
                  type="button"
                  className={`lx-city lx-city--${route.city.id}${
                    activeCityId === route.city.id ? ' is-active' : ''
                  }`}
                  style={position(route.city)}
                  aria-label={`${route.city.name}, ${route.city.state}: ${route.distanceKm} kilometres, ${formatCents(route.monthlyCents)} per month. Load this distance.`}
                  {...hoverOpen(() => pickCity(route))}
                  onFocus={() => pickCity(route)}
                  onClick={() => pickCity(route)}
                >
                  <span className="lx-city-dot" aria-hidden="true" />
                  <span className="lx-city-name" aria-hidden="true">
                    {route.city.name}
                  </span>
                </button>
              ))}
            </div>

            <div className="lx-city-readout" aria-live="polite">
              <span className="lx-kicker">
                {activeRoute.city.name}, {activeRoute.city.state}
              </span>
              <span className="lx-figure lx-figure--city">
                {Math.round(animatedKm).toLocaleString('en-US')}
                <i>km</i>
              </span>
              <span className="lx-price">
                {formatCents(Math.round(animatedCents))}
                <i>/mo</i>
              </span>
              <span className="lx-city-meta">
                {activeRoute.vendorName} · {activeRoute.platform} · {activeRoute.wavelengths}{' '}
                wavelength{activeRoute.wavelengths === 1 ? '' : 's'}
              </span>
              <span className="lx-city-note">Loaded into the path at the long-haul stage.</span>
            </div>
          </div>

          <div className="lx-city-strip" role="group" aria-label="Monthly route prices from Ashburn">
            {routes.map((route) => (
              <button
                key={route.city.id}
                type="button"
                className={`lx-city-col${activeCityId === route.city.id ? ' is-active' : ''}`}
                {...hoverOpen(() => pickCity(route))}
                onFocus={() => pickCity(route)}
                onClick={() => pickCity(route)}
              >
                <span className="lx-city-col-name">{route.city.name}</span>
                <span className="lx-city-col-km">
                  {route.distanceKm.toLocaleString('en-US')} <i>km</i>
                </span>
                <span className="lx-city-col-price">{formatCents(route.monthlyCents)}</span>
              </button>
            ))}
          </div>

          <p className="lx-caption">
            Straight-line distances rounded to the nearest 50 km, not real routes. Prices are
            modelled estimates for an unprotected 3-year term at 3.2 Tb/s — not quotes.
          </p>
        </div>
      </div>

      <figure className="lx-plate">
        <picture>
          <source srcSet={FIBER.replace(/\.jpg$/, '.webp')} type="image/webp" />
          <img
            src={FIBER}
            width={960}
            height={248}
            loading="lazy"
            alt="A cut-open fiber cable with bundles of hair-thin strands inside coloured sleeves"
          />
        </picture>
        <figcaption>
          <span>Inside a fiber cable. The coloured sleeves group strands so crews can tell them apart.</span>
          <span className="lx-credit">
            <a href="https://commons.wikimedia.org/wiki/File:RibbonCutout1.jpg" target="_blank" rel="noreferrer">
              Photo by Infestor
            </a>{' '}
            ·{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">
              CC BY-SA 4.0
            </a>
          </span>
        </figcaption>
      </figure>
    </section>
  );
}
