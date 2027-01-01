import { useEffect, useState } from 'react';

const COMMAND = 'traceroute -n example.test';
const ROWS = [
  'traceroute to example.test (203.0.113.8)',
  ' 1   192.168.1.1     1.138 ms   1.219 ms',
  ' 2   *   *   *',
  ' 3   203.0.113.8    14.284 ms  14.321 ms',
];
const SAMPLE = ROWS.join('\n');
const FRAMES = [
  { title: 'Start on the desktop', keys: '⌘ Space', caption: 'I start on my Mac desktop. I press Command and Space together to open Spotlight.', ms: 3000, cursor: ['15%', '88%'] },
  { title: 'Search in Spotlight', keys: 'Type Terminal', caption: 'Spotlight opens a search field. I type Terminal and wait for the Terminal app result.', ms: 3300, cursor: ['63%', '35%'] },
  { title: 'Launch Terminal', keys: 'Return', caption: 'I press Return on the Terminal result. The prompt means the app is ready for a command.', ms: 2850, cursor: ['38%', '20%'] },
  { title: 'Type the command', keys: 'Return to start', caption: 'At the prompt I type traceroute, then -n and the destination. Return starts the trace on a real Mac.', ms: 3900, cursor: ['66%', '33%'] },
  { title: 'Wait for replies', keys: 'Wait for the prompt', caption: 'Replies arrive as the probes go out. The stars on hop 2 mean no replies arrived in time. Hop 3 still answered.', ms: 5400, cursor: ['85%', '65%'] },
  { title: 'Select and copy', keys: '⌘ C', caption: 'I drag from the destination header through the last hop, leaving out my shell prompt. Then I copy with Command-C.', ms: 3700, cursor: ['85%', '66%'] },
  { title: 'Switch back and paste', keys: '⌘ Tab, then ⌘ V', caption: 'I switch back to the browser, click the Traceroute output box, and paste with Command-V.', ms: 3650, cursor: ['76%', '56%'] },
  { title: 'Inspect a hop', keys: 'Inspect trace → Hop 2', caption: 'I choose Inspect trace and open hop 2. It shows unanswered probes, not a confirmed break or a geographic route.', ms: 4150, cursor: ['61%', '77%'] },
] as const;
const ENDS = FRAMES.map((_, i) => FRAMES.slice(0, i + 1).reduce((sum, frame) => sum + frame.ms, 0));
const END = ENDS.at(-1)!;
const WALKTHROUGH_TICK = 90;

export function MacTraceWalkthrough({ onInspect }: { onInspect: (output: string) => void }) {
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const i = Math.max(0, ENDS.findIndex((end) => time < end));
  const frame = FRAMES[i]!;
  const completion = reduced ? 1 : (time - (ENDS[i - 1] ?? 0)) / frame.ms;
  const visibleRows = i === 4 ? Math.min(ROWS.length, Math.floor(completion * 5) + 1) : ROWS.length;
  const selectedRows = i === 5 ? Math.min(ROWS.length, Math.floor(completion * 6) + 1) : 0;
  const cursor = i === 5 ? [`${4 + 65 * completion}%`, `${32 + 34 * completion}%`]
    : i === 2 ? ['24%', '26%'] : i === 3 ? ['58%', '28%'] : i === 4 ? ['76%', '57%'] : frame.cursor;
  const pointer = <svg className="mac-cursor" style={{ left: cursor[0], top: cursor[1] }} viewBox="0 0 20 27">
    <path d="M2 2v21l5-6 4 8 4-2-4-8h7z" fill="white" stroke="#132530" strokeWidth="2" />
  </svg>;

  useEffect(() => {
    if (!playing) return;
    const tick = window.setInterval(() => setTime((current) => Math.min(END - 1, current + WALKTHROUGH_TICK)), WALKTHROUGH_TICK);
    return () => window.clearInterval(tick);
  }, [playing]);
  useEffect(() => { if (time >= END - 1) setPlaying(false); }, [time]);

  function step(index: number) {
    if (index < 0 || index >= FRAMES.length) return;
    setPlaying(false);
    setTime(ENDS[index]! - 1);
  }

  return (
    <section id="trace-practice" className="mac-film" aria-labelledby="mac-film-title">
      <h4 id="mac-film-title" tabIndex={-1}>Watch me trace a connection on a Mac</h4>
      <p>Recreated Mac screen with sample output. It does not open apps, run commands, copy to your clipboard, or send probes.</p>
      <figure className="mac-film-view" aria-label={`Mac demo: ${frame.title}`}>
        <div className="mac-desktop" data-frame={i} aria-hidden="true">
          <div className="mac-menu"><b>{i >= 6 ? 'Safari' : i >= 2 ? 'Terminal' : 'Finder'}</b><span>File　Edit　View</span><span>Mon 10:41</span></div>
          {i === 0 && <div className="mac-wallpaper-label">macOS desktop</div>}
          {i === 1 && <div className="mac-spotlight">
            <div><b>⌕</b> {'Terminal'.slice(0, Math.max(1, Math.ceil(completion * 10)))}<span className="mac-caret" /></div>
            {completion > .63 && <p><kbd>›_</kbd> <strong>Terminal</strong> <small>Application · Return</small></p>}
          </div>}
          {i >= 2 && i <= 5 && <div className="mac-window mac-terminal">
            <div className="mac-titlebar"><i /><i /><i /> <span>alex — zsh — Terminal</span></div>
            <div className="mac-shell">
              <div><span className="mac-prompt">alex@Mac ~ %</span>{' '}
                {i >= 3 && (i === 3 ? COMMAND.slice(0, Math.ceil(completion * COMMAND.length * 1.25)) : COMMAND)}
                {i <= 3 && <span className="mac-caret" />}
              </div>
              {i >= 4 && ROWS.slice(0, visibleRows).map((line, index) => <div key={line} data-highlight={index < selectedRows || undefined}>{line}</div>)}
              {i >= 4 && (i === 5 || completion > .9) && <div className="mac-prompt">alex@Mac ~ %</div>}
            </div>
            {pointer}
          </div>}
          {i >= 6 && <div className="mac-window mac-browser">
            <div className="mac-titlebar"><i /><i /><i /> <span>CloudBench — Safari</span></div>
            <div className="mac-browser-content">
              <strong>Inspect your traceroute</strong>
              {i === 6 ? <><span>Traceroute output</span><pre>{completion > .25 ? SAMPLE : ' '}</pre><b className="mac-demo-button">Inspect trace</b></>
                : <><span>Sample trace · illustrative data</span><div className="mac-demo-hops"><span>Hop 1 · reply</span><b>Hop 2 · no replies</b><span>Hop 3 · reply</span></div><div className="mac-demo-detail">Selected hop 2<br />*　*　*　No reply shown</div></>}
            </div>
            {pointer}
          </div>}
          <div className="mac-dock"><i>◒</i><i>⌖</i><i>›_</i></div>
          {i < 2 && pointer}
          <span className="mac-keystroke">{frame.keys}</span>
        </div>
        <figcaption aria-live="polite"><strong>{i + 1} / {FRAMES.length} · {frame.title}</strong> {frame.caption}</figcaption>
      </figure>
      <div className="atlas-trace-actions mac-film-controls">
        <button type="button" className="trace-primary" onClick={() => {
          if (time >= END - 1) setTime(0);
          setPlaying(!playing);
        }}>{playing ? 'Pause walkthrough' : 'Play walkthrough'}</button>
        <button type="button" aria-disabled={i === 0} onClick={() => step(i - 1)}>Previous frame</button>
        <button type="button" aria-disabled={i === FRAMES.length - 1} onClick={() => step(i + 1)}>Next frame</button>
        <button type="button" onClick={() => { setTime(0); setPlaying(true); }}>Replay from start</button>
        <button type="button" onClick={() => { setPlaying(false); onInspect(SAMPLE); }}>Inspect this sample</button>
      </div>
    </section>
  );
}
