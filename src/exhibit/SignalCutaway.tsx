import { useState } from 'react';
import type { ShowcaseSignalStage } from '../types';
import { pickSources } from './ciena-data';
import { ExhibitLink } from './nav';

const STAGES = [
  {
    id: 'client', label: 'Data arrives', term: 'client handoff', product: 'Waveserver',
    plain: 'Servers and routers hand their data to a box at the edge of the network.',
    role: 'A compact transport platform for data center interconnect. Client signals enter at the edge; a Waveserver can also host the coherent line interface.',
    sources: ['waveserver'], hash: '#learn-trip',
  },
  {
    id: 'coherent', label: 'It becomes light', term: 'coherent optics', product: 'WaveLogic',
    plain: 'A chip and laser write the data onto one color of light, called a wavelength. The far end reads it back.',
    role: 'At the line interface, coherent optics encode client bits on a wavelength. The receiving optics recover those bits at the far end.',
    sources: ['wavelogic6'], hash: '#learn-light',
  },
  {
    id: 'line', label: 'It enters the fiber', term: 'photonic line', product: '6500 · Reconfigurable Line System',
    plain: 'Many colors share one fiber. Equipment along the way boosts the light and steers each color to its destination.',
    role: 'The photonic layer combines wavelengths on fiber, amplifies them and directs them at switching sites. The 6500 family also supports packet and coherent transport functions.',
    sources: ['6500', 'rls'], hash: '#optical-restoration',
  },
  {
    id: 'control', label: 'Software directs it', term: 'control software', product: 'Navigator NCS · Liquid Spectrum · Blue Planet',
    plain: 'Software plans each path and watches how it performs. The data itself stays on the line below.',
    role: 'Navigator plans and provisions optical paths. Liquid Spectrum uses telemetry for optical capacity changes. Blue Planet manages service inventory and orchestration across vendors; the traffic stays on the line below.',
    sources: ['navigator', 'liquid-spectrum', 'blueplanet'], hash: '#learn-incident',
  },
] as const;

/** The signal path. The story gives the plain version; the history page adds product detail. */
export function SignalCutaway({ stage, guided = false }: { stage: ShowcaseSignalStage | null; guided?: boolean }) {
  const [picked, setPicked] = useState<ShowcaseSignalStage | null>(stage);
  const selected = STAGES.find((item) => item.id === picked);
  return (
    <figure className={`cw-cutaway signal-instrument${guided ? ' is-guided' : ''}`}>
      <figcaption>
        <h2>{guided ? 'From data to fiber' : 'Today’s equipment'}</h2>
        <p>{guided ? 'Simplified diagram' : 'Simplified diagram. The selected year highlights a stage.'}</p>
      </figcaption>
      <div className="cw-signal-stages" role="group" aria-label="Signal path stages">
        <svg viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true" className="cw-cutaway-svg">
          <path className="cw-signal-control" d="M50 75 V43 H250 V75 M150 25 V75" />
          <path className="signal-line" d="M0 75 H300" />
          <path className="signal-pulse" d="M0 75 H300" pathLength="100" key={picked} />
        </svg>
        {STAGES.map((item) => (
          <button key={item.id} type="button" data-stage={item.id} aria-pressed={picked === item.id}
            onClick={() => setPicked(item.id)}>
            <i aria-hidden="true" />{item.label}
          </button>
        ))}
      </div>
      <div className="cw-signal-detail" aria-live="polite">
        {selected ? <>
          <p className="cw-signal-plain">{selected.plain}</p>
          <p>Engineers call this {selected.term}.{!guided && ` Ciena’s equipment here: ${selected.product}.`}</p>
          {!guided && <p>{selected.role}</p>}
          <p className="cw-signal-links">
            {guided && <span>Ciena’s pages:</span>}
            {pickSources([...selected.sources]).map((source) => (
              <a key={source.id} href={source.url} target="_blank" rel="noreferrer">{source.label}</a>
            ))}
            {!guided && <ExhibitLink hash={selected.hash}>Try it yourself</ExhibitLink>}
          </p>
        </> : <p>No change to the signal path in this milestone. Choose a stage to see what it does.</p>}
      </div>
    </figure>
  );
}
