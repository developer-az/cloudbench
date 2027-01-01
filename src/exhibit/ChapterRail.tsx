import { useEffect, useRef, useState } from 'react';
import { ExhibitLink } from './nav';
import { Preview, PREVIEWS } from './Preview';
import { NEAREST_CLOUD_ID, REFERENCE_STOPS, STORY_STOPS } from './router';

const story = STORY_STOPS;
const reference = REFERENCE_STOPS;
const stops = [{ id: 'exhibit-top', label: 'Opening', hash: '#exhibit' }, ...story, ...reference];
/** Long enough to be reading, so a scroll back to the opening does not replace the place. */
const READING_MS = 1500;

export function ChapterRail({ onRead }: { onRead: (id: string) => void }) {
  const [active, setActive] = useState(stops[0]!);
  const [open, setOpen] = useState(false);
  /** The bar is clear over the opening, then takes the colour of the chapter under it. */
  const [over, setOver] = useState<'dark' | 'light'>();
  /** The entry being pointed at, whose preview shows beside the list. */
  const [look, setLook] = useState<string>();
  const header = useRef<HTMLElement>(null);
  const contentsButton = useRef<HTMLButtonElement>(null);
  const step = stops.findIndex((stop) => stop.id === active.id);
  const next = stops[step + 1];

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
      const bar = line - 32;
      const covers = (node: Element) => { const box = node.getBoundingClientRect(); return box.top <= bar && box.bottom > bar; };
      const opening = document.getElementById(stops[0]!.id);
      setOver(opening && covers(opening) ? (window.scrollY > 8 ? 'dark' : undefined)
        : [...document.querySelectorAll('.night, .lx, .method-act, .exhibit-foot')].some(covers) ? 'dark' : 'light');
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

  useEffect(() => {
    const timer = window.setTimeout(() => onRead(active.id), READING_MS);
    return () => window.clearTimeout(timer);
  }, [active, onRead]);

  // Progress through the page, drawn as light along the bar.
  const progress = step / (stops.length - 1);
  const close = () => setOpen(false);
  const dismiss = () => {
    close();
    contentsButton.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);

  const peek = (hash: string) => ({ onPointerEnter: () => setLook(hash), onFocus: () => setLook(hash) });
  const shown = look && PREVIEWS[look] ? look : PREVIEWS[active.hash] ? active.hash : story[0].hash;

  const entry = (stop: (typeof stops)[number], sub?: { hash: string; label: string }) => (
    <li key={stop.id}>
      <ExhibitLink hash={stop.hash} aria-current={stop.id === active.id ? 'location' : undefined} onClick={close} {...peek(stop.hash)}>
        <span aria-hidden="true">{String(stops.indexOf(stop)).padStart(2, '0')}</span>{stop.label}
      </ExhibitLink>
      {sub && <ExhibitLink className="chapter-sub" hash={sub.hash} onClick={close} {...peek(sub.hash)}>{sub.label}</ExhibitLink>}
    </li>
  );

  return (
    <header className="chapter-bar" ref={header} data-over={over} data-open={open || undefined}
      onKeyDown={(event) => { if (open && event.key === 'Escape') dismiss(); }}
      onBlur={(event) => { if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(); }}>
      <ExhibitLink className="exhibit-brand" hash="#exhibit" aria-label="CloudBench home" onClick={close}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 15C8 20 14 4 22 9" /><circle cx="2.6" cy="15.3" r="2.1" /><circle cx="21.4" cy="8.8" r="2.1" /></svg><span>CloudBench</span>
      </ExhibitLink>
      <nav className="chapter-route" aria-label="Chapter navigation">
        <button type="button" className="chapter-toggle" ref={contentsButton} aria-expanded={open}
          aria-controls="exhibit-contents" onClick={() => setOpen(!open)}>
          {step > 0 && <span className="chapter-position" aria-hidden="true">{String(step).padStart(2, '0')}</span>}
          <span className="chapter-toggle-label">{step ? active.label : 'Chapters'}</span>
          <span className="visually-hidden">{step ? `, chapter ${step} of ${stops.length - 1}. All chapters` : ''}</span>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="m2 4 4 4 4-4" /></svg>
        </button>
        <ExhibitLink className="chapter-next" hash={next?.hash ?? '#exhibit'} onClick={close} aria-label={next ? `Next: ${next.label}` : 'Back to opening'}>
          {next ? 'Next' : 'Top'} <span aria-hidden="true">{next ? '↓' : '↑'}</span>
        </ExhibitLink>
      </nav>
      <div className="chapter-progress" aria-hidden="true" style={{ transform: `scaleX(${progress})` }} />
      <div id="exhibit-contents" className="chapter-sheet" hidden={!open}>
        <nav aria-label="Exhibit contents">
          <div>
            <h2>Follow the signal</h2>
            <ol>{[stops[0]!, ...story].map((stop) => entry(stop, stop.id === 'exhibit-atlas' ? { hash: '#trace-inspector', label: 'Trace your connection' } : undefined))}</ol>
          </div>
          <div>
            <h2>Explore on your own</h2>
            <ol>{reference.map((stop) => entry(stop, stop.id === 'exhibit-bench' ? { hash: `#${NEAREST_CLOUD_ID}`, label: 'Nearest cloud to a city' } : undefined))}</ol>
          </div>
          <div className="chapter-look" aria-hidden="true">
            {open && <Preview key={shown} hash={shown} live />}
            <p>{PREVIEWS[shown]!.text}</p>
          </div>
        </nav>
      </div>
    </header>
  );
}
