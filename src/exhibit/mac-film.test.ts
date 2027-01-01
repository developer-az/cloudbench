import { describe, expect, it } from 'vitest';
import { parseTrace } from '../lib/traceroute';
import { AT, clickAt, COMMAND, keysAt, pointerAt, printedBy, SAMPLE, SCENES, sceneAt, selectedOf, typed } from './mac-film';

describe('Mac walkthrough timeline', () => {
  it('keeps the pointer continuous: every move starts where the last one ended', () => {
    for (let time = 0; time < AT.end; time += 16) {
      const [a, b] = [pointerAt(time), pointerAt(time + 16)];
      if (a.to !== b.to) {
        expect(a.progress).toBe(1);
        expect(b.from).toBe(a.to);
        expect(b.progress).toBeLessThan(.01);
      } else expect(b.progress - a.progress).toBeLessThan(.06);
    }
  });
  it('finishes typing before Return, and printing before the prompt and the drag', () => {
    expect(typed('Terminal', AT.searching, AT.launch - 750, 130)).toBe('Terminal');
    expect(typed(COMMAND, AT.command, AT.enter - 200, 105)).toBe(COMMAND);
    expect(printedBy(AT.enter)).toBe('');
    expect(printedBy(14500).split('\n').at(-1)).toBe(' 2  *');
    expect(printedBy(AT.done)).toBe(SAMPLE);
    const rows = SAMPLE.split('\n');
    expect(selectedOf(rows, AT.drag - 1)).toEqual([0, 0, 0, 0]);
    expect(selectedOf(rows, AT.dropped)).toEqual(rows.map((row) => row.length));
  });
  it('shows a press for every shortcut and a ring for every click', () => {
    for (const at of [AT.spotlight, AT.launch, AT.enter, AT.copy, AT.switcher, AT.paste]) expect(keysAt(at)?.down).toBe(true);
    for (const at of [AT.focus, AT.inspect, AT.hop]) {
      expect(clickAt(at)).not.toBeNull();
      expect(pointerAt(at).progress).toBe(1);
    }
  });
  it('plays sample output the real inspector can read, and every still belongs to its scene', () => {
    const trace = parseTrace(SAMPLE);
    expect(trace.hops.map((hop) => hop.probes.length)).toEqual([3, 3, 3]);
    expect(trace.destinationReply).toBe(3);
    SCENES.forEach((scene, i) => expect(sceneAt(scene.still)).toBe(i));
  });
});
