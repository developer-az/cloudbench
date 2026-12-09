import { useMemo, useState } from 'react';
import { BENCH_CITIES, BENCH_ORIGIN_ID, benchRoutes } from '../lib/bench';
import type { BenchCity } from '../lib/bench';
import { formatCents } from '../lib/money';
import type { OpticalVendor } from '../types';
import './optical-bench.css';

function BenchIcon({ id }: { id: string }) {
  const common = {
    className: 'bench-icon',
    viewBox: '0 0 24 24',
    width: 24,
    height: 24,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  if (id === 'phone') {
    return (
      <svg {...common}>
        <rect x="6" y="3" width="12" height="18" rx="2.5" />
        <path d="M9.5 6h5" />
        <circle cx="12" cy="17.5" r="1" />
      </svg>
    );
  }
  if (id === 'radio') {
    return (
      <svg {...common}>
        <circle cx="7" cy="16" r="1.6" fill="currentColor" stroke="none" />
        <path d="M11 11.5a6 6 0 0 1 0 8" />
        <path d="M14.5 8.5a9.5 9.5 0 0 1 0 14" />
      </svg>
    );
  }
  if (id === 'metro') {
    return (
      <svg {...common}>
        <path d="M3 21h18" />
        <rect x="4" y="10" width="6" height="11" />
        <rect x="13" y="5" width="7" height="16" />
        <path d="M7 14h1M16 9h1M16 13h1M16 17h1" />
      </svg>
    );
  }
  if (id === 'long-haul') {
    return (
      <svg {...common}>
        <path d="M2 17h20" />
        <path d="M2 12c3.5 0 3.5-3 7-3s3.5 3 7 3 3.5-3 6-3" />
        <circle cx="2" cy="17" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="22" cy="17" r="1.5" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === 'edge') {
    return (
      <svg {...common}>
        <path d="M7 18a4 4 0 0 1 .5-8 5.5 5.5 0 0 1 10.5 1.5A3.5 3.5 0 0 1 17.5 18H7z" />
        <path d="M12 14v6M9.5 17.5 12 20l2.5-2.5" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect x="5" y="3" width="14" height="18" rx="1.5" />
      <path d="M5 8h14M5 13h14M5 18h14" />
      <path d="M8 5.5h2M8 10.5h2M8 15.5h2" />
    </svg>
  );
}

const fmtMs = (value: number) => value.toFixed(1);

export function OpticalBench({
  vendors,
  distanceKm,
  capacityGbps,
  onPickDistance,
  onPreviewNode,
  onSelectNode,
}: {
  vendors: OpticalVendor[];
  distanceKm: number;
  capacityGbps: number;
  onPickDistance: (km: number) => void;
  // The story owns the node -> journey-stop map; the bench only reports hovered and picked nodes.
  onPreviewNode?: (id: string | null) => void;
  onSelectNode?: (id: string) => void;
}) {
  // Kept apart so a passing pointer cannot clear the keyboard-focus highlight.
  const [hoverCity, setHoverCity] = useState<string | null>(null);
  const [focusCity, setFocusCity] = useState<string | null>(null);
  const activeCity = hoverCity ?? focusCity;
  const [selectedNodeId, setSelectedNodeId] = useState('phone');
  // Preview follows hover/focus; the readout falls back to the committed node.
  const [previewNodeId, setPreviewNodeId] = useState<string | null>(null);

  const routes = useMemo(() => benchRoutes(vendors, capacityGbps, 50), [vendors, capacityGbps]);
  const origin = BENCH_CITIES.find((city) => city.id === BENCH_ORIGIN_ID)!;

  const nodes = [
    { id: 'phone', label: 'Phone', owner: 'You', latency: null,
      detail: 'The photo is a grid of coloured dots. The phone turns it into bits.' },
    { id: 'radio', label: 'Radio', owner: 'Carrier', latency: 5,
      detail: 'The bits ride radio waves to the nearest tower. About 5 ms.' },
    { id: 'metro', label: 'Metro fiber', owner: 'Carrier', latency: 0.2,
      detail: 'A short run of glass carries them across town.' },
    { id: 'long-haul', label: 'Long haul', owner: 'Ciena + carrier', latency: distanceKm * 0.005,
      detail: 'One laser, one colour, thousands of kilometres of glass. Light in fiber takes about 5 microseconds a kilometre.' },
    { id: 'edge', label: 'Cloud edge', owner: 'Cloud', latency: 0.5,
      detail: 'The cloud’s front door reads the address and picks a server.' },
    { id: 'server', label: 'Server', owner: 'Cloud', latency: 0.2,
      detail: 'The photo is stored on a server your friend’s phone can fetch.' },
  ];

  const totalMs = nodes.reduce((sum, node) => sum + (node.latency ?? 0), 0);
  const activeNode =
    nodes.find((node) => node.id === (previewNodeId ?? selectedNodeId)) ?? nodes[0]!;
  const activeShare = activeNode.latency == null ? 0 : activeNode.latency / totalMs;

  const position = (city: BenchCity) => ({
    left: `${((city.lon + 125) / 59) * 100}%`,
    top: `${((50 - city.lat) / 26) * 100}%`,
  });
  const mapX = (lon: number) => ((lon + 125) / 59) * 1000;
  const mapY = (lat: number) => ((50 - lat) / 26) * 560;

  return (
    <section className="bench" id="bench" aria-labelledby="bench-title">
      <header className="story-section-head">
        <h2 id="bench-title">Bench the cloud end to end</h2>
        <p>Six pieces carry one photo. Each one adds a little time; the numbers are a model, not a measurement.</p>
      </header>

      <div className="bench-system">
        <div className="bench-stage">
          <span className="bench-path" aria-hidden="true" />
          <ol className="bench-strip" aria-label="The six pieces on the path">
            {nodes.map((node) => (
              <li key={node.id}>
                <button
                  type="button"
                  className="bench-step"
                  aria-pressed={node.id === selectedNodeId}
                  onMouseEnter={() => {
                    setPreviewNodeId(node.id);
                    onPreviewNode?.(node.id);
                  }}
                  onMouseLeave={() => {
                    setPreviewNodeId(null);
                    onPreviewNode?.(null);
                  }}
                  onFocus={() => {
                    setPreviewNodeId(node.id);
                    onPreviewNode?.(node.id);
                  }}
                  onBlur={() => {
                    setPreviewNodeId(null);
                    onPreviewNode?.(null);
                  }}
                  onClick={() => {
                    setSelectedNodeId(node.id);
                    onSelectNode?.(node.id);
                  }}
                >
                  <BenchIcon id={node.id} />
                  <strong>{node.label}</strong>
                  <span className="bench-owner">{node.owner}</span>
                  <span className="bench-lat">
                    {node.latency == null ? '—' : `${fmtMs(node.latency)} ms`}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className="bench-readout">
          <p className="bench-total">
            <span>Modelled one-way subtotal · five timed stages: <strong>{fmtMs(totalMs)} ms</strong></span>
            <span>Phone time not modelled · return trip not included · modelled, not measured</span>
          </p>
          <div className="bench-stage-detail">
            <span className="bench-detail-top">
              <span className="bench-detail-name">{activeNode.label}</span>
              <strong className="bench-detail-time">
                {activeNode.latency == null ? 'Untimed' : `${fmtMs(activeNode.latency)} ms`}
              </strong>
            </span>
            <span className="bench-detail-bar" aria-hidden="true">
              <i style={{ width: `${activeShare * 100}%` }} />
            </span>
            <p className="bench-detail-copy">
              {activeNode.latency == null
                ? 'The phone stage is untimed: it happens before the network, so the model starts counting at the radio.'
                : `${Math.round(activeShare * 100)}% of the modelled one-way time. ${activeNode.detail}`}
            </p>
          </div>
        </div>
      </div>

      <div className="bench-routes">
        <h3 className="bench-subtitle">Where the distance goes</h3>
        <p className="bench-routes-lede">
          Every city is priced from Ashburn, Virginia. Pick one to load its distance into the route budget.
        </p>

        <div className="bench-case">
          <div className="bench-map" role="group" aria-label="Schematic map of routes from Ashburn">
            <svg className="bench-map-art" viewBox="0 0 1000 560" aria-hidden="true" focusable="false">
              <defs>
                <pattern id="bench-grid" width="50" height="50" patternUnits="userSpaceOnUse">
                  <path className="bench-grid-line" d="M50 0H0V50" fill="none" />
                </pattern>
              </defs>
              <rect width="1000" height="560" fill="url(#bench-grid)" />
              {routes.map((route) => (
                <line
                  key={route.city.id}
                  className={`bench-route${activeCity === route.city.id ? ' is-active' : ''}`}
                  x1={mapX(origin.lon)}
                  y1={mapY(origin.lat)}
                  x2={mapX(route.city.lon)}
                  y2={mapY(route.city.lat)}
                />
              ))}
              <circle className="bench-origin-ring" cx={mapX(origin.lon)} cy={mapY(origin.lat)} r="12" />
              <circle className="bench-origin-dot" cx={mapX(origin.lon)} cy={mapY(origin.lat)} r="5" />
            </svg>

            <span className="bench-origin" style={position(origin)}>
              <span className="bench-origin-label">Ashburn · origin</span>
            </span>

            {routes.map((route, index) => (
              <button
                key={route.city.id}
                type="button"
                className={`bench-city${activeCity === route.city.id ? ' is-active' : ''}`}
                style={position(route.city)}
                aria-label={`${route.city.name}, ${route.distanceKm} kilometres, ${route.platform}, ${formatCents(route.monthlyCents)} per month. Load this route.`}
                onMouseEnter={() => setHoverCity(route.city.id)}
                onMouseLeave={() => setHoverCity(null)}
                onFocus={() => setFocusCity(route.city.id)}
                onBlur={() => setFocusCity(null)}
                onClick={() => onPickDistance(route.distanceKm)}
              >
                <span className="bench-city-num" aria-hidden="true">{index + 1}</span>
                <span className="bench-city-dot" aria-hidden="true" />
              </button>
            ))}
          </div>

          <p className="bench-caption">Schematic: straight-line distances rounded to the nearest 50 km, not real routes. Coordinates approximate. Prices are modelled estimates for an unprotected 3-year term at the current capacity — not quotes.</p>

          <table className="bench-routes-table">
            <caption>
              Modelled monthly cost from Ashburn at the current capacity, unprotected 3-year term.
              Prices are estimates, not quotes.
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">City</th>
                <th scope="col">Distance</th>
                <th scope="col">Platform</th>
                <th scope="col">Est. cost</th>
              </tr>
            </thead>
            <tbody>
              {routes.map((route, index) => (
                <tr
                  key={route.city.id}
                  className={activeCity === route.city.id ? 'is-active' : undefined}
                  onMouseEnter={() => setHoverCity(route.city.id)}
                  onMouseLeave={() => setHoverCity(null)}
                >
                  <td>{index + 1}</td>
                  <th scope="row">
                    <button
                      type="button"
                      className="bench-row-city"
                      onFocus={() => setFocusCity(route.city.id)}
                      onBlur={() => setFocusCity(null)}
                      onClick={() => onPickDistance(route.distanceKm)}
                    >
                      {route.city.name}, {route.city.state}
                    </button>
                  </th>
                  <td>{route.distanceKm.toLocaleString('en-US')} km</td>
                  <td>{route.platform}</td>
                  <td>{formatCents(route.monthlyCents)}/mo</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
