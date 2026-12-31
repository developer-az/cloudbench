import { useEffect, useRef, useState } from 'react';

export type TraceOS = 'macOS' | 'Windows' | 'Linux';
const UNIX_OUTPUT = `traceroute to example.test (203.0.113.8), 30 hops max, 60 byte packets
 1  192.168.1.1  1.138 ms  1.219 ms  1.171 ms
 2  *  *  *
 3  203.0.113.8  14.284 ms  *  14.321 ms`;
const WINDOWS_OUTPUT = `Tracing route to example.test [203.0.113.8]
over a maximum of 30 hops:
  1    <1 ms    1 ms    1 ms  192.168.1.1
  2     *        *       *    Request timed out.
  3    14 ms     *      14 ms  203.0.113.8
Trace complete.`;
const STEPS = ['Open', 'Find terminal', 'Enter command', 'Select output', 'Paste'] as const;

export function TracePractice({ os, onPaste }: { os: TraceOS; onPaste: (output: string) => void }) {
  const [step, setStep] = useState(0);
  const [finder, setFinder] = useState(false);
  const [command, setCommand] = useState('');
  const output = useRef<HTMLTextAreaElement>(null);
  const entry = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const terminal = os === 'Windows' ? 'Command Prompt' : 'Terminal';
  const example = os === 'Windows' ? 'tracert /d example.test' : 'traceroute -n example.test';
  const sample = os === 'Windows' ? WINDOWS_OUTPUT : UNIX_OUTPUT;
  useEffect(() => {
    if (step > 0 && step < 4) screen.current?.focus({ preventScroll: true });
  }, [step]);
  return (
    <section id="trace-practice" className="trace-practice" aria-labelledby="trace-practice-title">
      <h5 id="trace-practice-title" tabIndex={-1}>Practice on {os}</h5>
      <p>Sandbox · Sample output, no shell or network access. This does not open apps or run commands on your computer.</p>
      <ol className="trace-practice-steps" aria-label="Practice progress">
        {STEPS.map((name, i) => <li key={name} aria-current={step === i ? 'step' : undefined}>{i + 1}. {name}</li>)}
      </ol>
      <div className="trace-practice-screen" ref={screen} tabIndex={-1} role="group" aria-label={`${os} practice, step ${step + 1}: ${STEPS[step]}`}>
        <p className="trace-window-bar">{step < 2 ? finder ? 'Finder' : os === 'macOS' ? 'Spotlight' : os === 'Windows' ? 'Start' : 'Applications' : `${terminal} · Practice terminal`}</p>
        <div className="trace-window-body">
          {step === 0 && <div className="atlas-trace-actions">
            <button type="button" onClick={() => { setFinder(false); setStep(1); }}>
              {os === 'macOS' ? 'Open Spotlight (⌘ Space)' : os === 'Windows' ? 'Open Start' : 'Open app menu'}
            </button>
            {os === 'macOS' && <button type="button" onClick={() => { setFinder(true); setStep(1); }}>Open Finder instead</button>}
          </div>}
          {step === 1 && <>
            <p>{finder ? 'Applications → Utilities' : `Search for ${terminal}.`}</p>
            <button type="button" onClick={() => setStep(2)}>Open {terminal}</button>
          </>}
          {step === 2 && <form className="trace-practice-command" onSubmit={(event) => {
            event.preventDefault();
            if (command.trim() === example) setStep(3);
          }}>
            <label htmlFor="trace-example-command">Enter <code>{example}</code> to display the fixed sample.</label>
            <input ref={entry} id="trace-example-command" value={command} spellCheck={false} autoComplete="off"
              onChange={(event) => setCommand(event.target.value)} />
            <div className="atlas-trace-actions">
              <button type="button" onClick={() => { setCommand(example); entry.current?.focus(); }}>Insert example command</button>
              <button type="submit" disabled={command.trim() !== example}>Run sample command</button>
            </div>
          </form>}
          {step >= 3 && <>
            <label htmlFor="trace-practice-output">Sample terminal output · include the destination header</label>
            <textarea id="trace-practice-output" ref={output} readOnly rows={7} value={sample} />
            <div className="atlas-trace-actions">
              <button type="button" onClick={() => {
                output.current?.focus();
                output.current?.select();
                setStep(4);
              }}>Select sample output</button>
              <button type="button" disabled={step !== 4} onClick={() => onPaste(sample)}>Paste sample into inspector</button>
            </div>
          </>}
        </div>
      </div>
      {step > 0 && <button className="trace-practice-reset" type="button" onClick={() => {
        setCommand('');
        setStep(0);
        screen.current?.focus({ preventScroll: true });
      }}>Restart practice</button>}
    </section>
  );
}
