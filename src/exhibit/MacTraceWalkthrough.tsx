import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AT, clickAt, COMMAND, keysAt, pointerAt, printedBy, SAMPLE, SCENES, sceneAt, selectedOf, typed } from './mac-film';

const Prompt = () => <span className="mac-prompt">alex@Mac ~ %</span>;
const App = ({ name }: { name: 'finder' | 'safari' | 'terminal' }) => <span className="mac-app" data-app={name}>{name === 'terminal' && '>_'}</span>;
const on = (value: boolean) => value || undefined;

/** Where a named part of the picture sits, ignoring window animations so the pointer never jumps with them. */
function spot(desktop: HTMLElement, [cue, fx, fy]: readonly [string, number, number]) {
  const element = desktop.querySelector<HTMLElement>(`[data-cue="${cue}"]`);
  if (!element) return null;
  let x = element.offsetWidth * fx;
  let y = element.offsetHeight * fy;
  for (let node: HTMLElement | null = element; node && node !== desktop; node = node.offsetParent as HTMLElement | null) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y };
}

export function MacTraceWalkthrough({ onInspect }: { onInspect: (output: string) => void }) {
  const [time, setTime] = useState(0);
  const [wanted, setWanted] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [byHand, setByHand] = useState(false);
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const started = useRef(reduced);
  const desktop = useRef<HTMLDivElement>(null);
  const cursor = useRef<SVGSVGElement>(null);
  const ended = time >= AT.end;
  const running = wanted && onScreen && !ended;
  const i = sceneAt(time);
  const scene = SCENES[i]!;
  // Reduced motion gets one finished picture per step; the captions still advance on the same clock.
  const t = reduced ? scene.still : time;

  // Starts once, after the picture has stayed in view for a moment. Scrolling away only holds it.
  useEffect(() => {
    let dwell = 0;
    const observer = new IntersectionObserver(([entry]) => {
      const seen = entry!.intersectionRatio >= .6;
      setOnScreen(entry!.intersectionRatio >= .25);
      window.clearTimeout(dwell);
      if (seen && !started.current) {
        dwell = window.setTimeout(() => {
          if (started.current) return;
          started.current = true;
          setWanted(true);
        }, 400);
      }
    }, { threshold: [0, .25, .6] });
    observer.observe(desktop.current!);
    return () => { window.clearTimeout(dwell); observer.disconnect(); };
  }, []);

  useEffect(() => {
    if (!running) return;
    let last = 0;
    let frame = requestAnimationFrame(function tick(now) {
      // A background tab or a slow frame holds the film instead of skipping ahead.
      const passed = last ? Math.min(100, now - last) : 0;
      last = now;
      setTime((current) => Math.min(AT.end, current + passed));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running]);
  useEffect(() => { if (ended) setWanted(false); }, [ended]);

  const place = useRef(() => {});
  place.current = () => {
    const { from, to, progress } = pointerAt(t);
    const [a, b] = [spot(desktop.current!, from), spot(desktop.current!, to)];
    if (!b) return;
    const start = a ?? b;
    // Hands move in a slight arc; the drag across the text stays straight.
    const bow = to[0] === 'output-end' ? 0 : Math.sin(progress * Math.PI) * .07;
    const x = start.x + (b.x - start.x) * progress + (b.y - start.y) * bow;
    const y = start.y + (b.y - start.y) * progress - (b.x - start.x) * bow;
    cursor.current!.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  };
  useLayoutEffect(() => place.current());
  useEffect(() => {
    const observer = new ResizeObserver(() => place.current());
    observer.observe(desktop.current!);
    return () => observer.disconnect();
  }, []);

  function step(index: number) {
    if (index < 0 || index >= SCENES.length) return;
    started.current = true;
    setByHand(true);
    // Stepping while it plays carries on from there; stepping while paused shows that step finished.
    setTime(running ? SCENES[index]!.from : Math.min(SCENES[index]!.still, AT.end - 1));
  }
  function play(from = ended ? 0 : time) {
    started.current = true;
    setByHand(true);
    setTime(from);
    setWanted(true);
  }

  const search = typed('Terminal', AT.searching, t, 130);
  const searching = t >= AT.spotlight && t < AT.launch + 120;
  const open = t >= AT.launch + 350;
  const inBrowser = t < AT.launch + 350 || t >= AT.browser;
  const command = t < AT.command ? '' : typed(COMMAND, AT.command, t, 105);
  const output = printedBy(t);
  const rows = output ? output.split('\n') : [];
  const chosen = selectedOf(rows, t);
  const keys = keysAt(t);
  const click = clickAt(t);
  const inspected = t >= AT.inspect + 200;
  const blink = running && Math.floor(t / 530) % 2 === 1;

  return (
    <section id="trace-practice" className="mac-film" aria-labelledby="mac-film-title">
      <h4 id="mac-film-title" tabIndex={-1}>Watch me trace a connection on a Mac</h4>
      <p>Recreated Mac screen with sample output. It does not open apps, run commands, copy to your clipboard, or send probes.</p>
      <figure className="mac-film-view" aria-label={`Mac demo: ${scene.title}`}>
        <div ref={desktop} className="mac-desktop" data-frame={i} data-time={Math.round(time)} data-playing={running} aria-hidden="true">
          <div className="mac-menu">
            <b>{inBrowser ? 'Safari' : 'Terminal'}</b><span>File</span>
            <span data-on={on(t >= AT.copy && t < AT.copy + 260 || t >= AT.paste && t < AT.paste + 260)}>Edit</span>
            <span>View</span><span data-extra>Window</span><span data-extra>Help</span><span>Mon 10:41</span>
          </div>

          <div className="mac-window mac-browser" style={{ zIndex: inBrowser ? 2 : 1 }} data-back={on(!inBrowser)}>
            <div className="mac-titlebar"><i /><i /><i /><span>CloudBench</span></div>
            <div className="mac-page">
              <strong>Inspect your traceroute</strong>
              <div data-hidden={on(inspected)}>
                Traceroute output
                <pre data-cue="output" data-focus={on(t >= AT.focus)}>
                  {t >= AT.paste && SAMPLE}{t >= AT.focus && !blink && <span className="mac-caret mac-caret--line" />}
                </pre>
                <b data-cue="inspect" data-down={on(t >= AT.inspect && t < AT.inspect + 200)}>Inspect trace</b>
              </div>
              <div data-hidden={on(!inspected)}>
                Sample trace · illustrative data
                <div className="mac-hops">
                  <span>Hop 1 · 3 replies · 1.138 ms</span>
                  <span data-cue="hop-2" data-on={on(t >= AT.hop)} data-down={on(t >= AT.hop && t < AT.hop + 200)}>Hop 2 · No replies shown</span>
                  <span>Hop 3 · 3 replies · 14.284 ms</span>
                </div>
                <p className="mac-hop-detail" data-on={on(t >= AT.hop + 200)}><strong>Hop 2</strong><br />*  No reply · *  No reply · *  No reply</p>
              </div>
            </div>
          </div>

          <div className="mac-window mac-terminal" style={{ zIndex: inBrowser ? 1 : 2 }} data-closed={on(!open)} data-back={on(inBrowser)}>
            <div className="mac-titlebar"><i /><i /><i /><span>alex — -zsh — 80×24</span></div>
            <div className="mac-shell" data-cue="shell">
              <div>{open && 'Last login: Mon 10:02 on ttys000'}</div>
              <div>{t >= AT.prompt && <><Prompt /> {command}{t < AT.enter && !(blink && (t < AT.command || command === COMMAND)) && <span className="mac-caret" />}</>}</div>
              {rows.map((row, index) => <div key={index}>
                <span data-cue={`row-${index}`}><mark>{row.slice(0, chosen[index])}</mark>{row.slice(chosen[index])}</span>
                {index === 3 && <span data-cue="output-end" />}
                {t < AT.done && index === rows.length - 1 && <span className="mac-caret" />}
              </div>)}
              {t >= AT.enter && !rows.length && <div><span className="mac-caret" /></div>}
              {t >= AT.done && <div><Prompt /> {!blink && <span className="mac-caret" />}</div>}
            </div>
          </div>

          <div className="mac-spotlight" data-closed={on(!searching)}>
            <div>
              <svg viewBox="0 0 20 20" fill="none" stroke="#4b5b66" strokeWidth="2.2"><circle cx="8.5" cy="8.5" r="6" /><path d="m13 13 5 5" /></svg>
              {search}<span className="mac-caret mac-caret--line" />{!search && <em>Spotlight Search</em>}
            </div>
            {search.length > 1 && <p><App name="terminal" /><strong>Terminal</strong><small>Application</small></p>}
          </div>

          <div className="mac-switcher" data-closed={on(t < AT.switcher || t >= AT.browser)}>
            <span data-on={on(t < AT.switcher + 250)}><App name="terminal" />Terminal</span>
            <span data-on={on(t >= AT.switcher + 250)}><App name="safari" />Safari</span>
          </div>

          <div className="mac-dock">
            <span data-open><App name="finder" /></span><span data-open><App name="safari" /></span>
            <span data-open={on(open)} data-bounce={on(t >= AT.launch + 120 && t < AT.launch + 960)}><App name="terminal" /></span>
          </div>
          <div className="mac-keys" data-closed={on(!keys)}>{keys?.keys.map((key) => <kbd key={key} data-down={on(keys.down)}>{key}</kbd>)}</div>
          <svg ref={cursor} className="mac-cursor" viewBox="0 0 20 27">
            {click !== null && <circle cx="2" cy="2" r={5 + click * 13} opacity={1 - click * .8} />}
            <path d="M2 2v19l4.6-4.3 3.3 7.6 3.3-1.4-3.3-7.4h6.3z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="mac-progress" aria-hidden="true"><i style={{ transform: `scaleX(${time / AT.end})` }} /></div>
        {/* Captions speak only after the reader has used a control, so the automatic start never talks over them. */}
        <figcaption aria-live={byHand ? 'polite' : 'off'}><strong>{i + 1} / {SCENES.length} · {scene.title}</strong> {scene.caption}</figcaption>
      </figure>
      <div className="atlas-trace-actions mac-film-controls">
        <button type="button" className="trace-primary" onClick={() => {
          if (!wanted) return play();
          setByHand(true);
          setWanted(false);
        }}>{wanted ? 'Pause walkthrough' : 'Play walkthrough'}</button>
        <button type="button" onClick={() => play(0)}>Replay from start</button>
        <button type="button" aria-disabled={i === 0} onClick={() => step(i - 1)}>Previous step</button>
        <button type="button" aria-disabled={i === SCENES.length - 1} onClick={() => step(i + 1)}>Next step</button>
        <button type="button" onClick={() => { started.current = true; setWanted(false); onInspect(SAMPLE); }}>Inspect this sample</button>
      </div>
    </section>
  );
}
