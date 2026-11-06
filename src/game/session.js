// @ts-check
import { DEATH, PLAYER } from '../config.js';
import { createPlayer, stepPlayer } from '../player/movement.js';
import {
  clockHour,
  createClock,
  getTimeLimitReached,
  hourCrossings,
  secondsToClockSteps,
  stepClock,
} from '../time/clock.js';
import { getLighting } from '../time/lighting.js';
import { hasReachedExit } from './objectives.js';
import { NO_MECHANISMS } from './mechanisms.js';
import { isExposed } from './exposure.js';

/** @import { MechanismFrame, Session, SessionEvent, SessionInput, SessionStepResult, World } from '../types.js' */

/** @param {World} world */
const mechanismSystem = (world) => world.mechanisms ?? NO_MECHANISMS;

/**
 * Hand-written worlds without a mechanism system collide against their own colliders.
 * @param {World} world @param {MechanismFrame} frame
 */
const solidColliders = (world, frame) => (world.mechanisms ? frame.solidColliders : world.colliders);

/**
 * @param {World} world
 * @returns {Session}
 */
export function createSession(world) {
  const clock = createClock();
  const hour = clockHour(clock, world.time);
  const lighting = getLighting(hour, world.sky);
  const mechanisms = mechanismSystem(world).frameAt(hour);
  const field = world.lightField.update(lighting, mechanisms.parts);
  return {
    player: createPlayer(world.start),
    clock,
    lighting,
    field,
    sun: lighting.sun,
    shadows: field.directionalShadows,
    phase: 'alive',
    deathElapsed: 0,
    mechanisms,
  };
}

/**
 * @param {Session} session
 * @param {SessionInput} input
 * @param {number} deltaSeconds
 * @param {World} world
 * @returns {SessionStepResult}
 */
export function stepSession(session, input, deltaSeconds, world) {
  if (input.restart) return { session: createSession(world), events: [{ type: 'reset', cause: 'restart' }] };
  const delta = Math.max(0, deltaSeconds);

  if (session.phase === 'complete') return { session, events: [] };

  if (session.phase === 'dying') {
    const deathElapsed = session.deathElapsed + delta;
    if (deathElapsed >= DEATH.durationSeconds) {
      return { session: createSession(world), events: [{ type: 'reset', cause: 'death' }] };
    }
    return { session: { ...session, deathElapsed }, events: [] };
  }

  /** @type {SessionEvent[]} */
  const events = [];
  const turning = input.timeDirection === 1 || input.timeDirection === -1;
  const steps = turning ? secondsToClockSteps(delta) : 0;
  const clock = stepClock(session.clock, input.timeDirection, steps, world.time);
  // Compare steps, not references: releasing at a bound creates a new clock with the same step.
  const clockMoved = clock.step !== session.clock.step;
  const previousHour = clockHour(session.clock, world.time);
  const hour = clockHour(clock, world.time);
  if (clockMoved) events.push(...hourCrossings(previousHour, hour));
  const edge = getTimeLimitReached(session.clock, clock);
  if (edge !== null) events.push({ type: 'timeLimitReached', edge });

  const system = mechanismSystem(world);
  const mechanisms = system.frameAt(hour, session.mechanisms);
  let player = session.player;
  if (clockMoved) {
    for (const change of system.changes(session.mechanisms, mechanisms)) {
      events.push({ type: 'mechanismChanged', ...change });
    }
    const resolved = system.resolvePlayer(player, previousHour, hour, mechanisms, world.bounds, PLAYER.radius);
    player = resolved.player;
    for (const push of resolved.pushes) events.push({ type: 'pushed', ...push });
  }

  player = stepPlayer(player, input.movement, delta, solidColliders(world, mechanisms), world.bounds);
  const lighting = clockMoved ? getLighting(hour, world.sky) : session.lighting;
  const field =
    lighting === session.lighting && mechanisms === session.mechanisms
      ? session.field
      : world.lightField.update(lighting, mechanisms.parts);
  const died = isExposed(player, { field }, world.rules);
  const complete = !died && hasReachedExit(player, world.exit);
  if (died) events.push({ type: 'died' });
  else if (complete) events.push({ type: 'completed' });
  if (died || complete) player = { ...player, moving: false, timeMode: false };

  return {
    session: {
      player,
      clock,
      lighting,
      field,
      sun: lighting.sun,
      shadows: field.directionalShadows,
      phase: died ? 'dying' : complete ? 'complete' : 'alive',
      deathElapsed: 0,
      mechanisms,
    },
    events,
  };
}
