import { useEffect, useRef, useState } from 'react';
import { ExhibitLink, useExhibitNav } from './nav';
import { NEAREST_CLOUD_ID, REFERENCE_STOPS, STORY_STOPS } from './router';

const story = STORY_STOPS;
const reference = REFERENCE_STOPS;
const stops = [{ id: 'exhibit-top', label: 'Opening', hash: '#exhibit' }, ...story, ...reference];
/** Long enough to be reading, so a scroll back to the opening does not replace the place. */
const READING_MS = 1500;

export function ChapterRail({ onRead }: { onRead: (id: string) => void }) {
  const [active, setActive] = useState(stops[0]!);
  const [open, setOpen] = useState(false);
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

  const close = () => setOpen(false);
  const dismiss = () => {
    close();
    contentsButton.current?.focus();
  };

  return (
    <>
      <header className="chapter-bar" ref={header} onKeyDown={(event) => {
        if (open && event.key === 'Escape') dismiss();
      }}>
        <ExhibitLink className="exhibit-brand" hash="#exhibit" aria-label="CloudBench home">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 18 21 6M3 12l9-6m0 12 9-6" /></svg><span>CloudBench</span>
        </ExhibitLink>
        <nav className="chapter-route" aria-label="Chapter navigation">
          <span className="chapter-position" aria-label={step ? `Chapter ${step} of ${stops.length - 1}` : 'Opening'}>
            {String(step).padStart(2, '0')} / {stops.length - 1}
          </span>
          <ChapterPicker active={active.hash} />
          <ExhibitLink className="chapter-next" hash={next?.hash ?? '#exhibit'} aria-label={next ? `Next: ${next.label}` : 'Back to opening'}>
            {next ? 'Next' : 'Top'} <span aria-hidden="true">{next ? '↓' : '↑'}</span>
          </ExhibitLink>
        </nav>
        <button type="button" className="chapter-toggle" ref={contentsButton} aria-expanded={open}
          aria-controls="exhibit-contents" onClick={() => setOpen(!open)}>
          <span aria-hidden="true">☰</span> <span className="chapter-toggle-label">Contents</span>
        </button>
      <div id="exhibit-contents" className="chapter-dialog" aria-labelledby="contents-title" hidden={!open}>
        <div className="chapter-sheet">
          <header>
            <h2 id="contents-title">Explore CloudBench</h2>
            <button className="chapter-toggle" type="button" onClick={dismiss}>Close</button>
          </header>
          <nav aria-label="Exhibit contents">
            <div>
              <h3>Follow the signal</h3>
              <ol>
                {story.map((stop) => <li key={stop.id}>
                  <ExhibitLink hash={stop.hash} aria-current={stop.id === active.id ? 'location' : undefined}
                    onClick={close}>{stop.label}<span aria-hidden="true">→</span></ExhibitLink>
                  {stop.id === 'exhibit-atlas' && <ExhibitLink className="chapter-sub" hash="#trace-inspector" onClick={close}>Trace your connection<span aria-hidden="true">→</span></ExhibitLink>}
                </li>)}
              </ol>
            </div>
            <div>
              <h3>Explore on your own</h3>
              <ul>
                {reference.map((stop) => <li key={stop.id}>
                  <ExhibitLink hash={stop.hash} aria-current={stop.id === active.id ? 'location' : undefined}
                    onClick={close}>{stop.label}<span aria-hidden="true">→</span></ExhibitLink>
                  {stop.id === 'exhibit-bench' && <ExhibitLink className="chapter-sub" hash={`#${NEAREST_CLOUD_ID}`} onClick={close}>Nearest cloud to a city<span aria-hidden="true">→</span></ExhibitLink>}
                </li>)}
              </ul>
            </div>
          </nav>
        </div>
      </div>
      </header>
      <aside className="notebook-outline" aria-label="Notebook outline">
        <p className="notebook-outline-title">Notebook outline</p>
        <nav aria-label="All notebook chapters">
          <ol>
            {stops.map((stop, index) => (
              <li key={stop.id}>
                <ExhibitLink hash={stop.hash} aria-current={stop.id === active.id ? 'location' : undefined}>
                  <span aria-hidden="true">{String(index).padStart(2, '0')}</span>{stop.label}
                </ExhibitLink>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
    </>
  );
}

function ChapterPicker({ active }: { active: string }) {
  const { navigate } = useExhibitNav();
  return (
    <select className="chapter-picker" aria-label="Jump to chapter" value={active}
      onChange={(event) => navigate(event.target.value)}>
      {stops.map(({ id, hash, label }) => <option key={id} value={hash}>{label}</option>)}
    </select>
  );
}
