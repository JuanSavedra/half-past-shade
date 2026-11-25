import { describe, expect, it } from 'vitest';
import { CLOCK, DEATH, PLAYER, SIM, SUN } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { hasEvent } from '../src/game/events.js';
import { NO_EXPOSURE, sessionExposure } from '../src/game/exposure.js';
import { withRuleOverrides } from '../src/game/rules.js';
import { createLightField, isPointInShadow, isPointSafe } from '../src/shadow/query.js';
import { getSunState } from '../src/time/sun.js';
import { DEFAULT_SKY, getLighting } from '../src/time/lighting.js';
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

/**
 * Light-field stub: every active light casts `shadowsAt(lighting.sun, lighting)`.
 * @param {(sun: any, lighting: any) => any[]} shadowsAt
 */
function stubLightField(shadowsAt) {
  return {
    update(lighting) {
      const shadows = shadowsAt(lighting.sun, lighting);
      return {
        hour: lighting.hour,
        lights: lighting.lights.map(({ id, kind, reach }) => ({ id, kind, reach, shadows })),
        directionalShadows: shadows,
      };
    },
  };
}

function testWorld(shadowsAt = () => [shelterShadow], extra = {}) {
  return { start: { x: 0, y: 0 }, colliders: [], lightField: stubLightField(shadowsAt), ...extra };
}

/** Session state at an unwrapped hour of the world window. */
function sessionAt(world, hour) {
  const initial = createSession(world);
  const window = world.time ?? CLOCK.defaultWindow;
  const clock = { step: hourToClockStep(hour, window), limit: null };
  const lighting = getLighting(clockHour(clock, window), world.sky);
  const field = world.lightField.update(lighting);
  const exposure = sessionExposure(initial.player, field, initial.rules);
  return { ...initial, clock, lighting, field, sun: lighting.sun, shadows: field.directionalShadows, exposure };
}

/** Edge of the time limit event in a step result, or null. */
function limitEdge(result) {
  return result.events.find((event) => event.type === 'timeLimitReached')?.edge ?? null;
}

function exposedSession(world) {
  const initial = createSession(world);
  return { ...initial, player: { ...initial.player, x: 3 } };
}

describe('shadow portal entry lifecycle', () => {
  it('holds the clock, player, lamp log, and mechanisms until entry finishes; only an alive step accepts actions', () => {
    const world = testWorld();
    let session = createSession(world, { spawnSeconds: 0.85, spawnDelaySeconds: 0.3 });
    const initial = session;
    const input = { ...shiftInput, movement: { x: 1, y: 0, timeMode: true }, interact: true };
    expect(session.phase).toBe('spawning');
    for (let i = 0; i < 69; i++) {
      const result = stepSession(session, input, SIM.stepSeconds, world);
      expect(result.events).toEqual([]);
      session = result.session;
      expect(session.player).toBe(initial.player);
      expect(session.clock).toBe(initial.clock);
      expect(session.lampLog).toBe(initial.lampLog);
      expect(session.mechanisms).toBe(initial.mechanisms);
    }
    expect(session.phase).toBe('alive');
    expect(session.spawnElapsed).toBeCloseTo(0.85);
    const moved = stepSession(session, input, SIM.stepSeconds, world).session;
    expect(moved.player.x).toBeGreaterThan(initial.player.x);
    expect(moved.clock.step).toBeGreaterThan(initial.clock.step);
  });

  it('repeats entry after death and manual restart, preserving runtime rules and resetting the world', () => {
    const world = testWorld();
    const initial = createSession(world, { spawnSeconds: 0.85, ruleOverrides: { lethalLight: false } });
    const dying = { ...initial, phase: 'dying', deathElapsed: DEATH.durationSeconds - SIM.stepSeconds };
    for (const [session, input, cause] of [
      [dying, idleInput, 'death'],
      [initial, { ...idleInput, restart: true }, 'restart'],
    ]) {
      const result = stepSession(session, input, SIM.stepSeconds, world);
      expect(result.events).toEqual([{ type: 'reset', cause }]);
      expect(result.session).toMatchObject({ phase: 'spawning', spawnElapsed: 0, spawnSeconds: 0.85, deathElapsed: 0 });
      expect(result.session.clock.step).toBe(0);
      expect(result.session.player).toEqual(initial.player);
      expect(result.session.rules.lethalLight).toBe(false);
    }
  });

  it('does not evaluate exposure or complete inside an exit during entry, and supports instant reduced-motion entry', () => {
    const world = testWorld(() => [], { exit: { x: 0, y: 0, w: 2, d: 2 } });
    const session = createSession(world, { spawnSeconds: 0.85 });
    const entered = stepSession(session, idleInput, 0.85, world);
    expect(entered.events).toEqual([]);
    expect(entered.session.phase).toBe('alive');
    expect(stepSession(entered.session, idleInput, SIM.stepSeconds, world).events).toEqual([{ type: 'died' }]);
    expect(createSession(world, { spawnSeconds: 0 }).phase).toBe('alive');
  });
});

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
  it('restores the complete initial logical state at the end of the death timer', () => {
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

  it.each([30, 60, 144])('keeps death frozen for at least two seconds at %s frames per second', (frameRate) => {
    const world = testWorld();
    let session = stepSession(exposedSession(world), idleInput, 0, world).session;
    let elapsed = 0;
    let resetEvents = 0;
    while (session.phase === 'dying' && elapsed < DEATH.durationSeconds + 1) {
      const before = session;
      const result = stepSession(session, shiftInput, 1 / frameRate, world);
      resetEvents += result.events.filter((event) => event.type === 'reset' && event.cause === 'death').length;
      session = result.session;
      elapsed += 1 / frameRate;
      if (session.phase === 'dying') {
        expect(session.player).toEqual(before.player);
        expect(session.clock).toEqual(before.clock);
        expect(result.events).toEqual([]);
      }
    }
    expect(session.phase).toBe('alive');
    expect(DEATH.durationSeconds).toBeGreaterThanOrEqual(2);
    expect(elapsed + 1e-9).toBeGreaterThanOrEqual(2);
    expect(elapsed + 1e-9).toBeGreaterThanOrEqual(DEATH.durationSeconds);
    expect(elapsed).toBeLessThan(DEATH.durationSeconds + 1 / frameRate + 1e-9);
    expect(resetEvents).toBe(1);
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
      { sky: { ...DEFAULT_SKY, sun } },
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

describe('moonlight exposure and lighting handovers', () => {
  const NO_MOON_SKY = { ...DEFAULT_SKY, moon: null };
  // A north-south wall: the low western sun shades x > 0, the low eastern moon shades x < 0.
  const wall = { structureId: 'wall', role: 'wall', x: 0, y: 0, w: 1, d: 6, z0: 0, z1: 3 };
  const bounds = { minX: -30, maxX: 30, minY: -30, maxY: 30 };
  /** World with the real light field over the wall, the creature parked at `position`. */
  function wallWorld(time, position, extra = {}) {
    return { start: position, colliders: [], lightField: createLightField([wall], bounds), time, ...extra };
  }
  const lightIds = (session) => session.lighting.lights.map((light) => light.id);

  it('kills an exposed player under the moon and spares a player in moon shadow', () => {
    const world = testWorld(undefined, { time: { min: 20, max: 22 } });
    const sheltered = createSession(world);
    expect(lightIds(sheltered)).toEqual(['moon']);
    expect(stepSession(sheltered, idleInput, 0.1, world).session.phase).toBe('alive');
    expect(stepSession(sheltered, shiftInput, SIM.stepSeconds * 30, world).session.phase).toBe('alive');
    expect(stepSession(exposedSession(world), idleInput, 0, world).events).toEqual([{ type: 'died' }]);
  });

  it('keeps an exposed player alive at night when the stage has no moon', () => {
    const world = testWorld(() => [], { time: { min: 20, max: 22 }, sky: NO_MOON_SKY });
    const night = createSession(world);
    expect(night.lighting.moon).toBe(null);
    expect(night.field.lights).toEqual([]);
    expect(stepSession(exposedSession(world), idleInput, 0.1, world).events).toEqual([]);
    expect(stepSession(night, shiftInput, SIM.stepSeconds * 60, world).session.phase).toBe('alive');
  });

  it('kills a player sheltered only from the setting sun on the step that crosses 18:00', () => {
    const world = wallWorld({ min: 17, max: 19 }, { x: 3, y: 0 });
    const dusk = sessionAt(world, 18 - 1 / 60);
    expect(lightIds(dusk)).toEqual(['sun']);
    expect(stepSession(dusk, idleInput, SIM.stepSeconds, world).events).toEqual([]);
    const result = stepSession(dusk, shiftInput, SIM.stepSeconds, world);
    expect(clockHour(result.session.clock, world.time)).toBe(18);
    expect(lightIds(result.session)).toEqual(['moon']);
    expect(result.events).toEqual([{ type: 'hourCrossed', hour: 18, direction: 1 }, { type: 'died' }]);
  });

  it('kills a player sheltered only from the moon when rewinding or advancing across 06:00', () => {
    const time = { min: 5, max: 7 };
    // West of the wall: shaded from the rising sun, lit by the setting moon.
    const westWorld = wallWorld(time, { x: -3, y: 0 });
    const dawn = sessionAt(westWorld, 6);
    expect(lightIds(dawn)).toEqual(['sun']);
    expect(stepSession(dawn, idleInput, SIM.stepSeconds, westWorld).events).toEqual([]);
    const rewound = stepSession(dawn, rewindInput, SIM.stepSeconds, westWorld);
    expect(lightIds(rewound.session)).toEqual(['moon']);
    expect(rewound.events).toEqual([{ type: 'hourCrossed', hour: 6, direction: -1 }, { type: 'died' }]);
    // East of the wall: shaded from the setting moon, lit by the rising sun.
    const eastWorld = wallWorld(time, { x: 3, y: 0 });
    const beforeDawn = sessionAt(eastWorld, 6 - 1 / 60);
    expect(lightIds(beforeDawn)).toEqual(['moon']);
    expect(stepSession(beforeDawn, idleInput, SIM.stepSeconds, eastWorld).events).toEqual([]);
    const advanced = stepSession(beforeDawn, shiftInput, SIM.stepSeconds, eastWorld);
    expect(advanced.events).toEqual([{ type: 'hourCrossed', hour: 6, direction: 1 }, { type: 'died' }]);
  });

  it('never starts dying when lethal light is disabled', () => {
    for (const hour of [12, 24]) {
      const world = testWorld(() => [], { time: { min: hour, max: hour + 1 }, rules: { lethalLight: false } });
      const exposed = exposedSession(world);
      expect(exposed.field.lights).toHaveLength(1);
      const result = stepSession(exposed, shiftInput, SIM.stepSeconds * 30, world);
      expect(result.session.phase).toBe('alive');
      expect(result.events.some((event) => event.type === 'died')).toBe(false);
      expect(result.session.lighting.hour).toBeGreaterThan(hour);
    }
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
    const world = testWorld(undefined, { time: { min: 20, max: 28 } });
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

describe('edge danger warning', () => {
  const SAMPLE_RADIUS = PLAYER.radius * PLAYER.sampleRadiusFactor;
  const DANGER = ['dangerStarted', 'dangerEnded'];
  const dangerEvents = (events) => events.filter((event) => DANGER.includes(event.type));
  /** Shelter whose east edge sits at `maxX`; the rest of the square stays at +/-2. */
  const shelterTo = (maxX) => ({
    polygon: [
      { x: -2, y: -2 },
      { x: maxX, y: -2 },
      { x: maxX, y: 2 },
      { x: -2, y: 2 },
    ],
  });
  /** The creature (at x = 1.9 in shelterShadow) has only its +x edge sample outside the shade. */
  const edgeSession = (world) => {
    const initial = createSession(world);
    return { ...initial, player: { ...initial.player, x: 1.9 } };
  };

  /** Steps `session` with `input` until `done(session)`, collecting every event. */
  function runUntil(session, input, world, done) {
    const events = [];
    let current = session;
    for (let step = 0; step < 100000 && !done(current); step++) {
      const result = stepSession(current, input, SIM.stepSeconds, world);
      current = result.session;
      events.push(...result.events);
    }
    return { session: current, events };
  }

  it('emits dangerStarted once when an edge sample enters light and dangerEnded when it leaves', () => {
    // From 07:00 to 08:00 the shade retreats to x <= 0.3: the +x sample (0.42) is lit, the center is not.
    const world = testWorld((sun) => [shelterTo(sun.hour >= 7 && sun.hour < 8 ? 0.3 : 2)]);
    const initial = createSession(world);
    const hourOf = (session) => clockHour(session.clock);
    const forward = runUntil(initial, shiftInput, world, (session) => hourOf(session) >= 8.5);
    expect(forward.events).toEqual([
      { type: 'hourCrossed', hour: 7, direction: 1 },
      { type: 'dangerStarted', lightId: 'sun', lightKind: 'sun' },
      { type: 'hourCrossed', hour: 8, direction: 1 },
      { type: 'dangerEnded' },
    ]);
    // Rewinding to the start crosses the danger hours again and restores the initial exposure.
    const back = runUntil(forward.session, rewindInput, world, (session) => hourOf(session) <= 6);
    expect(dangerEvents(back.events)).toEqual([
      { type: 'dangerStarted', lightId: 'sun', lightKind: 'sun' },
      { type: 'dangerEnded' },
    ]);
    expect(back.session.exposure).toEqual(initial.exposure);
    expect(back.session.phase).toBe('alive');
  });

  it('warns without killing while only edge samples are lit', () => {
    const world = testWorld();
    const start = edgeSession(world);
    expect(isPointSafe(start.player, start.field)).toBe(true);
    const result = runUntil(start, idleInput, world, () => false);
    expect(result.events).toEqual([{ type: 'dangerStarted', lightId: 'sun', lightKind: 'sun' }]);
    expect(result.session.phase).toBe('alive');
    expect(result.session.exposure).toMatchObject({ litCount: 1, lightKind: 'sun', centerLit: false });
    expect(result.session.exposure.samples[0].lit).toBe(true);
  });

  it('recomputes the exposure on steps where the clock does not move', () => {
    const world = testWorld();
    const warned = stepSession(edgeSession(world), idleInput, 0, world);
    expect(warned.events).toEqual([{ type: 'dangerStarted', lightId: 'sun', lightKind: 'sun' }]);
    const back = { ...warned.session, player: { ...warned.session.player, x: 1 } };
    expect(stepSession(back, idleInput, 0, world).events).toEqual([{ type: 'dangerEnded' }]);
  });

  it('emits died and no danger event when the center enters light', () => {
    const world = testWorld();
    const warned = stepSession(edgeSession(world), idleInput, SIM.stepSeconds, world).session;
    expect(warned.exposure.litCount).toBe(1);
    const walk = { ...idleInput, movement: { x: 1, y: 0, timeMode: false } };
    const result = runUntil(warned, walk, world, (session) => session.phase !== 'alive');
    expect(result.events).toEqual([{ type: 'died' }]);
    expect(result.session.exposure).toBe(NO_EXPOSURE);
  });

  it('keeps exposure cleared while dying, on completion and after restart', () => {
    // The exit strip x in [1.9, 2] stays inside the shelter; walking east from x = 1.7 reaches it with a lit edge.
    const world = testWorld(undefined, { exit: { x: 1.95, y: 0, w: 0.1, d: 1 } });
    const dying = stepSession(exposedSession(world), idleInput, 0, world).session;
    expect(dying.exposure).toBe(NO_EXPOSURE);
    const stillDying = stepSession(dying, idleInput, DEATH.durationSeconds / 2, world);
    expect(stillDying.session.exposure).toBe(NO_EXPOSURE);
    expect(stillDying.events).toEqual([]);
    // Completing with a lit edge: completed only, and the exposure is cleared.
    const nearExit = { ...edgeSession(world), player: { ...edgeSession(world).player, x: 1.7 } };
    const warned = stepSession(nearExit, idleInput, 0, world).session;
    expect(warned.exposure.litCount).toBe(1);
    const walk = { ...idleInput, movement: { x: 1, y: 0, timeMode: false } };
    const completed = runUntil(warned, walk, world, (session) => session.phase !== 'alive');
    expect(completed.session.phase).toBe('complete');
    expect(completed.events).toEqual([{ type: 'completed' }]);
    expect(completed.session.exposure).toBe(NO_EXPOSURE);
    const restarted = stepSession(warned, { ...idleInput, restart: true }, SIM.stepSeconds, world);
    expect(restarted.events).toEqual([{ type: 'reset', cause: 'restart' }]);
    expect(restarted.session.exposure).toEqual(createSession(world).exposure);
  });

  it('starts without events even when an edge is lit at the start', () => {
    const world = testWorld(undefined, { start: { x: 1.9, y: 0 } });
    const initial = createSession(world);
    expect(initial.exposure.litCount).toBe(1);
    expect(stepSession(initial, idleInput, SIM.stepSeconds, world).events).toEqual([]);
  });

  it('emits dangerStarted with the moon when the dusk flip lights only an edge', () => {
    // The tall wall shades the east side from the low western sun; the low wall at x = 6 shades a short strip
    // west of it from the low eastern moon.
    const tall = { structureId: 'tall', role: 'wall', x: 0, y: 0, w: 1, d: 6, z0: 0, z1: 3 };
    const low = { structureId: 'low', role: 'wall', x: 6, y: 0, w: 1, d: 6, z0: 0, z1: 1 };
    const bounds = { minX: -30, maxX: 30, minY: -30, maxY: 30 };
    const time = { min: 17, max: 19 };
    const probe = { start: { x: 0, y: 0 }, colliders: [], lightField: createLightField([tall, low], bounds), time };
    const moonField = sessionAt(probe, 18).field;
    const moonShadow = moonField.lights[0].shadows.find((shadow) => shadow.structureId === 'low');
    const boundary = Math.min(...moonShadow.polygon.map((point) => point.x));
    const position = { x: boundary + 0.2, y: 0 };
    expect(isPointSafe(position, moonField)).toBe(true);
    expect(isPointSafe({ x: position.x - SAMPLE_RADIUS, y: 0 }, moonField)).toBe(false);

    const world = { ...probe, start: position, lightField: createLightField([tall, low], bounds) };
    const dusk = sessionAt(world, 18 - 1 / 60);
    expect(dusk.lighting.lights.map((light) => light.id)).toEqual(['sun']);
    expect(dusk.exposure.fraction).toBe(0);
    const result = stepSession(dusk, shiftInput, SIM.stepSeconds, world);
    expect(clockHour(result.session.clock, time)).toBe(18);
    expect(result.events).toEqual([
      { type: 'hourCrossed', hour: 18, direction: 1 },
      { type: 'dangerStarted', lightId: 'moon', lightKind: 'moon' },
    ]);
    expect(result.session.exposure).toMatchObject({ litCount: 1, lightKind: 'moon', centerLit: false });
  });

  it('never warns when lethal light is disabled', () => {
    const world = testWorld(() => [], { rules: { lethalLight: false } });
    const open = createSession(world);
    expect(open.field.lights).toHaveLength(1);
    expect(open.exposure).toBe(NO_EXPOSURE);
    const result = runUntil(open, shiftInput, world, (session) => clockHour(session.clock) >= 7);
    expect(dangerEvents(result.events)).toEqual([]);
    expect(result.session.exposure).toBe(NO_EXPOSURE);
  });

  it('ends and restarts the danger on the step after a mid-scene rule switch', () => {
    const world = testWorld();
    const warned = stepSession(edgeSession(world), idleInput, SIM.stepSeconds, world).session;
    const immune = withRuleOverrides(warned, { lethalLight: false }, world);
    const ended = stepSession(immune, idleInput, SIM.stepSeconds, world);
    expect(ended.events).toEqual([{ type: 'dangerEnded' }]);
    expect(ended.session.exposure).toBe(NO_EXPOSURE);
    expect(stepSession(ended.session, idleInput, SIM.stepSeconds, world).events).toEqual([]);
    const lethal = withRuleOverrides(ended.session, { lethalLight: true }, world);
    expect(stepSession(lethal, idleInput, SIM.stepSeconds, world).events).toEqual([
      { type: 'dangerStarted', lightId: 'sun', lightKind: 'sun' },
    ]);
  });
});
