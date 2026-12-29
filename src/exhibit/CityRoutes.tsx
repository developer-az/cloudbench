import { useState } from 'react';
import opticalRaw from '../data/optical.json';
import { BENCH_CITIES, BENCH_ORIGIN_ID, benchRoutes } from '../lib/bench';
import type { BenchCity } from '../lib/bench';
import { formatCents } from '../lib/money';
import type { OpticalVendor } from '../types';
import { hoverOpen } from './hoverIntent';
import { useAnimatedNumber } from './useAnimatedNumber';

const mapX = (lon: number) => ((lon + 125) / 59) * 1000;
const mapY = (lat: number) => ((50 - lat) / 26) * 520;
const position = (city: BenchCity) => ({
  left: `${((city.lon + 125) / 59) * 100}%`,
  top: `${((50 - city.lat) / 26) * 100}%`,
});

const routes = benchRoutes(opticalRaw as OpticalVendor[], 3200, 50);
const origin = BENCH_CITIES.find((city) => city.id === BENCH_ORIGIN_ID)!;

/** The same price model, applied to seven city pairs. */
export function CityRoutes() {
  const [activeCityId, setActiveCityId] = useState(routes[0]!.city.id);
  const activeRoute = routes.find((route) => route.city.id === activeCityId) ?? routes[0]!;
  const animatedKm = useAnimatedNumber(activeRoute.distanceKm);
  const animatedCents = useAnimatedNumber(activeRoute.monthlyCents);
  const pickCity = (route: (typeof routes)[number]) => setActiveCityId(route.city.id);

  return (
    <div className="lx city-routes">
      <div className="lx-map-case">
        <div className="lx-map" role="group" aria-label="Schematic routes from Ashburn">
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
              aria-label={`${route.city.name}, ${route.city.state}: ${route.distanceKm} kilometers, ${formatCents(route.monthlyCents)} per month. Load this distance.`}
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
          <span className="lx-city-note">Light takes {activeRoute.latencyMs.toFixed(1)} ms to get there through fiber, one way.</span>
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
        modeled estimates for an unprotected 3-year term at 3.2 Tb/s — not quotes.
      </p>
    </div>
  );
}
