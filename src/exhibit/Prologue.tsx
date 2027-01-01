import { useCallback, useState } from 'react';
import type { CSSProperties } from 'react';
import { TALL, WIDE } from '../lib/light-route';
import { OPTICAL_DEFAULT, OPTICAL_STAGES, runOptical } from '../lib/optical-restoration';
import { BACKUP_KM, SERVICE_KM } from '../lib/story-price';
import { LightScene, type Beat } from './LightScene';
import { ModelCell } from './ModelCell';
import { ExhibitLink } from './nav';
import { REFERENCE_STOPS, STORY_STOPS } from './router';

const frames = runOptical(OPTICAL_DEFAULT, 'restore');
const BEATS = [
  ['Ready', 'Send the signal', 'Two cities need a working connection. Send the signal to see what the fiber does.'],
  ['On air', 'Cut the fiber', `The signal crosses ${SERVICE_KM} km of working fiber to Columbia. Cut it and see what happens.`],
  ['Fiber cut', 'Take the detour', 'The working fiber is cut. No signal gets through. The model has another route via Richmond.'],
  ['Back online', 'Play again', `Back on the air. The signal now takes the ${BACKUP_KM} km detour via Richmond.`],
] as const;

const CITIES = [
  ['ashburn', 'Ashburn', 'Virginia'],
  ['columbia', 'Columbia', 'Maryland'],
  ['baltimore', 'Baltimore', ''],
  ['richmond', 'Richmond', ''],
] as const;

const at = (id: (typeof CITIES)[number][0]) => ({
  '--x': `${WIDE.cities[id][0] * 100}%`, '--y': `${WIDE.cities[id][1] * 100}%`,
  '--tx': `${TALL.cities[id][0] * 100}%`, '--ty': `${TALL.cities[id][1] * 100}%`,
}) as CSSProperties;

const STARTS = [
  ['#showcase', 'Follow the signal', `From data to light, across a real map, to what it costs. ${STORY_STOPS.length} chapters in order.`],
  ['#optical-restoration', 'Run the fiber-cut drill', 'You are on shift when the working fiber goes dark. Bring the service back.'],
  ['#trace-inspector', 'Trace your connection', 'Read a traceroute from your own computer, hop by hop. It stays in this tab.'],
  ['#fiber-3d', 'Look inside the fiber', 'Turn a strand of glass around and see where the light travels.'],
] as const;

export function Prologue({ intro, elsewhere, resume }: { intro: boolean; elsewhere: boolean; resume?: { label: string; hash: string; go: () => void } }) {
  // The light is already on when the page opens: the loading line becomes the signal.
  const [beat, setBeat] = useState<Beat>(1);
  const [, action, description] = BEATS[beat];
  const frame = frames[OPTICAL_STAGES[beat]!]!;
  const cut = useCallback(() => setBeat(2), []);
  const lit = beat === 1 || beat === 3;
  return (
    <>
      <section id="exhibit-top" className="opening" aria-labelledby="pro-title" data-intro={intro || undefined} data-lit={lit || undefined}>
        <div className="opening-scene">
          <LightScene beat={beat} intro={intro} elsewhere={elsewhere} onCut={cut} />
          <ul className="opening-cities" aria-hidden="true">
            {CITIES.map(([id, name, state]) => (
              <li key={id} data-city={id} style={at(id)}>{name}{state && <span>{state}</span>}</li>
            ))}
          </ul>
        </div>
        <div className="opening-copy">
          <h1 id="pro-title"><span>Can you keep</span> <span>the <em>light on?</em></span></h1>
          <div className="opening-foot">
            <p className="opening-lede">CloudBench is an interactive guide to the fiber networks behind the cloud. This
              one carries a modeled {OPTICAL_DEFAULT.rate} Gb/s from Virginia to Maryland. Break it, then bring it back.</p>
            <div className="opening-console">
              <ol aria-label="Signal preview steps">
                {BEATS.map(([label], index) => <li key={label} aria-current={index === beat ? 'step' : undefined}>{label}</li>)}
              </ol>
              <p role="status">{description}</p>
              <div className="opening-play">
                {beat === 3 && <ExhibitLink className="button-light" hash="#optical-restoration">Run the full drill</ExhibitLink>}
                <button type="button" className={beat === 3 ? 'button-quiet' : 'button-light'}
                  onClick={() => setBeat(((beat + 1) % BEATS.length) as Beat)}>{action}</button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="starts night" aria-labelledby="starts-title">
        <div className="starts-list">
          <h2 id="starts-title">Where do you want to start?</h2>
          <nav aria-label="Start exploring">
            {resume && <ExhibitLink className="start start-resume" hash={resume.hash} onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              resume.go();
            }}><strong>Continue where you left off</strong><span>{resume.label}</span></ExhibitLink>}
            {STARTS.map(([hash, title, text]) => (
              <ExhibitLink key={hash} className="start" hash={hash}><strong>{title}</strong><span>{text}</span></ExhibitLink>
            ))}
          </nav>
          <p className="starts-more">{REFERENCE_STOPS.length} more chapters cover choosing a cloud, pricing a private link, equipment makers and hands-on labs. Open <b>Chapters</b> at the top to jump to any of them.</p>
        </div>
        <div className="starts-model">
          <ModelCell model={{ kind: 'network', network: frame.network, active: frame.lightpaths[0] }} notes={
            <><strong>The same route in 3D</strong> <span>It follows the steps above. Working fiber: {SERVICE_KM} km. Possible detour: {BACKUP_KM} km via Richmond. Schematic, not to scale.</span></>
          } />
        </div>
      </section>
    </>
  );
}
