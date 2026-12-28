import { useEffect, useRef, useState } from 'react';
import { ExhibitLink } from './nav';
import { EXHIBIT_ACTS } from './router';

const story = [
  { id: 'exhibit-company', hash: '#showcase', label: 'The signal' },
  { id: 'exhibit-atlas', hash: '#atlas-mbc-chain-east', label: 'The route' },
  { id: 'arena', hash: '#arena-optical', label: 'Rate & reach' },
  { id: 'optical-restoration', hash: '#optical-restoration', label: 'Restoration drill' },
  { id: 'optical-debrief', hash: '#optical-debrief', label: 'Design debrief' },
  { id: 'exhibit-cost', hash: '#cost', label: 'The cost' },
];
const reference = EXHIBIT_ACTS.filter((act) => act.id !== 'exhibit-atlas' && act.id !== 'exhibit-cost');
const stops = [{ id: 'exhibit-top', label: 'Opening' }, ...story, ...reference];

export function ChapterRail() {
  const [active, setActive] = useState(stops[0]!);
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const step = story.findIndex((stop) => stop.id === active.id);

  useEffect(() => {
    let frame = 0;
    const track = () => {
      frame = 0;
      const line = (header.current?.offsetHeight ?? 0) + 32;
      let current = stops[0]!;
      for (const stop of stops) {
        const { id } = stop;
        const target = document.getElementById(id);
        if (target && target.getBoundingClientRect().top <= line) current = stop;
      }
      setActive(current);
    };
    const queue = () => { if (!frame) frame = requestAnimationFrame(track); };
    const layout = new ResizeObserver(queue);
    const main = document.querySelector('.exhibit main');
    if (main) layout.observe(main);
    track();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      layout.disconnect();
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
    };
  }, []);

  const close = () => dialog.current?.close();

  return (
    <>
      <header className="chapter-bar" ref={header}>
        <ExhibitLink className="exhibit-brand" hash="#exhibit"><i aria-hidden="true" />CloudBench</ExhibitLink>
        <div className="chapter-place">
          {step >= 0 && <span className="chapter-steps" aria-label={`Story stop ${step + 1} of ${story.length}`}>
            {story.map(({ id }, index) => <i key={id} data-reached={index <= step} aria-hidden="true" />)}
          </span>}
          <span>{active.label}</span>
        </div>
        <button type="button" className="chapter-toggle" aria-haspopup="dialog" aria-expanded={open}
          aria-controls="exhibit-contents" onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
          <span aria-hidden="true">☰</span> Contents
        </button>
      </header>
      <dialog id="exhibit-contents" className="chapter-dialog" ref={dialog} aria-labelledby="contents-title"
        onClose={() => setOpen(false)}
        onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
        <div className="chapter-sheet">
          <header>
            <h2 id="contents-title">Explore CloudBench</h2>
            <button className="chapter-toggle" type="button" autoFocus onClick={close}>Close</button>
          </header>
          <nav aria-label="Exhibit contents">
            <div>
              <h3>Follow the signal</h3>
              <ol>
                {story.map((stop) => <li key={stop.id}>
                  <ExhibitLink hash={stop.hash} aria-current={stop.id === active.id ? 'location' : undefined}
                    onClick={close}>{stop.label}<span aria-hidden="true">→</span></ExhibitLink>
                </li>)}
              </ol>
            </div>
            <div>
              <h3>Explore on your own</h3>
              <ul>
                {reference.map((stop) => <li key={stop.id}>
                  <ExhibitLink hash={stop.hash} aria-current={stop.id === active.id ? 'location' : undefined}
                    onClick={close}>{stop.label}<span aria-hidden="true">→</span></ExhibitLink>
                </li>)}
              </ul>
            </div>
          </nav>
        </div>
      </dialog>
    </>
  );
}
