const NEAR_SLOT: Record<string, number> = {
  client: 0,
  dsp: 1,
  mux: 2,
  amp: 3,
  roadm: 4,
};

const SLOTS = ['Client', 'Transponder', 'Mux', 'Amp', 'ROADM'];

/**
 * One consistent rack, seen at both ends of the link, with the active stage lit. The point is that
 * the signal path is not eight abstract icons: it is the same equipment, hit at different points.
 */
export function RackScene({ stage }: { stage: string }) {
  const near = NEAR_SLOT[stage];
  const far = stage === 'receive' ? 1 : stage === 'out' ? 0 : undefined;
  const linkActive = stage === 'fibre';

  return (
    <svg
      viewBox="0 0 470 316"
      className="rack-scene"
      role="img"
      aria-label={`Two equipment racks joined by fibre, with the ${stage} stage highlighted`}
    >
      <Rack x={10} label="NEAR END" active={near} />
      <Rack x={310} label="FAR END" active={far} />

      <path
        d="M164 150 C 212 116 268 184 310 150"
        className={`rack-fibre${linkActive ? ' is-active' : ''}`}
      />
      <text x="237" y="108" textAnchor="middle" className="rack-fibre-label">
        {linkActive ? 'fibre · lit' : 'fibre'}
      </text>
    </svg>
  );
}

function Rack({ x, label, active }: { x: number; label: string; active?: number }) {
  return (
    <g transform={`translate(${x} 24)`}>
      <text x="75" y="-8" textAnchor="middle" className="rack-end">
        {label}
      </text>

      <rect x="0" y="0" width="150" height="258" rx="5" className="rack-frame" />
      <rect x="7" y="7" width="136" height="244" rx="3" className="rack-inner" />

      {SLOTS.map((slot, index) => {
        const y = 16 + index * 46;
        const isActive = active === index;

        return (
          <g key={slot} className={`rack-slot-group${isActive ? ' is-active' : ''}`}>
            <rect x="14" y={y} width="122" height="38" rx="2" className="rack-slot" />
            <rect x="20" y={y + 6} width="3" height="26" rx="1" className="rack-grip" />
            <text x="31" y={y + 18} className="rack-slot-label">
              {slot}
            </text>
            {[0, 1, 2, 3].map((dot) => (
              <circle key={dot} cx={92 + dot * 9} cy={y + 27} r="2" className="rack-port" />
            ))}
            <circle cx="126" cy={y + 12} r="2.2" className="rack-led" />
          </g>
        );
      })}

      <rect x="14" y="248" width="122" height="3" rx="1" className="rack-foot" />
    </g>
  );
}
