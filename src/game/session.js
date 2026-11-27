// @ts-check
import { DEATH, PLAYER } from '../config.js';
import { createPlayer, stepPlayer } from '../player/movement.js';
import {
  clockHour,
  createClock,
  createClockAt,
  getTimeLimitReached,
  hourCrossings,
  secondsToClockSteps,
  stepClock,
} from '../time/clock.js';
import { getLighting } from '../time/lighting.js';
import { hasReachedExit } from './objectives.js';
import { NO_MECHANISMS } from './mechanisms.js';
import { isExposed, isExposureActive, NO_EXPOSURE, sessionExposure } from './exposure.js';
import { normalizeRuleOverrides, resolveRules } from './rules.js';
import {
  EMPTY_LAMP_LOG,
  findInteractableLamp,
  getLampStates,
  pruneLampLog,
  sameLampStates,
  toggleLampInLog,
} from './lamps.js';

/** @import { Lamp, LampState, MechanismFrame, RuleOverrides, Session, SessionEvent, SessionInput, SessionStepResult, World } from '../types.js' */

/** @type {readonly Lamp[]} */
const NO_LAMPS = Object.freeze([]);

/** @param {World} world */
const lampsOf = (world) => world.lamps ?? NO_LAMPS;

/** @param {World} world */
const mechanismSystem = (world) => world.mechanisms ?? NO_MECHANISMS;

/**
 * Hand-written worlds without a mechanism system collide against their own colliders.
 * @param {World} world @param {MechanismFrame} frame
 */
const solidColliders = (world, frame) => (world.mechanisms ? frame.solidColliders : world.colliders);

/**
 * Fresh session at the window start. Runtime rule overrides (for example development light immunity) only change
 * session.rules; they never change the start, clock, lights, lamps, or mechanisms. `startHour` (a resumed ending only)
 * places the clock at the nearest step of that hour inside the window; the state there is the same deterministic
 * function of the step that advancing would reach, with an empty lamp log. Resets always return to the window start.
 * @param {World} world
 * @param {{ ruleOverrides?: RuleOverrides | null, startHour?: number, spawnSeconds?: number, spawnDelaySeconds?: number }} [options]
 * @returns {Session}
 */
export function createSession(world, options = {}) {
  const ruleOverrides = normalizeRuleOverrides(options.ruleOverrides);
  const clock = options.startHour === undefined ? createClock() : createClockAt(options.startHour, world.time);
  const hour = clockHour(clock, world.time);
  const lampLog = EMPTY_LAMP_LOG;
  const lamps = getLampStates(lampsOf(world), lampLog, clock.step);
  const lighting = getLighting(hour, world.sky, lamps);
  const mechanisms = mechanismSystem(world).frameAt(hour);
  const field = world.lightField.update(lighting, mechanisms.parts);
  const player = createPlayer(world.start);
  const rules = resolveRules(world.rules, ruleOverrides);
  const spawnSeconds = Math.max(0, options.spawnSeconds ?? 0);
  return {
    player,
    clock,
    lighting,
    field,
    sun: lighting.sun,
    shadows: field.directionalShadows,
    phase: spawnSeconds > 0 ? 'spawning' : 'alive',
    deathElapsed: 0,
    spawnSeconds,
    spawnElapsed: 0 - Math.max(0, options.spawnDelaySeconds ?? 0),
    mechanisms,
    lampLog,
    lamps,
    rules,
    ruleOverrides,
    // createSession never emits events: an edge lit at the start warns only after it leaves the light and returns.
    exposure: spawnSeconds > 0 ? NO_EXPOSURE : sessionExposure(player, field, rules),
  };
}

/**
 * Resets belong to the current stage load, so they keep its runtime rule overrides.
 * @param {Session} session @param {World} world
 */
const resetSession = (session, world) =>
  createSession(world, { ruleOverrides: session.ruleOverrides, spawnSeconds: session.spawnSeconds });

/**
 * @param {Session} session
 * @param {SessionInput} input
 * @param {number} deltaSeconds
 * @param {World} world
 * @returns {SessionStepResult}
 */
export function stepSession(session, input, deltaSeconds, world) {
  if (input.restart) return { session: resetSession(session, world), events: [{ type: 'reset', cause: 'restart' }] };
  const delta = Math.max(0, deltaSeconds);

  if (session.phase === 'complete') return { session, events: [] };

  // Entry is outside clock time: no movement, interaction, exposure, or mechanism evaluation can run until it ends.
  if (session.phase === 'spawning') {
    const spawnElapsed = Math.min(session.spawnSeconds, session.spawnElapsed + delta);
    const phase = spawnElapsed + 1e-9 >= session.spawnSeconds ? 'alive' : 'spawning';
    return { session: { ...session, spawnElapsed, phase }, events: [] };
  }

  if (session.phase === 'dying') {
    const deathElapsed = session.deathElapsed + delta;
    // Fixed-step sums can land a few floating-point bits below the intended duration.
    if (deathElapsed + 1e-9 >= DEATH.durationSeconds) {
      return { session: resetSession(session, world), events: [{ type: 'reset', cause: 'death' }] };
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

  // Rewinding before a toggle discards it; the interact press is taken only while the clock is held still.
  let lampLog = pruneLampLog(session.lampLog, clock.step);
  /** @type {Lamp | null} */
  let toggled = null;
  if (input.interact && input.timeDirection === 0) {
    toggled = findInteractableLamp(lampsOf(world), session.player);
    if (toggled) lampLog = toggleLampInLog(lampLog, toggled.id, clock.step);
  }
  const nextLamps = lampLog === session.lampLog ? session.lamps : getLampStates(lampsOf(world), lampLog, clock.step);
  const lamps = sameLampStates(nextLamps, session.lamps) ? session.lamps : nextLamps;
  if (toggled) {
    const id = toggled.id;
    const on = /** @type {LampState} */ (lamps.find((lamp) => lamp.id === id)).active;
    events.push({ type: 'lampToggled', lampId: id, hour, on });
  }

  player = stepPlayer(player, input.movement, delta, solidColliders(world, mechanisms), world.bounds);
  const lighting = clockMoved || lamps !== session.lamps ? getLighting(hour, world.sky, lamps) : session.lighting;
  const field =
    lighting === session.lighting && mechanisms === session.mechanisms
      ? session.field
      : world.lightField.update(lighting, mechanisms.parts);
  // The light field is always built (rendering and debug read it); only the death query honors the rules.
  const died = isExposed(player, { field }, session.rules);
  const complete = !died && hasReachedExit(player, world.exit);
  if (died) events.push({ type: 'died' });
  else if (complete) events.push({ type: 'completed' });
  if (died || complete) player = { ...player, moving: false, timeMode: false };
  // Edge warning: computed after the unchanged center death rule; died and completed end any danger silently.
  const exposure = died || complete ? NO_EXPOSURE : sessionExposure(player, field, session.rules);
  if (!died && !complete) {
    const wasActive = isExposureActive(session.exposure);
    const isActive = isExposureActive(exposure);
    if (!wasActive && isActive) {
      events.push({
        type: 'dangerStarted',
        lightId: /** @type {string} */ (exposure.lightId),
        lightKind: /** @type {import('../types.js').LightKind} */ (exposure.lightKind),
      });
    } else if (wasActive && !isActive) {
      events.push({ type: 'dangerEnded' });
    }
  }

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
      spawnSeconds: session.spawnSeconds,
      spawnElapsed: session.spawnElapsed,
      mechanisms,
      lampLog,
      lamps,
      rules: session.rules,
      ruleOverrides: session.ruleOverrides,
      exposure,
    },
    events,
  };
}
