import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config.js';
import { createSession, stepSession } from '../../src/game/session.js';
import {
  FIXED_STEP_SECONDS,
  fixtureFromLevel,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
} from '../helpers/level-harness.js';

const fixture = () => loadRegisteredLevel('leaving-the-cave');
const H0 = 9;
const TRAIL_Y = 3.4;
const TRAIL_EAST = 13;
const TRAIL_WEST = -15;

const withoutVegetation = () => fixtureFromLevel({ ...fixture().level, id: 'no-vegetation', trees: [], bushes: [] });
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

describe('Stage 1: Leaving the Cave', () => {
  it('starts at 09:00 with a static route from the cave to the forest exit', () => {
    const stage = fixture();
    expect(stage.window.min).toBe(H0);
    expect(staticRoute(stage, sampleWorld(stage, H0))).not.toBeNull();
  });

  it('completes with movement alone, ending on the initial clock step', () => {
    const stage = fixture();
    expect(stage.level.solution.every((step) => Object.keys(step).join() === 'walkTo')).toBe(true);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.step).toBe(0);
    expect(result.hourTrace.every((hour) => hour === H0)).toBe(true);
  });

  it('depends on the vegetation shade outside the cave', () => {
    const stage = withoutVegetation();
    expect(staticRoute(stage, sampleWorld(stage, H0))).toBeNull();
  });

  it('keeps a 3-unit shaded, collision-clear trail at the start hour', () => {
    const stage = fixture();
    const sample = sampleWorld(stage, H0);
    for (let x = TRAIL_WEST; x <= TRAIL_EAST; x += 0.25) {
      for (let offset = -1.5; offset <= 1.5; offset += 0.25) {
        const point = { x, y: TRAIL_Y + offset };
        expect(sample.isSafe(point), `shade at ${x}, ${point.y}`).toBe(true);
        const blocked = sample.colliders.some(
          (part) =>
            Math.abs(point.x - part.x) < part.w / 2 + PLAYER.radius &&
            Math.abs(point.y - part.y) < part.d / 2 + PLAYER.radius,
        );
        // East of this the corridor narrows into the cave doorway, which only needs footprint clearance.
        if (x < 8.5) expect(blocked, `clearance at ${x}, ${point.y}`).toBe(false);
      }
    }
  });

  it('leaves the clock, position, and safety unchanged during a long idle on the trail', () => {
    const { world } = fixture();
    let session = { ...createSession(world) };
    session = { ...session, player: { ...session.player, x: 0, y: TRAIL_Y } };
    for (let tick = 0; tick < 1200; tick++) {
      const result = stepSession(session, idle, FIXED_STEP_SECONDS, world);
      session = result.session;
      expect(result.events.some((event) => event.type === 'died')).toBe(false);
    }
    expect(session.clock.step).toBe(0);
    expect(session.player).toMatchObject({ x: 0, y: TRAIL_Y });
  });

  it('kills in nearby sunlight while the shaded trail survives', () => {
    const stage = fixture();
    const sample = sampleWorld(stage, H0);
    expect(sample.isSafe({ x: 0, y: TRAIL_Y })).toBe(true);
    expect(sample.isSafe({ x: 5, y: 8 })).toBe(false);
    const result = replaySolution(stage, {
      solution: [{ walkTo: [14, 3.4] }, { walkTo: [5, 3.4] }, { walkTo: [5, 8] }],
    });
    expect(result.died).toBe(true);
  });

  it('cannot be completed by holding time at the start, and rewinding restores the route', () => {
    const stage = fixture();
    const held = replaySolution(stage, { solution: [{ advanceTo: stage.window.max }, { rewindTo: H0 }] });
    expect(held.completed).toBe(false);
    expect(held.died).toBe(false);
    const restored = replaySolution(stage, {
      solution: [{ advanceTo: 12 }, { rewindTo: H0 }, ...stage.level.solution],
    });
    expect(restored.completed).toBe(true);
  });
});
