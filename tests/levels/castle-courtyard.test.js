import { describe, expect, it } from 'vitest';
import { loadRegisteredLevel, replaySolution } from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('castle-courtyard');

describe('castle courtyard', () => {
  it('spans a whole day, so the cloister start is protected around the clock', () => {
    expect(fixture.number).toBeNull();
    expect(fixture.startPolicy.safety).toBe('window');
    expect(fixture.window.max - fixture.window.min).toBe(24);
  });

  it('stays alive on the first idle tick', () => {
    const result = replaySolution(fixture, { solution: [{ wait: 1 }] });
    expect(result.failure?.reason).toBe('not-completed');
    expect(result.died).toBe(false);
    expect(result.session.phase).toBe('alive');
  });
});
