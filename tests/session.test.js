import { describe, expect, it } from 'vitest';
import { CLOCK, DEATH, PLAYER } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';
import { getSunState } from '../src/time/sun.js';
import { buildCastleLayout } from '../src/world/castle-layout.js';
import yard from '../levels/castle-courtyard.json';

const shelterShadow = {
  polygon: [
    { x: -2, y: -2 },
    { x: 2, y: -2 },
    { x: 2, y: 2 },
    { x: -2, y: 2 },
  ],
};
const idleInput = { movement: { x: 0, y: 0, timeMode: false }, advancingTime: false, restart: false };
const shiftInput = { ...idleInput, movement: { x: 1, y: 0, timeMode: true }, advancingTime: true };

function testWorld(shadowsAt = () => [shelterShadow]) {
  return { start: { x: 0, y: 0 }, colliders: [], shadowField: { update: shadowsAt } };
}

function exposedSession(world) {
  const initial = createSession(world);
  return { ...initial, player: { ...initial.player, x: 3 } };
}

describe('safe castle courtyard start', () => {
  it('starts beneath a roof, inside the dawn shadow, and clear of all solid footprints', () => {
    const structures = buildCastleLayout(yard);
    const shadowField = createShadowField(structures.parts, yard.bounds);
    const world = { start: yard.start, bounds: yard.bounds, colliders: structures.colliders, shadowField };
    const session = createSession(world);
    expect(session.player.x).toBe(yard.start.x);
    expect(session.player.y).toBe(yard.start.y);
    expect(session.clock.hour).toBe(6);
    expect(isPointInShadow(session.player, session.shadows)).toBe(true);
    expect(
      structures.parts.some(
        (part) =>
          part.role === 'roof' &&
          Math.abs(session.player.x - part.x) < part.w / 2 &&
          Math.abs(session.player.y - part.y) < part.d / 2,
      ),
    ).toBe(true);
    for (const part of structures.colliders) {
      const x = Math.max(0, Math.abs(session.player.x - part.x) - part.w / 2);
      const y = Math.max(0, Math.abs(session.player.y - part.y) - part.d / 2);
      expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(PLAYER.radius);
    }
    expect(stepSession(session, idleInput, 1 / 60, world).session.phase).toBe('alive');

    let current = session;
    for (let frame = 0; frame < 24 * 60; frame++) {
      current = stepSession(current, shiftInput, 1 / 60, world).session;
      expect(current.phase).toBe('alive');
    }
    expect(current.clock.hour).toBeCloseTo(6);
  });
});

describe('sun exposure and death', () => {
  it('allows entering sunlight, then starts death as soon as the center is outside shadow', () => {
    const world = testWorld();
    const initial = createSession(world);
    const input = { ...idleInput, movement: { x: 1, y: 0, timeMode: false } };
    const result = stepSession(initial, input, 3 / PLAYER.speed, world);
    expect(result.session.player.x).toBeCloseTo(3);
    expect(result.session.phase).toBe('dying');
    expect(result.session.player.moving).toBe(false);
    expect(result.died).toBe(true);
    expect(result.reset).toBe(false);
    expect(initial.player.x).toBe(0);
  });

  it('keeps the player alive when only an edge probe is exposed or the center touches the boundary', () => {
    const world = testWorld();
    const initial = createSession(world);
    const edgeOnly = { ...initial, player: { ...initial.player, x: 1.9 } };
    expect(isPointInShadow({ x: 1.9 + PLAYER.radius * PLAYER.sampleRadiusFactor, y: 0 }, initial.shadows)).toBe(false);
    expect(stepSession(edgeOnly, idleInput, 0.1, world).session.phase).toBe('alive');
    const boundary = { ...initial, player: { ...initial.player, x: 2 } };
    expect(stepSession(boundary, idleInput, 0.1, world).session.phase).toBe('alive');
  });

  it('detects exposure while standing still, including when Shift moves the shadow away', () => {
    const world = testWorld((sun) => (sun.hour === CLOCK.startHour ? [shelterShadow] : []));
    const initial = createSession(world);
    const result = stepSession(initial, shiftInput, 0.1, world);
    expect(result.session.player.x).toBe(initial.player.x);
    expect(result.session.player.y).toBe(initial.player.y);
    expect(result.session.clock.hour).toBeGreaterThan(initial.clock.hour);
    expect(result.died).toBe(true);
    const stillWorld = testWorld();
    expect(stepSession(exposedSession(stillWorld), idleInput, 0, stillWorld).died).toBe(true);
  });

  it('locks movement and the world clock during death and emits the death event only once', () => {
    const world = testWorld();
    const death = stepSession(exposedSession(world), idleInput, 0, world);
    const result = stepSession(death.session, shiftInput, DEATH.durationSeconds / 2, world);
    expect(result.session.phase).toBe('dying');
    expect(result.session.player).toEqual(death.session.player);
    expect(result.session.clock).toEqual(death.session.clock);
    expect(result.session.sun).toBe(death.session.sun);
    expect(result.session.shadows).toBe(death.session.shadows);
    expect(result.died).toBe(false);
    expect(result.reset).toBe(false);
  });

  it('does not kill the player without a sun at night, but does at the next exposed sunrise', () => {
    const world = testWorld(() => []);
    const initial = createSession(world);
    const night = { ...initial, clock: { hour: 18 }, sun: getSunState(18) };
    expect(stepSession(night, idleInput, 0.1, world).session.phase).toBe('alive');
    const beforeDawn = { ...initial, clock: { hour: 5.99 }, sun: getSunState(5.99) };
    expect(stepSession(beforeDawn, shiftInput, 0.02 / CLOCK.hoursPerSecond, world).died).toBe(true);
  });

  it('keeps a started death irreversible even if a later shadow query would be safe', () => {
    const world = testWorld();
    const death = stepSession(exposedSession(world), idleInput, 0, world).session;
    const covered = {
      ...death,
      shadows: [
        {
          polygon: [
            { x: -10, y: -10 },
            { x: 10, y: -10 },
            { x: 10, y: 10 },
            { x: -10, y: 10 },
          ],
        },
      ],
    };
    expect(stepSession(covered, idleInput, DEATH.durationSeconds / 2, world).session.phase).toBe('dying');
  });
});

describe('death and manual reset', () => {
  it('restores the complete initial logical state at the end of the short death timer', () => {
    const world = testWorld();
    const initial = createSession(world);
    const away = {
      ...exposedSession(world),
      clock: { hour: 15 },
      sun: getSunState(15),
      player: { ...initial.player, x: 3, heading: 2, distance: 20, moving: true },
    };
    const death = stepSession(away, idleInput, 0, world).session;
    const halfway = stepSession(death, idleInput, DEATH.durationSeconds / 2, world);
    expect(halfway.reset).toBe(false);
    const reset = stepSession(halfway.session, shiftInput, DEATH.durationSeconds / 2, world);
    expect(reset.reset).toBe(true);
    expect(reset.died).toBe(false);
    expect(reset.session).toEqual(initial);
    expect(reset.session.player).not.toBe(initial.player);
    expect(stepSession(reset.session, idleInput, 0, world).died).toBe(false);
  });

  it.each(['alive', 'dying'])('lets R restore the initial state immediately while %s', (phase) => {
    const world = testWorld();
    const session = { ...exposedSession(world), phase, deathElapsed: DEATH.durationSeconds / 2 };
    const reset = stepSession(session, { ...shiftInput, restart: true }, 1, world);
    expect(reset.reset).toBe(true);
    expect(reset.session).toEqual(createSession(world));
  });

  it.each([30, 144])('completes death in under half a second at %s frames per second', (frameRate) => {
    const world = testWorld();
    let session = stepSession(exposedSession(world), idleInput, 0, world).session;
    let elapsed = 0;
    while (session.phase === 'dying' && elapsed < 1) {
      session = stepSession(session, idleInput, 1 / frameRate, world).session;
      elapsed += 1 / frameRate;
    }
    expect(session.phase).toBe('alive');
    expect(elapsed).toBeGreaterThanOrEqual(DEATH.durationSeconds);
    expect(elapsed).toBeLessThan(DEATH.durationSeconds + 1 / frameRate + 1e-9);
    expect(elapsed).toBeLessThan(0.5);
  });

  it('ignores negative timer durations and resets after a long frame', () => {
    const world = testWorld();
    const death = stepSession(exposedSession(world), idleInput, 0, world).session;
    expect(stepSession(death, idleInput, -1, world).session.deathElapsed).toBe(0);
    expect(stepSession(death, idleInput, 10, world).session).toEqual(createSession(world));
  });
});
