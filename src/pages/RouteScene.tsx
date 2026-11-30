import type { WireOffer } from '../types';

function rateLabel(gbps: number): string {
  return gbps >= 1000 ? `${(gbps / 1000).toFixed(1).replace(/\.0$/, '')}T` : `${gbps}G`;
}

const GROUND = 246;
const SOIL = 302;
const CONDUIT = 268;

/**
 * Two data centres and the fibre between them, drawn as a place: stone buildings with lit data
 * halls, trees, and a cutaway of the ground showing the buried conduit, amplifier cabinets and
 * regenerator stations. The numbers live in the HTML caption underneath so they stay crisp.
 */
export function RouteScene({
  offer,
  distance,
  capacity,
}: {
  offer: WireOffer;
  distance: number;
  capacity: number;
}) {
  const spans = offer.regenerators + 1;
  const dense = spans > 6;
  const start = 190;
  const end = 522;
  const width = end - start;
  const soilPath = `M0 ${GROUND} H720 V${SOIL} H0 Z`;

  return (
    <svg
      viewBox="0 0 720 310"
      className="route-scene"
      role="img"
      aria-label={`${offer.vendor.name}: ${distance} kilometres, ${capacity} gigabits, ${offer.wavelengths} wavelengths at ${rateLabel(offer.rate.gbps)}, ${offer.regenerators} regenerators`}
    >
      <defs>
        <linearGradient id="route-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="sky-top" />
          <stop offset="1" className="sky-bottom" />
        </linearGradient>
        <clipPath id="route-soil-clip">
          <path d={soilPath} />
        </clipPath>
      </defs>

      <rect x="0" y="0" width="720" height={GROUND} fill="url(#route-sky)" />
      <g className="scene-contours" aria-hidden="true">
        <path d="M0 40 C 120 14 220 66 360 40 S 600 14 720 40" />
        <path d="M0 68 C 130 46 230 94 360 68 S 590 46 720 68" />
        <path d="M0 96 C 140 76 240 116 360 96 S 580 76 720 96" />
      </g>

      <path d={soilPath} className="scene-soil" />
      <g clipPath="url(#route-soil-clip)">
        <path d={`M${start - 4} ${CONDUIT + 14} H${end + 4}`} className="route-spare" />
        <path d={`M${start - 4} ${CONDUIT} H${end + 4}`} className="route-duct" />
        <path d={`M${start - 4} ${CONDUIT} H${end + 4}`} className="route-core" />
        {dense &&
          Array.from({ length: spans - 1 }, (_, index) => (
            <path
              key={`regen-tick-${index}`}
              d={`M${start + (width / (spans - 1)) * (index + 1)} ${CONDUIT - 6} v12`}
              className="route-regen-tick"
            />
          ))}
      </g>
      <path d={`M0 ${GROUND} H720`} className="soil-grass" />
      <line x1="0" y1={GROUND} x2="720" y2={GROUND} className="scene-horizon" />

      <Trees />

      <DataCenter x={26} ground={GROUND} label="SITE A" />
      <DataCenter x={524} ground={GROUND} label="SITE B" />

      {dense ? (
        <text x="360" y={GROUND + 15} textAnchor="middle" className="scene-label on-earth">
          {offer.regenerators} regenerators · {spans} spans
        </text>
      ) : (
        <>
          {Array.from({ length: spans }, (_, index) => (
            <AmpCabinet
              key={`amp-${index}`}
              x={start + (width / spans) * (index + 0.5)}
              y={GROUND}
            />
          ))}

          {Array.from({ length: spans - 1 }, (_, index) => (
            <RegenStation
              key={`regen-${index}`}
              x={start + (width / spans) * (index + 1)}
              y={GROUND}
            />
          ))}
        </>
      )}

      <path d={`M${start} ${CONDUIT + 8} v6`} className="route-tick" />
      <path d={`M${end} ${CONDUIT + 8} v6`} className="route-tick" />
      <text x={start + 8} y={SOIL - 6} textAnchor="start" className="scene-label on-earth">
        0 km
      </text>
      <text x={end - 8} y={SOIL - 6} textAnchor="end" className="scene-label on-earth">
        {distance.toLocaleString('en-US')} km
      </text>
    </svg>
  );
}

function DataCenter({ x, ground, label }: { x: number; ground: number; label: string }) {
  const wall = 170;
  const height = 128;
  const top = ground - height;

  return (
    <g transform={`translate(${x} 0)`}>
      <ellipse cx={wall / 2 + 8} cy={ground + 2} rx={wall / 2 + 12} ry="6" className="dc-shadow" />

      <polygon
        points={`${wall},${top + 16} ${wall + 18},${top + 26} ${wall + 18},${ground} ${wall},${ground}`}
        className="dc-side"
      />
      <rect x="0" y={top + 16} width={wall} height={height - 16} className="dc-front" />
      <polygon
        points={`0,${top + 16} ${wall},${top + 16} ${wall + 18},${top + 26} 18,${top + 26}`}
        className="dc-roof"
      />

      <rect x="46" y={top + 4} width="35" height="13" rx="2" className="dc-unit" />
      <circle cx="63.5" cy={top + 10.5} r="3.6" className="dc-fan" />
      <rect x={wall - 58} y={top + 5} width="24" height="12" rx="2" className="dc-unit" />

      <rect x="12" y={top + 34} width="104" height="78" rx="2" className="dc-glass" />
      {[0, 1, 2, 3].map((column) => (
        <g key={column}>
          <rect
            x={17 + column * 25}
            y={top + 39}
            width="19"
            height="68"
            rx="1"
            className="dc-rack"
          />
          {[0, 1, 2, 3, 4].map((row) => (
            <rect
              key={row}
              x={19 + column * 25}
              y={top + 43 + row * 12}
              width="15"
              height="2.6"
              className={`dc-rack-line${
                (column + row) % 4 === 0
                  ? ' is-warm'
                  : (column + row) % 3 === 0
                    ? ' is-on'
                    : ''
              }`}
            />
          ))}
        </g>
      ))}

      <rect x="126" y={top + 34} width="32" height="12" className="dc-window" />
      <rect x="126" y={top + 52} width="32" height="60" className="dc-door" />
      <rect x="126" y={top + 48} width="32" height="3" className="dc-door-light" />
      <rect x="126" y={top + 100} width="32" height="12" className="dc-vent" />

      <text x={wall / 2 + 6} y={ground + 16} textAnchor="middle" className="dc-label">
        {label}
      </text>
      <text x={wall / 2 + 6} y={ground + 27} textAnchor="middle" className="dc-sub">
        DATA CENTER
      </text>
    </g>
  );
}

function AmpCabinet({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M0 0 V${CONDUIT - y}`} className="route-riser" />
      <rect x="-7" y="-4" width="14" height="5" rx="1.5" className="handhole" />
      <rect x="-13" y="-28" width="26" height="24" rx="2" className="amp-hut" />
      <rect x="-9" y="-24" width="18" height="3" className="amp-vent" />
      <rect x="-9" y="-18" width="18" height="3" className="amp-vent" />
      <circle cx="6" cy="-9" r="1.5" className="amp-led" />
      <text x="0" y="-34" textAnchor="middle" className="scene-label">
        AMP
      </text>
    </g>
  );
}

function RegenStation({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M0 0 V${CONDUIT - y}`} className="route-riser" />
      <rect x="-10" y="-4" width="20" height="5" rx="1.5" className="handhole" />
      <rect x="-19" y="-38" width="38" height="34" rx="2" className="regen-hut" />
      <rect x="-14" y="-33" width="12" height="24" rx="1" className="regen-bay" />
      <rect x="2" y="-33" width="12" height="24" rx="1" className="regen-bay" />
      <path d="M-8 -27 l5 6 -5 6" className="regen-mark" />
      <path d="M8 -27 l-5 6 5 6" className="regen-mark" />
      <circle cx="15" cy="-6" r="1.8" className="regen-led" />
      <text x="0" y="-44" textAnchor="middle" className="scene-label">
        REGEN
      </text>
    </g>
  );
}

/** A few trees on the surface, so the route reads as distance through land rather than a diagram. */
function Trees() {
  const spots = [232, 262, 292, 408, 438, 462];

  return (
    <g className="scene-trees" aria-hidden="true">
      {spots.map((x, index) => (
        <g key={x} transform={`translate(${x} ${GROUND}) scale(${index % 2 === 0 ? 1.15 : 0.95})`}>
          {index % 3 === 0 ? (
            <>
              <path d="M0 0 v-8" className="tree-trunk" />
              <circle cx="0" cy="-13" r="5.4" className="tree-canopy" />
            </>
          ) : (
            <>
              <path d="M0 0 v-6" className="tree-trunk" />
              <path d="M-5 -6 L0 -19 L5 -6 Z" className="tree-canopy" />
              <path d="M-3.4 -14 L0 -25 L3.4 -14 Z" className="tree-canopy" />
            </>
          )}
        </g>
      ))}
    </g>
  );
}
