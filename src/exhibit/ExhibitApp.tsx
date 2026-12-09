import { useEffect, useState } from 'react';
import vendorsRaw from '../data/optical.json';
import type { OpticalVendor } from '../types';
import { ChapterRail } from './ChapterRail';
import { LightAct } from './LightAct';
import { Prologue } from './Prologue';
import './exhibit.css';

const vendors = vendorsRaw as OpticalVendor[];

const NEXT_ROOMS = [
  {
    id: 'exhibit-cost',
    n: '02',
    label: 'Cost',
    line: 'The glass, the equipment, and the cloud bill that waits at the other end.',
    href: '#compare',
    cta: 'Continue to the cloud bill',
  },
  {
    id: 'exhibit-model',
    n: '03',
    label: 'Model',
    line: 'Every figure in this room is modelled from published reach and list prices. Here is the working.',
    href: '#method',
    cta: 'Read the method',
  },
  {
    id: 'exhibit-story',
    n: '04',
    label: 'Story',
    line: 'The long version of the journey, told through the network that carries it.',
    href: '#learn',
    cta: 'Read the story',
  },
];

export function ExhibitApp() {
  const [contentsOpen, setContentsOpen] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <div className="exhibit">
      <Prologue onContents={() => setContentsOpen(true)} />
      <LightAct vendors={vendors} />

      <section className="next" aria-labelledby="next-title">
        <div className="next-inner">
          <header className="next-head">
            <p className="next-kicker">Next rooms</p>
            <h2 id="next-title">Continue the exhibition.</h2>
          </header>
          <div className="next-grid">
            {NEXT_ROOMS.map((room) => (
              <a key={room.id} id={room.id} className="next-col" href={room.href}>
                <span className="next-n">{room.n}</span>
                <span className="next-label">{room.label}</span>
                <span className="next-line">{room.line}</span>
                <span className="next-cta">
                  {room.cta}
                  <span aria-hidden="true"> →</span>
                </span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <ChapterRail open={contentsOpen} onOpenChange={setContentsOpen} />
    </div>
  );
}
