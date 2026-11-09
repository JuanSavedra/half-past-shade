import { describe, expect, it } from 'vitest';
import { SIM } from '../src/config.js';
import { beginImmunityLap, createLapWorld } from '../src/game/ending.js';
import { createSession, stepSession } from '../src/game/session.js';
import { isPointSafe } from '../src/shadow/query.js';
import { fixtureFromLevel } from './helpers/level-harness.js';

const { world } = fixtureFromLevel({
  schemaVersion: 1,
  id: 'ending-fixture',
  bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
  start: { x: -6, y: -6 },
  exit: { x: 6, y: -6, w: 1, d: 1 },
  time: { min: 8, max: 10 },
  structures: [{ id: 'shelter', type: 'roof', x: -6, y: -6, w: 3, d: 3, z0: 2, z1: 2.3 }],
  ending: { companion: { x: 8, y: -6, z: 3 }, lapStart: { x: 6, y: -6 }, lapExit: { x: -6, y: -6, w: 2, d: 2 } },
});
const STILL = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false, interact: false };
const completed = () => {
  const session = createSession(world);
  return { ...session, phase: 'complete', player: { ...session.player, x: world.exit.x, y: world.exit.y } };
};
const step = (session, lapWorld, input = STILL) => stepSession(session, input, SIM.stepSeconds, lapWorld);

describe('ending and immunity lap', () => {
  it('replaces the start and exit without mutating the world or rebuilding its systems', () => {
    const lap = createLapWorld(world);
    expect(lap.start).toBe(world.ending.lapStart);
    expect(lap.exit).toBe(world.ending.lapExit);
    expect(world.start).toEqual({ x: -6, y: -6 });
    expect(world.exit).toEqual({ x: 6, y: -6, w: 1, d: 1 });
    for (const key of ['parts', 'colliders', 'lightField', 'mechanisms', 'time', 'ending'])
      expect(lap[key]).toBe(world[key]);
    expect(Object.isFrozen(world.ending)).toBe(true);
    expect(Object.isFrozen(world.ending.lapExit)).toBe(true);
  });
  it('rejects missing ending data and sessions that are not complete', () => {
    expect(() => createLapWorld({ ...world, ending: null })).toThrow('stage "ending-fixture" declares no ending');
    for (const phase of ['alive', 'dying'])
      expect(() => beginImmunityLap({ ...completed(), phase }, world)).toThrow(
        'immunity lap requires a completed session',
      );
  });
  it('resumes alive and immune at the same position, preserving clock-driven state', () => {
    const source = { ...completed(), lampLog: [{ lampId: 'kept-toggle', step: 3 }] },
      before = structuredClone(source);
    const { session } = beginImmunityLap(source, world);
    expect(session).toMatchObject({
      phase: 'alive',
      deathElapsed: 0,
      rules: { lethalLight: false },
      player: { x: source.player.x, y: source.player.y, moving: false, timeMode: false },
    });
    for (const key of ['clock', 'sun', 'lighting', 'field', 'shadows', 'lampLog', 'lamps', 'mechanisms'])
      expect(session[key]).toBe(source[key]);
    expect(source).toEqual(before);
  });
  it('survives direct sunlight and standing in the old exit without completing', () => {
    const { session, world: lap } = beginImmunityLap(completed(), world);
    expect(isPointSafe(session.player, session.field)).toBe(false);
    expect(step({ ...session, rules: { lethalLight: true }, ruleOverrides: null }, lap).events).toContainEqual({
      type: 'died',
    });
    let next = session;
    for (let i = 0; i < 120; i++) {
      const result = step(next, lap);
      next = result.session;
      expect(result.events.some((e) => e.type === 'died' || e.type === 'completed')).toBe(false);
    }
    expect(next.phase).toBe('alive');
  });
  it('emits completed on entering the lap exit and replays deterministically', () => {
    function run() {
      const lap = beginImmunityLap(completed(), world);
      let session = lap.session;
      const events = [];
      for (let i = 0; i < 1000 && session.phase === 'alive'; i++) {
        const result = step(session, lap.world, {
          ...STILL,
          movement: { x: lap.world.exit.x - session.player.x, y: lap.world.exit.y - session.player.y, timeMode: false },
        });
        session = result.session;
        events.push(...result.events);
      }
      return { session, events };
    }
    const result = run();
    expect(result.events.filter((e) => e.type === 'completed')).toHaveLength(1);
    expect(result.events.some((e) => e.type === 'died')).toBe(false);
    expect(result.session.phase).toBe('complete');
    expect(run()).toEqual(result);
  });
  it('restarts at the lap start and keeps immunity and the original stage lethal', () => {
    const lap = beginImmunityLap(completed(), world);
    const result = step({ ...lap.session, player: { ...lap.session.player, x: 0 } }, lap.world, {
      ...STILL,
      restart: true,
    });
    expect(result.session.player).toMatchObject(world.ending.lapStart);
    expect(result.session.clock.step).toBe(0);
    expect(result.session.rules.lethalLight).toBe(false);
    expect(result.events).toEqual([{ type: 'reset', cause: 'restart' }]);
    expect(createSession(world).rules.lethalLight).toBe(true);
  });
});
