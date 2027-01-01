import { useRef, useState } from 'react';
import { ExhibitLink } from './nav';
import { Preview, PREVIEWS, useNearest } from './Preview';
import { REFERENCE_STOPS, STORY_STOPS } from './router';

const STOPS = [...STORY_STOPS, ...REFERENCE_STOPS];
const number = (hash: string) => String(STOPS.findIndex((stop) => stop.hash === hash) + 1).padStart(2, '0');

/** Ways on from the drill. Each says which chapter it opens, because most of them are well down the page. */
const WAYS = [
  ['#showcase', 'Follow the signal', `Next · ${number('#showcase')}`],
  ['#trace-inspector', 'Trace your connection', `In ${number('#atlas-mbc-chain-east')} · Route map`],
  ['#fiber-3d', 'Look inside the fiber', `In ${number('#light')} · A photo’s path`],
  ['#cost', 'Price the cloud and the fiber', `Chapter ${number('#cost')}`],
  ['#field', 'Compare equipment makers', `Chapter ${number('#field')}`],
  ['#story', 'Try the labs', `Chapter ${number('#story')}`],
] as const;

export function Explore() {
  const [pointed, setPointed] = useState(-1);
  const list = useRef<HTMLElement>(null);
  const nearest = useNearest(list, '.way');
  const live = pointed >= 0 ? pointed : nearest;
  return (
    <section className="explore" aria-labelledby="explore-title">
      <div className="explore-head">
        <h2 id="explore-title">See where you’re going.</h2>
        <p>Keep scrolling to follow the signal in order, or look before you jump. All {STOPS.length} chapters have a preview under <b>Chapters</b> at the top.</p>
      </div>
      <nav className="ways" aria-label="Start exploring" ref={list}>
        {WAYS.map(([hash, title, place], index) => (
          <div key={hash} className="way" onPointerEnter={(event) => { if (event.pointerType !== 'touch') setPointed(index); }}
            onPointerLeave={() => setPointed(-1)} onFocus={() => setPointed(index)} onBlur={() => setPointed(-1)}>
            <ExhibitLink hash={hash}>
              <Preview hash={hash} live={live === index} />
              <small>{place}</small>
              <strong>{title}</strong>
              <span>{PREVIEWS[hash]!.text}</span>
            </ExhibitLink>
          </div>
        ))}
      </nav>
    </section>
  );
}
