import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config.js';
import { createEndingSession } from '../src/game/ending.js';
import { createSession, stepSession } from '../src/game/session.js';
import { fixtureFromLevel } from './helpers/level-harness.js';

const { world } = fixtureFromLevel({
  schemaVersion: 1,
  id: 'ending-fixture',
  bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
  start: { x: -6, y: -6 },
  exit: { x: 6, y: -6, w: 1, d: 1 },
  time: { min: 8, max: 10 },
  structures: [{ id: 'shelter', type: 'roof', x: -6, y: -6, w: 3, d: 3, z0: 2, z1: 2.3 }],
  ending: { reunion: { x: 6, y: -6 } },
});

describe('frozen ending session', () => {
  it('resumes at the declared point without changing the world, its puzzle start, exit, or light rules', () => {
    const resumed = createEndingSession(world);
    expect(resumed.phase).toBe('complete');
    expect(resumed.player).toMatchObject(world.ending.reunion);
    expect(resumed.rules.lethalLight).toBe(true);
    expect(resumed.ruleOverrides).toBeNull();
    expect(resumed.clock.step).toBe(0);
    expect(world.start).toEqual({ x: -6, y: -6 });
    expect(world.exit).toEqual({ x: 6, y: -6, w: 1, d: 1 });
    expect(Object.isFrozen(world.ending)).toBe(true);
    expect(Object.isFrozen(world.ending.reunion)).toBe(true);
    expect(createSession(world).player).toMatchObject(world.start);
  });
  it('keeps movement and clock input frozen in the completed session without emitting events', () => {
    const session = createEndingSession(world);
    const input = { movement: { x: 1, y: 0, timeMode: true }, timeDirection: 1, restart: false, interact: true };
    expect(stepSession(session, input, SIM.stepSeconds, world)).toEqual({ session, events: [] });
    expect(createEndingSession(world)).toEqual(session);
  });
  it('rejects a world without ending data', () => {
    expect(() => createEndingSession({ ...world, ending: null })).toThrow('stage "ending-fixture" declares no ending');
  });
});
