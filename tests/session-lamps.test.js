import { describe, expect, it } from 'vitest';
import { DEATH, SIM } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { getLampStates } from '../src/game/lamps.js';
import { compileLevel } from '../src/level/compile.js';
import { createWorld } from '../src/level/world.js';
import { createLightField } from '../src/shadow/query.js';
import { clockHour } from '../src/time/clock.js';
import { getLighting } from '../src/time/lighting.js';

// Night stage without a moon, so lamps are the only lights. The lamp stands at the origin (3 high, reach 5), and a
// pillar taller than the lamp east of it casts a wedge that covers (2.3, 0), still within interact reach.
const LAMP_SPOT = { x: -2, y: 0 };
const WEDGE_SPOT = { x: 2.3, y: 0 };
const FAR_SPOT = { x: -3, y: 0 };

function lampLevel({ start = LAMP_SPOT, initiallyOn = false } = {}) {
  return {
    schemaVersion: 1,
    id: 'lamp-yard',
    theme: 'castle',
    bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
    start,
    exit: { x: 8, y: 8, w: 1, d: 1 },
    time: { min: 20, max: 23 },
    moon: null,
    rules: { lethalLight: true },
    lamps: [{ id: 'yard-lamp', x: 0, y: 0, h: 3, radius: 5, initiallyOn }],
    structures: [{ id: 'pillar', type: 'block', x: 1.2, y: 0, w: 0.6, d: 0.6, h: 4 }],
  };
}

const lampWorld = (options) => createWorld(lampLevel(options));

const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
const press = { ...idle, interact: true };
const advance = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
const rewind = { ...advance, timeDirection: -1 };

/** Runs `count` fixed steps with the same input and returns the last session and every event. */
function run(session, input, count, world) {
  const events = [];
  let current = session;
  for (let index = 0; index < count; index++) {
    const result = stepSession(current, input, SIM.stepSeconds, world);
    current = result.session;
    events.push(...result.events);
  }
  return { session: current, events };
}

const step = (session, input, world) => stepSession(session, input, SIM.stepSeconds, world);

describe('lamp interaction in the session', () => {
  it('drops an interaction during portal entry rather than toggling a lamp or replaying it after emergence', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    const initial = createSession(world, { spawnSeconds: 0.85 });
    const blocked = step(initial, press, world);
    expect(blocked.events).toEqual([]);
    expect(blocked.session.lamps[0].active).toBe(false);
    expect(blocked.session.lampLog).toEqual([]);
    const entered = run(blocked.session, idle, 50, world);
    expect(entered.session.phase).toBe('alive');
    expect(entered.events).toEqual([]);
    expect(step(entered.session, idle, world).session.lamps[0].active).toBe(false);
    expect(step(entered.session, press, world).events[0].type).toBe('lampToggled');
  });

  it('toggles the nearest lamp in range and emits lampToggled', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    const atStep = run(createSession(world), advance, 90, world).session;
    expect(atStep.lamps[0].active).toBe(false);
    const { session, events } = step(atStep, press, world);
    expect(session.lampLog).toEqual([{ lampId: 'yard-lamp', step: 90 }]);
    expect(events).toEqual([
      { type: 'lampToggled', lampId: 'yard-lamp', hour: clockHour({ step: 90 }, world.time), on: true },
    ]);
    expect(session.lamps[0].active).toBe(true);
    expect(session.lighting.lights.map((light) => light.id)).toEqual(['yard-lamp']);
    expect(session.phase).toBe('alive');
  });

  it('does nothing when interact is pressed out of range', () => {
    const world = lampWorld({ start: FAR_SPOT });
    const initial = createSession(world);
    const { session, events } = step(initial, press, world);
    expect(events).toEqual([]);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps).toBe(initial.lamps);
    expect(session.field).toBe(initial.field);
  });

  it('ignores interact while time is moving', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    const moved = run(createSession(world), advance, 30, world).session;
    for (const input of [
      { ...advance, interact: true },
      { ...rewind, interact: true },
    ]) {
      const { session, events } = step(moved, input, world);
      expect(events.some((event) => event.type === 'lampToggled')).toBe(false);
      expect(session.lampLog).toEqual([]);
      expect(session.lamps[0].active).toBe(false);
    }
    // Holding time against the window minimum does not move the clock, but still ignores the press.
    const atMin = step(createSession(world), { ...rewind, interact: true }, world);
    expect(atMin.session.lampLog).toEqual([]);
  });

  it('ignores interact while dying or complete', () => {
    const world = lampWorld();
    const dying = step(createSession(world), press, world).session;
    expect(dying.phase).toBe('dying');
    const stillDying = step(dying, press, world);
    expect(stillDying.events).toEqual([]);
    expect(stillDying.session.lampLog).toBe(dying.lampLog);

    const complete = { ...createSession(lampWorld({ start: WEDGE_SPOT })), phase: 'complete' };
    const after = step(complete, press, world);
    expect(after.session).toBe(complete);
    expect(after.events).toEqual([]);
  });
});

describe('lamp toggles and rewinding', () => {
  it('discards a toggle when rewinding before its clock step and does not reapply it when advancing again', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    let session = run(createSession(world), advance, 60, world).session;
    session = step(session, press, world).session;
    session = run(session, advance, 60, world).session;
    expect(session.lamps[0].active).toBe(true);
    expect(session.lampLog).toEqual([{ lampId: 'yard-lamp', step: 60 }]);

    // Rewinding back exactly to the toggle step keeps it; one more step discards it.
    session = run(session, rewind, 60, world).session;
    expect(session.clock.step).toBe(60);
    expect(session.lamps[0].active).toBe(true);
    const { session: before, events } = step(session, rewind, world);
    expect(before.clock.step).toBe(59);
    expect(before.lampLog).toEqual([]);
    expect(before.lamps[0].active).toBe(false);
    expect(before.lighting.lights).toEqual([]);
    expect(events.some((event) => event.type === 'lampToggled')).toBe(false);

    const again = run(before, advance, 120, world).session;
    expect(again.lampLog).toEqual([]);
    expect(again.lamps[0].active).toBe(false);
  });

  it('keeps a toggle after advancing and rewinding the same number of steps', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    let session = run(createSession(world), advance, 37, world).session;
    session = step(session, press, world).session;
    // Uneven frame lengths still advance and rewind by whole steps.
    for (const seconds of [SIM.stepSeconds * 3, SIM.stepSeconds, SIM.stepSeconds * 5]) {
      session = stepSession(session, advance, seconds, world).session;
    }
    for (let index = 0; index < 9; index++) session = step(session, rewind, world).session;
    expect(session.clock.step).toBe(37);
    expect(session.lampLog).toEqual([{ lampId: 'yard-lamp', step: 37 }]);
    expect(session.lamps[0].active).toBe(true);
  });

  it('reaches the same light field from scratch and from any advance and rewind sequence', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    const level = lampLevel({ start: WEDGE_SPOT });
    const { parts } = compileLevel(level);
    const sequence = [
      [advance, 40],
      [press, 1],
      [advance, 25],
      [press, 1],
      [rewind, 10],
      [press, 1],
      [press, 1],
      [advance, 70],
      [rewind, 50],
      [press, 1],
      [advance, 5],
    ];
    let session = createSession(world);
    for (const [input, count] of sequence) {
      session = run(session, input, count, world).session;
      const lamps = getLampStates(world.lamps, session.lampLog, session.clock.step);
      const fresh = createLightField(parts, level.bounds).update(
        getLighting(clockHour(session.clock, world.time), world.sky, lamps),
      );
      expect(session.lamps).toEqual(lamps);
      expect(session.field).toEqual(fresh);
    }
    expect(session.lampLog.every((entry) => entry.step <= session.clock.step)).toBe(true);
  });

  it('replays the same inputs to the same world', () => {
    const replay = () => {
      const world = lampWorld({ start: WEDGE_SPOT });
      let session = createSession(world);
      const events = [];
      for (const [input, count] of [
        [advance, 33],
        [press, 1],
        [advance, 12],
        [rewind, 20],
        [press, 1],
        [idle, 3],
        [press, 1],
        [advance, 8],
      ]) {
        const result = run(session, input, count, world);
        session = result.session;
        events.push(...result.events);
      }
      return { player: session.player, step: session.clock.step, lampLog: session.lampLog, events };
    };
    const first = replay();
    expect(first.events.filter((event) => event.type === 'lampToggled')).toHaveLength(3);
    expect(replay()).toEqual(first);
  });
});

describe('lamp light and death', () => {
  it('kills the creature in the same step a lamp is lit over it', () => {
    const world = lampWorld({ start: LAMP_SPOT });
    const initial = createSession(world);
    expect(step(initial, idle, world).session.phase).toBe('alive');
    const { session, events } = step(initial, press, world);
    expect(events.map((event) => event.type)).toEqual(['lampToggled', 'died']);
    expect(session.phase).toBe('dying');
  });

  it('keeps the creature alive inside the post wedge when the lamp is lit', () => {
    const world = lampWorld({ start: WEDGE_SPOT });
    const { session, events } = step(createSession(world), press, world);
    expect(events.map((event) => event.type)).toEqual(['lampToggled']);
    expect(session.phase).toBe('alive');
    expect(run(session, advance, 60, world).session.phase).toBe('alive');
  });

  it('restores initiallyOn and clears the log on restart and after death', () => {
    const world = lampWorld({ start: LAMP_SPOT });
    const lit = run(createSession(world), advance, 30, world).session;
    const dying = step(lit, press, world).session;
    expect(dying.lampLog).toHaveLength(1);
    const deathSteps = Math.ceil(DEATH.durationSeconds / SIM.stepSeconds) + 1;
    const { session: afterDeath, events } = run(dying, idle, deathSteps, world);
    expect(events).toContainEqual({ type: 'reset', cause: 'death' });
    expect(afterDeath.lampLog).toEqual([]);
    expect(afterDeath.lamps[0].active).toBe(false);
    expect(afterDeath.clock.step).toBe(0);

    const safeWorld = lampWorld({ start: WEDGE_SPOT, initiallyOn: true });
    let toggled = run(createSession(safeWorld), advance, 30, safeWorld).session;
    toggled = step(toggled, press, safeWorld).session;
    expect(toggled.lamps[0].active).toBe(false);
    const restarted = step(toggled, { ...idle, restart: true }, safeWorld).session;
    expect(restarted.lampLog).toEqual([]);
    expect(restarted.lamps[0].active).toBe(true);
    expect(clockHour(restarted.clock, safeWorld.time)).toBe(20);
  });
});
