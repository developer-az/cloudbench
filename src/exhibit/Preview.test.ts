import { describe, expect, it } from 'vitest';
import { PREVIEWS } from './Preview';
import { REFERENCE_STOPS, resolveExhibitTarget, STORY_STOPS } from './router';

const files = Object.keys(import.meta.glob('../../public/previews/*.{mp4,webp}', { query: '?url' }));

describe('previews', () => {
  it('has a recording, a still and a line for every chapter, and every one opens something', () => {
    for (const stop of [...STORY_STOPS, ...REFERENCE_STOPS]) expect(PREVIEWS[stop.hash], stop.hash).toBeTruthy();
    for (const [hash, { clip, text }] of Object.entries(PREVIEWS)) {
      for (const type of ['mp4', 'webp']) expect(files).toContain(`../../public/previews/${clip}.${type}`);
      expect(text).toMatch(/\.$/);
      expect(resolveExhibitTarget(hash).act).not.toBe('exhibit-top');
    }
  });
});
