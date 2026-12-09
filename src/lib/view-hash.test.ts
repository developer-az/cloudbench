import { describe, expect, it } from 'vitest';
import { hashView } from '../App';

describe('hashView', () => {
  it.each([
    ['#glossary-title', 'scenarios'],
    ['#workload', 'compare'],
    ['#learn-light', 'learn'],
    ['#method-sandbox', 'method'],
    ['', 'ciena'],
    ['#showcase-timeline', 'ciena'],
    ['#not-a-view', 'optical'],
  ])('routes "%s" to %s', (hash, view) => {
    expect(hashView(hash)).toBe(view);
  });
});
