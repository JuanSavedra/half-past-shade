import { describe, expect, it } from 'vitest';
import { mapFootsteps } from '../src/audio/footsteps.js';
import { PLAYER, VIEW } from '../src/config.js';
import { createPlayer, stepPlayer } from '../src/player/movement.js';

const landingDistance = (Math.PI * PLAYER.speed) / VIEW.walkFrequency;
const playerAt = (distance, moving = true) => ({ ...createPlayer(), distance, moving });
const step = [{ type: 'play', cue: 'footstep' }];

describe('distance-driven footstep feedback', () => {
  it('waits for a landing and emits once when a foot reaches the floor', () => {
    expect(mapFootsteps(0, playerAt(landingDistance * 0.9), true)).toEqual([]);
    expect(mapFootsteps(landingDistance * 0.9, playerAt(landingDistance * 1.01), true)).toEqual(step);
    expect(mapFootsteps(landingDistance * 1.01, playerAt(landingDistance * 1.1), true)).toEqual([]);
    expect(mapFootsteps(landingDistance * 1.9, playerAt(landingDistance * 2.01), true)).toEqual(step);
  });

  it('stays silent without movement, during suspension, and across reset distance jumps', () => {
    expect(mapFootsteps(0, playerAt(landingDistance * 2, false), true)).toEqual([]);
    expect(mapFootsteps(0, playerAt(landingDistance * 2), false)).toEqual([]);
    expect(mapFootsteps(landingDistance * 4, playerAt(0), true)).toEqual([]);
    expect(mapFootsteps(landingDistance, playerAt(landingDistance), true)).toEqual([]);
    // A resume uses the current frame's distance, so it cannot replay suspended landings.
    expect(mapFootsteps(landingDistance * 2.1, playerAt(landingDistance * 2.2), true)).toEqual([]);
  });

  it('does not turn a delayed frame into a burst of queued footsteps', () => {
    expect(mapFootsteps(0, playerAt(landingDistance * 5), true)).toEqual(step);
  });

  it.each([30, 60, 144])('keeps the same landing count at %i frames per second', (fps) => {
    let player = createPlayer();
    let count = 0;
    for (let i = 0; i < fps * 2; i++) {
      const next = stepPlayer(player, { x: 1, y: 0, timeMode: false }, 1 / fps);
      count += mapFootsteps(player.distance, next, true).length;
      player = next;
    }
    expect(count).toBe(7);
  });

  it('stays silent when movement is held against a solid wall', () => {
    const player = { ...createPlayer({ x: -PLAYER.radius - 0.5, y: 0 }), distance: landingDistance * 0.99 };
    const next = stepPlayer(player, { x: 1, y: 0, timeMode: false }, 1 / 60, [{ x: 0, y: 0, w: 1, d: 20 }]);
    expect(next.moving).toBe(false);
    expect(mapFootsteps(player.distance, next, true)).toEqual([]);
  });
});
