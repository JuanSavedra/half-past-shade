import { describe, expect, it } from 'vitest';
import { CLOCK, DEATH, PLAYER, SIM, SUN } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { hasEvent } from '../src/game/events.js';
import { isPointInShadow } from '../src/shadow/query.js';
import { getSunState } from '../src/time/sun.js';
import { clockHour, hourToClockStep } from '../src/time/clock.js';
import { resolveActions } from '../src/input/actions.js';

const shelterShadow = {
  polygon: [
    { x: -2, y: -2 },
    { x: 2, y: -2 },
    { x: 2, y: 2 },
    { x: -2, y: 2 },
  ],
};
const idleInput = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
const shiftInput = { ...idleInput, movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1 };
const rewindInput = { ...shiftInput, timeDirection: -1 };

function testWorld(shadowsAt = () => [shelterShadow], extra = {}) {
  return { start: { x: 0, y: 0 }, colliders: [], shadowField: { update: shadowsAt }, ...extra };
}

/** Session state at an unwrapped hour of the world window. */
function sessionAt(world, hour) {
  const initial = createSession(world);
  const window = world.time ?? CLOCK.defaultWindow;
  const clock = { step: hourToClockStep(hour, window), limit: null };
  const sun = getSunState(clockHour(clock, window), world.sun);
  return { ...initial, clock, sun, shadows: world.shadowField.update(sun) };
}

/** Edge of the time limit event in a step result, or null. */
function limitEdge(result) {
  return result.events.find((event) => event.type === 'timeLimitReached')?.edge ?? null;
}

function exposedSession(world) {
  const initial = createSession(world);
  return { ...initial, player: { ...initial.player, x: 3 } };
}

describe('simultaneous movement and time changes', () => {
  function walkingInput(shift) {
    const actions = resolveActions({ keys: { down: new Set([shift, 'KeyD']) } });
    return {
      movement: { ...actions.move, timeMode: actions.timeDirection !== 0 },
      timeDirection: actions.timeDirection,
      restart: actions.restart,
    };
  }

  it.each([
    ['ShiftRight', -1],
    ['ShiftLeft', 1],
  ])('moves and changes the world clock together with %s', (shift, direction) => {
    const world = testWorld();
    const initial = sessionAt(world, 9.5);
    const { session, events } = stepSession(initial, walkingInput(shift), SIM.stepSeconds * 6, world);
    expect(session.clock.step).toBe(initial.clock.step + direction * 6);
    expect(session.sun.hour).toBeCloseTo(clockHour(session.clock));
    expect(session.player.x).toBeCloseTo(PLAYER.speed * SIM.stepSeconds * 6);
    expect(session.player.moving).toBe(true);
    expect(session.phase).toBe('alive');
    expect(events).toEqual([]);
  });

  it.each([
    ['ShiftRight', 6, 'min'],
    ['ShiftLeft', 12, 'max'],
  ])('keeps walking when %s reaches its clock limit', (shift, hour, edge) => {
    const world = testWorld(undefined, { time: { min: 6, max: 12 } });
    const initial = sessionAt(world, hour);
    const { session, events } = stepSession(initial, walkingInput(shift), SIM.stepSeconds, world);
    expect(session.clock.step).toBe(initial.clock.step);
    expect(session.player.x).toBeGreaterThan(initial.player.x);
    expect(events).toEqual([{ type: 'timeLimitReached', edge }]);
  });

  it.each(['ShiftRight', 'ShiftLeft'])('preserves solid collisions while %s changes time', (shift) => {
    const world = testWorld(undefined, { colliders: [{ x: PLAYER.radius + 0.1, y: 0, w: 0.2, d: 4 }] });
    const initial = sessionAt(world, 9.5);
    const { session } = stepSession(initial, walkingInput(shift), SIM.stepSeconds * 6, world);
    expect(session.player.x).toBeCloseTo(0);
    expect(session.player.y).toBe(0);
    expect(session.clock.step).not.toBe(initial.clock.step);
    expect(session.phase).toBe('alive');
  });

  it.each(['ShiftRight', 'ShiftLeft'])('checks sunlight at the new position and hour while holding %s', (shift) => {
    const world = testWorld((sun) =>
      sun.hour === 9.5
        ? [shelterShadow]
        : [{ polygon: shelterShadow.polygon.map(({ x, y }) => ({ x: Math.min(x, 0.01), y })) }],
    );
    const initial = sessionAt(world, 9.5);
    const { session, events } = stepSession(initial, walkingInput(shift), SIM.stepSeconds, world);
    expect(session.player.x).toBeGreaterThan(0.01);
    expect(session.clock.step).not.toBe(initial.clock.step);
    expect(session.phase).toBe('dying');
    expect(events).toEqual([{ type: 'died' }]);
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
    expect(result.events).toEqual([{ type: 'died' }]);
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
    const world = testWorld((sun) => (sun.hour === CLOCK.defaultWindow.min ? [shelterShadow] : []));
    const initial = createSession(world);
    const result = stepSession(initial, shiftInput, SIM.stepSeconds, world);
    expect(result.session.player.x).toBe(initial.player.x);
    expect(result.session.player.y).toBe(initial.player.y);
    expect(result.session.clock.step).toBeGreaterThan(initial.clock.step);
    expect(result.events).toContainEqual({ type: 'died' });
    const stillWorld = testWorld();
    expect(stepSession(exposedSession(stillWorld), idleInput, 0, stillWorld).events).toEqual([{ type: 'died' }]);
  });

  it('locks movement and the world clock during death and emits the death event only once', () => {
    const world = testWorld();
    const death = stepSession(exposedSession(world), idleInput, 0, world);
    const result = stepSession(
      death.session,
      { ...shiftInput, movement: { x: 1, y: 0, timeMode: true } },
      DEATH.durationSeconds / 2,
      world,
    );
    expect(result.session.phase).toBe('dying');
    expect(result.session.player).toEqual(death.session.player);
    expect(result.session.clock).toEqual(death.session.clock);
    expect(result.session.sun).toBe(death.session.sun);
    expect(result.session.shadows).toBe(death.session.shadows);
    expect(result.events).toEqual([]);
  });

  it('does not kill the player without a sun at night, but does at the next exposed sunrise', () => {
    const world = testWorld(() => [], { time: { min: 4, max: 8 } });
    const night = createSession(world);
    expect(night.sun.isDaytime).toBe(false);
    expect(stepSession(night, idleInput, 0.1, world).session.phase).toBe('alive');
    const beforeDawn = sessionAt(world, 6 - 1 / 60);
    expect(beforeDawn.sun.isDaytime).toBe(false);
    expect(stepSession(beforeDawn, idleInput, 0.1, world).events).toEqual([]);
    expect(hasEvent(stepSession(beforeDawn, shiftInput, SIM.stepSeconds, world).events, 'died')).toBe(true);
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
      ...sessionAt(world, 15),
      player: { ...initial.player, x: 3, heading: 2, distance: 20, moving: true },
    };
    const death = stepSession(away, idleInput, 0, world).session;
    const halfway = stepSession(death, idleInput, DEATH.durationSeconds / 2, world);
    expect(halfway.events).toEqual([]);
    const reset = stepSession(halfway.session, shiftInput, DEATH.durationSeconds / 2, world);
    expect(reset.events).toEqual([{ type: 'reset', cause: 'death' }]);
    expect(reset.session).toEqual(initial);
    expect(reset.session.player).not.toBe(initial.player);
    expect(stepSession(reset.session, idleInput, 0, world).events).toEqual([]);
  });

  it.each(['alive', 'dying', 'complete'])('lets R restore the initial state immediately while %s', (phase) => {
    const world = testWorld(undefined, { time: { min: 6, max: 12 } });
    const away = sessionAt(world, 9.5);
    const session = { ...away, player: { ...away.player, x: 3 }, phase, deathElapsed: DEATH.durationSeconds / 2 };
    const reset = stepSession(session, { ...shiftInput, restart: true }, 1, world);
    expect(reset.events).toEqual([{ type: 'reset', cause: 'restart' }]);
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

describe('stage time window in the session', () => {
  it('starts and resets at the level window minimum instead of 06:00', () => {
    const world = testWorld(undefined, { time: { min: 9, max: 15 } });
    const initial = createSession(world);
    expect(initial.clock.step).toBe(0);
    expect(clockHour(initial.clock, world.time)).toBe(9);
    expect(initial.sun).toEqual(getSunState(9));
    const later = { ...sessionAt(world, 12), player: { ...initial.player, x: 3 } };
    const death = stepSession(later, idleInput, 0, world).session;
    const afterDeath = stepSession(death, idleInput, DEATH.durationSeconds, world).session;
    const afterRestart = stepSession(sessionAt(world, 12), { ...idleInput, restart: true }, 0, world).session;
    for (const session of [afterDeath, afterRestart]) {
      expect(session.clock.step).toBe(0);
      expect(clockHour(session.clock, world.time)).toBe(9);
      expect(session.sun).toEqual(getSunState(9));
    }
  });

  it('rejects a time-moving step whose duration is not a whole number of simulation steps', () => {
    const world = testWorld();
    const initial = createSession(world);
    expect(() => stepSession(initial, shiftInput, 0.02, world)).toThrow(RangeError);
    expect(() => stepSession(initial, rewindInput, 0.02, world)).toThrow(RangeError);
    expect(() => stepSession(initial, idleInput, 0.02, world)).not.toThrow();
  });

  it('clamps the session clock at the window maximum and emits timeLimitReached once while held', () => {
    const world = testWorld(undefined, { time: { min: 6, max: 6.05 } });
    let session = createSession(world);
    const reports = [];
    for (let frame = 0; frame < 3; frame++) {
      const result = stepSession(session, shiftInput, SIM.stepSeconds, world);
      session = result.session;
      reports.push(limitEdge(result));
    }
    expect(session.clock.step).toBe(3);
    expect(reports).toEqual([null, null, 'max']);
    const atBound = session;
    const held = stepSession(atBound, shiftInput, SIM.stepSeconds, world);
    expect(held.events).toEqual([]);
    expect(held.session.sun).toBe(atBound.sun);
    const released = stepSession(held.session, idleInput, SIM.stepSeconds, world);
    expect(released.session.clock.limit).toBe(null);
    expect(released.session.sun).toBe(atBound.sun);
    expect(released.events).toEqual([]);
    expect(stepSession(released.session, shiftInput, SIM.stepSeconds, world).events).toEqual([
      { type: 'timeLimitReached', edge: 'max' },
    ]);
  });

  it('kills the player when rewinding moves the shadow away', () => {
    const world = testWorld((sun) => (sun.hour >= 12 ? [shelterShadow] : []));
    const sheltered = sessionAt(world, 12);
    expect(stepSession(sheltered, idleInput, SIM.stepSeconds, world).events).toEqual([]);
    const result = stepSession(sheltered, rewindInput, SIM.stepSeconds, world);
    expect(result.events).toEqual([{ type: 'hourCrossed', hour: 12, direction: -1 }, { type: 'died' }]);
    expect(clockHour(result.session.clock)).toBeLessThan(12);
    expect(result.session.player.x).toBe(sheltered.player.x);
    expect(result.session.player.y).toBe(sheltered.player.y);
  });

  it('uses per-level sun settings for the analytical shadow field', () => {
    const received = [];
    const sun = { ...SUN, azimuthOffsetDegrees: 90 };
    const world = testWorld(
      (state) => {
        received.push(state);
        return [shelterShadow];
      },
      { sun },
    );
    createSession(world);
    stepSession(createSession(world), shiftInput, SIM.stepSeconds * 120, world);
    const hour = CLOCK.defaultWindow.min + 2;
    const rotated = received.at(-1);
    const original = getSunState(hour);
    expect(rotated).toEqual(getSunState(hour, sun));
    expect(rotated.direction.x).toBeCloseTo(-original.direction.y);
    expect(rotated.direction.y).toBeCloseTo(original.direction.x);
  });
});

describe('session events', () => {
  const exit = { x: 1, y: 0, w: 1, d: 1 };

  it('emits completed exactly once on safe center entry into the exit and nothing afterward', () => {
    const world = testWorld(undefined, { exit });
    const walk = { ...idleInput, movement: { x: 1, y: 0, timeMode: false } };
    let session = createSession(world);
    const events = [];
    for (let frame = 0; frame < 30; frame++) {
      const result = stepSession(session, walk, SIM.stepSeconds, world);
      session = result.session;
      events.push(...result.events);
    }
    expect(session.phase).toBe('complete');
    expect(events).toEqual([{ type: 'completed' }]);
    const after = stepSession(session, shiftInput, SIM.stepSeconds, world);
    expect(after.session).toBe(session);
    expect(after.events).toEqual([]);
  });

  it('prefers died over completed on an exposed exit', () => {
    const world = testWorld(() => [], { exit });
    const initial = createSession(world);
    const atExit = { ...initial, player: { ...initial.player, x: exit.x } };
    const result = stepSession(atExit, idleInput, SIM.stepSeconds, world);
    expect(result.session.phase).toBe('dying');
    expect(result.events).toEqual([{ type: 'died' }]);
    expect(hasEvent(result.events, 'completed')).toBe(false);
  });

  it('emits hourCrossed with unwrapped hour and direction when advancing and rewinding', () => {
    const world = testWorld(() => [], { time: { min: 20, max: 28 } });
    const lateNight = sessionAt(world, 23 + 59 / 60);
    expect(stepSession(lateNight, shiftInput, SIM.stepSeconds, world).events).toEqual([
      { type: 'hourCrossed', hour: 24, direction: 1 },
    ]);
    const forward = stepSession(lateNight, shiftInput, SIM.stepSeconds * 61, world);
    expect(clockHour(forward.session.clock, world.time)).toBe(25);
    expect(forward.events).toEqual([
      { type: 'hourCrossed', hour: 24, direction: 1 },
      { type: 'hourCrossed', hour: 25, direction: 1 },
    ]);
    expect(stepSession(forward.session, rewindInput, SIM.stepSeconds, world).events).toEqual([
      { type: 'hourCrossed', hour: 25, direction: -1 },
    ]);
    const back = stepSession(forward.session, rewindInput, SIM.stepSeconds * 61, world);
    expect(back.events).toEqual([
      { type: 'hourCrossed', hour: 25, direction: -1 },
      { type: 'hourCrossed', hour: 24, direction: -1 },
    ]);
  });

  it('emits timeLimitReached at min when rewinding at the window start', () => {
    const world = testWorld();
    const first = stepSession(createSession(world), rewindInput, SIM.stepSeconds, world);
    expect(first.events).toEqual([{ type: 'timeLimitReached', edge: 'min' }]);
    expect(stepSession(first.session, rewindInput, SIM.stepSeconds, world).events).toEqual([]);
    const oneMinuteIn = sessionAt(world, CLOCK.defaultWindow.min + 1 / 60);
    expect(stepSession(oneMinuteIn, rewindInput, SIM.stepSeconds, world).events).toEqual([
      { type: 'timeLimitReached', edge: 'min' },
    ]);
  });

  it('emits only timeLimitReached when reaching a fractional window maximum', () => {
    const world = testWorld(undefined, { time: { min: 6, max: 17.5 } });
    const result = stepSession(sessionAt(world, 17.5 - 1 / 60), shiftInput, SIM.stepSeconds, world);
    expect(clockHour(result.session.clock, world.time)).toBe(17.5);
    expect(result.events).toEqual([{ type: 'timeLimitReached', edge: 'max' }]);
  });

  it('orders events as hour crossings, time limit, then died', () => {
    const world = testWorld((sun) => (sun.hour < 12 ? [shelterShadow] : []), { time: { min: 6, max: 12 } });
    const result = stepSession(sessionAt(world, 12 - 1 / 60), shiftInput, SIM.stepSeconds, world);
    expect(result.events).toEqual([
      { type: 'hourCrossed', hour: 12, direction: 1 },
      { type: 'timeLimitReached', edge: 'max' },
      { type: 'died' },
    ]);
  });

  it('does not emit time events when the clock does not move', () => {
    const world = testWorld();
    const nearHour = sessionAt(world, 7 - 1 / 60);
    expect(stepSession(nearHour, idleInput, SIM.stepSeconds, world).events).toEqual([]);
    expect(stepSession(nearHour, { ...shiftInput, timeDirection: 0 }, SIM.stepSeconds, world).events).toEqual([]);
    expect(stepSession(createSession(world), shiftInput, 0, world).events).toEqual([]);
  });
});
