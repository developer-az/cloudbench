/** The Mac walkthrough as one continuous timeline. Every picture is a function of the time in milliseconds. */
export const COMMAND = 'traceroute -n example.test';

/** Output in the order a Mac prints it: rows fill in probe by probe, and each * waits for its timeout. */
const PRINTED: ReadonlyArray<readonly [at: number, text: string]> = [
  [12000, 'traceroute to example.test (203.0.113.8), 64 hops max, 40 byte packets\n'],
  [12450, ' 1  192.168.1.1  1.138 ms'], [12570, '  1.219 ms'], [12690, '  1.171 ms\n'],
  [12810, ' 2'], [13900, '  *'], [15000, '  *'], [16100, '  *\n'],
  [16260, ' 3  203.0.113.8  14.284 ms'], [16420, '  14.321 ms'], [16580, '  14.302 ms'],
];
export const SAMPLE = PRINTED.map(([, text]) => text).join('');
export const printedBy = (time: number) => PRINTED.filter(([at]) => at <= time).map(([, text]) => text).join('');

export const AT = {
  spotlight: 2300, searching: 2900, launch: 5000, prompt: 5900, command: 7700, enter: 11300, done: 16900,
  drag: 19200, dropped: 21400, copy: 22200, switcher: 23900, browser: 24900, focus: 26500, paste: 27300,
  inspect: 29900, hop: 32300, end: 36500,
};

export const SCENES = [
  { from: 0, still: 2200, title: 'Start on the desktop', caption: 'CloudBench is open in my browser. I press Command and Space together to open Spotlight.' },
  { from: AT.spotlight, still: 4700, title: 'Search in Spotlight', caption: 'I type Terminal. The app is the first result, so I press Return.' },
  { from: AT.launch, still: 7100, title: 'Launch Terminal', caption: 'Terminal opens over the browser. I click inside it. The prompt means it is ready for a command.' },
  { from: 7500, still: 11200, title: 'Type the command', caption: 'I type traceroute, then -n to skip name lookups, then the destination. Return starts it.' },
  { from: 11500, still: 17300, title: 'Wait for replies', caption: 'Rows arrive one at a time. Each star on hop 2 is a probe that timed out. Hop 3 still answers, and the prompt comes back.' },
  { from: 17900, still: 22300, title: 'Select and copy', caption: 'I drag from the first word of the output to the end of the last hop, then press Command-C.' },
  { from: 23300, still: 28300, title: 'Switch back and paste', caption: 'Command-Tab brings the browser back. I click the Traceroute output box and press Command-V.' },
  { from: 28700, still: AT.end, title: 'Inspect a hop', caption: 'I choose Inspect trace and open hop 2. It shows unanswered probes, not a confirmed break or a place on a map.' },
] as const;
export const sceneAt = (time: number) => Math.max(0, SCENES.filter((scene) => scene.from <= time).length - 1);

/** How much of a word is typed: uneven, like hands, but the same on every run. */
export function typed(text: string, start: number, time: number, pace: number): string {
  let at = start;
  let count = 0;
  while (count < text.length && at <= time) {
    at += pace + (count * 53) % 70 - 35 + (text[count] === ' ' ? 110 : 0);
    count++;
  }
  return text.slice(0, count);
}

/** Keys on show: lit while pressed, gone shortly after. */
const KEYS: ReadonlyArray<readonly [at: number, keys: readonly string[]]> = [
  [AT.spotlight, ['⌘', 'Space']], [AT.launch, ['Return']], [AT.enter, ['Return']], [AT.copy, ['⌘', 'C']],
  [AT.switcher, ['⌘', 'Tab']], [AT.paste, ['⌘', 'V']],
];
export function keysAt(time: number) {
  const press = KEYS.find(([at]) => time >= at - 750 && time < at + 850);
  return press ? { keys: press[1], down: time >= press[0] - 200 && time < press[0] + 260 } : null;
}

/** Pointer moves. Each ends on a part of the picture, by name and a fraction of its width and height. */
type Spot = readonly [cue: string, x: number, y: number];
const MOVES: ReadonlyArray<{ at: number; lasts: number; to: Spot }> = [
  { at: -1, lasts: 1, to: ['output', .72, .7] },
  { at: 300, lasts: 1300, to: ['output', .5, .3] },
  { at: 5700, lasts: 1000, to: ['shell', .55, .5] },
  { at: 11900, lasts: 1100, to: ['shell', .8, .8] },
  { at: 17900, lasts: 1050, to: ['row-0', 0, .5] },
  { at: AT.drag, lasts: AT.dropped - AT.drag, to: ['output-end', 1, .5] },
  { at: 25200, lasts: 1050, to: ['output', .4, .45] },
  { at: 28500, lasts: 1100, to: ['inspect', .5, .55] },
  { at: 30900, lasts: 1100, to: ['hop-2', .35, .55] },
  { at: 33000, lasts: 1000, to: ['hop-2', .8, 2.1] },
];
const ease = (p: number) => p < .5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
export function pointerAt(time: number): { from: Spot; to: Spot; progress: number } {
  const i = Math.max(0, MOVES.filter((move) => move.at <= time).length - 1);
  const move = MOVES[i]!;
  return { from: MOVES[Math.max(0, i - 1)]!.to, to: move.to, progress: ease(Math.min(1, (time - move.at) / move.lasts)) };
}
/** The selection follows the pointer down the rows and is complete when the button is let go. */
export function selectedOf(rows: readonly string[], time: number): number[] {
  if (time < AT.drag) return rows.map(() => 0);
  const p = ease(Math.min(1, (time - AT.drag) / (AT.dropped - AT.drag)));
  const row = Math.min(rows.length - 1, Math.floor(p * rows.length));
  return rows.map((text, i) => i < row || p === 1 ? text.length : i === row ? Math.round(text.length * p) : 0);
}

const CLICKS = [6900, AT.focus, AT.inspect, AT.hop];
/** 0–1 through the ring drawn at a click; null otherwise. Held while the button stays down for the drag. */
export function clickAt(time: number): number | null {
  if (time >= AT.drag && time < AT.dropped) return .35;
  const click = CLICKS.find((at) => time >= at && time < at + 480);
  return click === undefined ? null : (time - click) / 480;
}
