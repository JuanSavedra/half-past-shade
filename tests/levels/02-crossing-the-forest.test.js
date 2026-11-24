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
  windowTicks,
} from '../helpers/level-harness.js';

const fixture = () => loadRegisteredLevel('crossing-the-forest');
const H0 = 7;
const H_F = 9.25;
const OBSERVE = { x: 12.5, y: 3.4 };
const EXIT = { x: -17, y: 3.4 };
const CROSSING_Y = 3;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };
const fromObservation = () =>
  fixtureFromLevel({ ...fixture().level, id: 'from-observation', start: OBSERVE, solution: undefined });
const solutionWith = (hour) => [{ walkTo: [OBSERVE.x, OBSERVE.y] }, { advanceTo: hour }, { walkTo: [EXIT.x, EXIT.y] }];

describe('Stage 2: Crossing the Forest', () => {
  it('has no static route at the start hour, including around the crossing', () => {
    const stage = fixture();
    expect(staticRoute(stage, sampleWorld(stage, H0))).toBeNull();
    const observation = fromObservation();
    expect(staticRoute(observation, sampleWorld(observation, H0))).toBeNull();
  });

  it('opens routes from the start and the observation pocket at the target hour', () => {
    const stage = fixture();
    expect(staticRoute(stage, sampleWorld(stage, H_F))).not.toBeNull();
    const observation = fromObservation();
    expect(staticRoute(observation, sampleWorld(observation, H_F))).not.toBeNull();
  });

  it('solves with exactly one forward clock segment and no rewind or interaction', () => {
    const stage = fixture();
    expect(stage.level.solution.filter((step) => 'advanceTo' in step)).toHaveLength(1);
    expect(stage.level.solution.some((step) => 'rewindTo' in step || 'interact' in step)).toBe(false);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('keeps the observation pocket safe at every tick of the window', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) expect(sampleWorld(stage, hour).isSafe(OBSERVE), `${hour}`).toBe(true);
    const result = replaySolution(stage, {
      solution: [{ walkTo: [OBSERVE.x, OBSERVE.y] }, { advanceTo: stage.window.max }, { rewindTo: H0 }],
    });
    expect(result.died).toBe(false);
  });

  it.each([H_F - 0.25, H_F + 0.25])('completes with the advance target at %s', (hour) => {
    const result = replaySolution(fixture(), { solution: solutionWith(hour) });
    expect(result.completed).toBe(true);
  });

  it.each([H_F - 0.25, H_F, H_F + 0.25])('keeps a 3-unit shaded, clear crossing at %s', (hour) => {
    const stage = fixture();
    const sample = sampleWorld(stage, hour);
    for (let x = -15; x <= 9.5; x += 0.25) {
      for (let offset = -1.5; offset <= 1.5; offset += 0.25) {
        const point = { x, y: CROSSING_Y + offset };
        expect(sample.isSafe(point), `shade at ${x}, ${point.y}`).toBe(true);
        const blocked = sample.colliders.some(
          (part) =>
            Math.abs(point.x - part.x) < part.w / 2 + PLAYER.radius &&
            Math.abs(point.y - part.y) < part.d / 2 + PLAYER.radius,
        );
        expect(blocked, `clearance at ${x}, ${point.y}`).toBe(false);
      }
    }
  });

  it('never opens the route or completes during a long idle at the start hour', () => {
    const { world } = fixture();
    let session = createSession(world);
    session = { ...session, player: { ...session.player, ...OBSERVE } };
    for (let tick = 0; tick < 1200; tick++) {
      const result = stepSession(session, idle, FIXED_STEP_SECONDS, world);
      session = result.session;
      expect(result.events.some((event) => event.type === 'completed' || event.type === 'died')).toBe(false);
    }
    expect(session.clock.step).toBe(0);
  });
});
