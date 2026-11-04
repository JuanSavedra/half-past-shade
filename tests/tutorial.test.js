import { describe, expect, it } from 'vitest';
import { createTutorial, stepTutorial } from '../src/game/tutorial.js';
import { createSession, stepSession } from '../src/game/session.js';
import { getSunState } from '../src/time/sun.js';

const shadows = [{ polygon: [{ x: -20, y: -20 }, { x: 20, y: -20 }, { x: 20, y: 20 }, { x: -20, y: 20 }] }];
const world = { start: { x: 0, y: 0 }, colliders: [], shadowField: { update: () => shadows }, exit: { x: 3, y: 0, w: 2, d: 2 } };
const idle = { movement: { x: 0, y: 0, timeMode: false }, advancingTime: false, restart: false };
const events = { died: false, reset: false };

describe('tutorial learning state', () => {
  it('waits for real movement instead of advancing while idle', () => {
    const initial = createSession(world), tutorial = createTutorial();
    expect(stepTutorial(tutorial, initial, initial, events)).toEqual(tutorial);
    const moved = { ...initial, player: { ...initial.player, distance: 1.2 } };
    expect(stepTutorial(tutorial, initial, moved, events).stage).toBe('shade');
  });

  it('teaches time after exploration and advances only after the clock actually changes', () => {
    const initial = createSession(world);
    const explored = { ...initial, player: { ...initial.player, distance: 2.7 } };
    const learned = stepTutorial(createTutorial(), initial, explored, events);
    expect(learned.stage).toBe('time');
    expect(stepTutorial(learned, explored, explored, events).stage).toBe('time');
    expect(stepTutorial(learned, explored, { ...explored, clock: { hour: 6.5 } }, events).stage).toBe('gate');
  });

  it('preserves learning on automatic reset without counting the reset as time advancement', () => {
    const previous = { ...createSession(world), clock: { hour: 16 }, phase: 'dying' };
    const learned = { stage: 'gate', movedDistance: 5, scrubbedHours: 10, deaths: 1 };
    expect(stepTutorial(learned, previous, createSession(world), { died: false, reset: true })).toEqual(learned);
    expect(createTutorial().stage).toBe('move');
  });

  it('counts exposure as a lesson and handles clock advancement through midnight', () => {
    const initial = createSession(world);
    let learned = stepTutorial(createTutorial(), initial, { ...initial, phase: 'dying' }, { died: true, reset: false });
    expect(learned.stage).toBe('time');
    const before = { ...initial, clock: { hour: 23.8 } }, after = { ...initial, clock: { hour: 0.3 } };
    learned = stepTutorial(learned, before, after, events);
    expect(learned.scrubbedHours).toBeCloseTo(0.5);
    expect(learned.stage).toBe('gate');
  });
});

describe('castle approach completion', () => {
  it('completes on center entry, then freezes movement and time until reset', () => {
    const initial = createSession(world);
    const near = { ...initial, player: { ...initial.player, x: 1.8 } };
    expect(stepSession(near, idle, 0, world).session.phase).toBe('alive');
    const entered = { ...initial, player: { ...initial.player, x: 2 } };
    const complete = stepSession(entered, idle, 0, world).session;
    expect(complete.phase).toBe('complete');
    const input = { ...idle, movement: { x: 1, y: 1, timeMode: false }, advancingTime: true };
    expect(stepSession(complete, input, 2, world).session).toBe(complete);
    expect(stepSession(complete, { ...input, restart: true }, 2, world).session).toEqual(initial);
    expect(stepTutorial(createTutorial(), entered, complete, events).stage).toBe('complete');
  });

  it('does not award completion when the player reaches an exposed exit in sunlight', () => {
    const exposedWorld = { ...world, shadowField: { update: () => [] } };
    const session = { ...createSession(exposedWorld), player: { ...createSession(exposedWorld).player, x: 3 }, sun: getSunState(12) };
    const result = stepSession(session, idle, 0, exposedWorld);
    expect(result.died).toBe(true);
    expect(result.session.phase).toBe('dying');
  });
});
