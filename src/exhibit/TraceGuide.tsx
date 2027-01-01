import { useRef, useState } from 'react';
import { TracePractice, type TraceOS } from './TracePractice';
import { MacTraceWalkthrough } from './MacTraceWalkthrough';

const HOST = 'cloudbench-git-feat-trace-inspector-developer-azs-projects.vercel.app';
const SYSTEMS = {
  Windows: {
    open: <>Open <strong>Start</strong>, type <strong>Command Prompt</strong>, then open it.</>,
    command: `tracert /d ${HOST}`,
    tool: <><a href="https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/tracert" rel="noreferrer" target="_blank"><code>tracert /d</code></a> sends ICMP probes and skips name lookups for each hop. For an authorized IPv6 target, use <code>tracert /d /6</code> before the target.</>,
  },
  macOS: {
    open: <>Press <kbd>⌘ Space</kbd>, type <strong>Terminal</strong>, then press <kbd>Return</kbd>. Or use Finder → Applications → Utilities → Terminal. <a href="https://support.apple.com/guide/terminal/open-or-quit-terminal-trmld4c92d55/mac" target="_blank" rel="noreferrer">Apple’s Terminal guide</a>.</>,
    command: `traceroute -n ${HOST}`,
    tool: <><code>traceroute -n</code> normally sends UDP probes and skips name lookups for each hop. For an authorized IPv6 target, use <code>traceroute6 -n</code> before the target.</>,
  },
  Linux: {
    open: <>Open the app menu, search for <strong>Terminal</strong>, then open it.</>,
    command: `traceroute -n ${HOST}`,
    tool: <><a href="https://man7.org/linux/man-pages/man8/traceroute.8.html" rel="noreferrer" target="_blank"><code>traceroute -n</code></a> normally sends UDP probes and skips name lookups for each hop. For an authorized IPv6 target, use <code>traceroute -6 -n</code> before the target.</>,
  },
};

export function TraceGuide({ onPracticePaste }: { onPracticePaste: (output: string) => void }) {
  const [os, setOS] = useState<TraceOS>('Windows');
  const [message, setMessage] = useState('');
  const commandBox = useRef<HTMLTextAreaElement>(null);
  const { open, command, tool } = SYSTEMS[os];

  return (
    <section className="trace-guide" aria-labelledby="trace-guide-title">
      <h4 id="trace-guide-title">Run your own trace</h4>
      <p className="trace-lede">On a phone? Try the sample above, or paste or import a trace saved on a computer.</p>
      <MacTraceWalkthrough onInspect={onPracticePaste} />
      <div className="trace-run">
        <fieldset id="trace-os" className="trace-os">
          <legend>Your computer’s operating system</legend>
          {(Object.keys(SYSTEMS) as TraceOS[]).map((name) => <label key={name}>
            <input type="radio" name="trace-os" value={name} checked={os === name} onChange={() => { setOS(name); setMessage(''); }} />
            <span>{name}</span>
          </label>)}
        </fieldset>
        <ol className="trace-guide-steps">
          <li><strong>Open a terminal.</strong> <p>{open}</p></li>
          <li data-wide>
            <strong>Run one command.</strong> <p>Copy the line, paste it into the terminal, then press <kbd>Enter</kbd>.</p>
            <div className="trace-command">
              <label htmlFor="trace-command">Command for {os} · CloudBench preview</label>
              <textarea id="trace-command" ref={commandBox} rows={3} value={command} readOnly spellCheck={false} onFocus={(event) => event.target.select()} />
              <button type="button" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(command);
                  setMessage('Command copied. Paste it into your terminal and press Enter.');
                } catch {
                  commandBox.current?.focus();
                  commandBox.current?.select();
                  setMessage('Command selected. Press Ctrl+C (Windows/Linux) or ⌘C (Mac) to copy it.');
                }
              }}>Copy command</button>
            </div>
            <p role="status">{message}</p>
            {os === 'Linux' && <p>If it says “command not found,” look for the <code>traceroute</code> package in your distribution’s package manager, or ask your administrator. You can use the sample without installing anything.</p>}
            <details className="atlas-list">
              <summary>Command options and other destinations</summary>
              <p>{tool} To use another destination, replace only the last word with a hostname or IP address you’re authorized to trace. Leave out <code>https://</code> and any page path. A web host can work in your browser even if its routers don’t answer traceroute.</p>
            </details>
          </li>
          <li><strong>Wait for the prompt to return.</strong> <p>Rows can arrive slowly. Asterisks mean no reply before the timeout. To stop early, press <kbd>Ctrl+C</kbd> in the terminal; you can still inspect the partial output.</p></li>
          <li><strong>Copy the output, then paste it in the box above.</strong> <p>Select from the destination header (<code>{os === 'Windows' ? 'Tracing route to…' : 'traceroute to…'}</code>) through the last hop, including timeout rows. Copy using the terminal’s Copy menu or shortcut. Back here, paste into <strong>Traceroute output</strong> and choose <strong>Inspect trace</strong>, or save the output as plain text and import it.</p></li>
        </ol>
        <TracePractice key={os} os={os} onPaste={onPracticePaste} />
      </div>
    </section>
  );
}
