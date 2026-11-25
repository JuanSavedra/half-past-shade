// @ts-check
import { CLOCK, SIM } from '../config.js';

/** @import { ClockState, HourCrossedEvent, TimeDirection, TimeLimit, TimeWindow } from '../types.js' */

const exactStepsPerHour = 1 / (CLOCK.hoursPerSecond * SIM.stepSeconds);

/** Whole fixed simulation steps per game hour (60: one step is one game minute). */
export const CLOCK_STEPS_PER_HOUR = Math.round(exactStepsPerHour);

if (CLOCK_STEPS_PER_HOUR < 1 || Math.abs(exactStepsPerHour - CLOCK_STEPS_PER_HOUR) > 1e-9) {
  throw new Error('Clock configuration must yield a whole number of steps per hour');
}

/**
 * Resolves a level's `time` field into a validated window of unwrapped stage hours.
 * @param {unknown} time
 * @returns {TimeWindow}
 */
export function resolveTimeWindow(time) {
  if (time === undefined || time === null) return { ...CLOCK.defaultWindow };
  const { min, max } = /** @type {{ min?: unknown, max?: unknown }} */ (typeof time === 'object' ? time : {});
  if (
    typeof min !== 'number' ||
    typeof max !== 'number' ||
    !Number.isFinite(min) ||
    !Number.isFinite(max) ||
    min < 0 ||
    min >= CLOCK.hoursPerDay ||
    max <= min ||
    max > CLOCK.maxHour ||
    max - min > CLOCK.hoursPerDay
  ) {
    throw new RangeError(
      `Invalid time window: expected 0 <= min < ${CLOCK.hoursPerDay}, min < max <= ${CLOCK.maxHour} and max - min <= ${CLOCK.hoursPerDay}, received ${describeWindow(time)}`,
    );
  }
  return { min, max };
}

/** @param {unknown} value */
function describeWindow(value) {
  if (value && typeof value === 'object') {
    const { min, max } = /** @type {{ min?: unknown, max?: unknown }} */ (value);
    return `{ min: ${String(min)}, max: ${String(max)} }`;
  }
  return JSON.stringify(value) ?? String(value);
}

/**
 * Last whole step that does not pass the window maximum. The minimum step is always 0.
 * @param {TimeWindow} [window]
 * @returns {number}
 */
export function getClockMaxStep(window = CLOCK.defaultWindow) {
  return Math.floor((window.max - window.min) * CLOCK_STEPS_PER_HOUR + 1e-9);
}

/** @returns {ClockState} */
export function createClock() {
  return { step: 0, limit: null };
}

/**
 * A clock at the nearest step to an unwrapped hour, clamped to the window, with no bound signal.
 * @param {number} hour
 * @param {TimeWindow} [window]
 * @returns {ClockState}
 */
export function createClockAt(hour, window = CLOCK.defaultWindow) {
  if (!Number.isFinite(hour)) return createClock();
  return { step: Math.min(Math.max(hourToClockStep(hour, window), 0), getClockMaxStep(window)), limit: null };
}

/**
 * Moves the clock by whole steps, clamped to the window without wrapping.
 * @param {ClockState} state
 * @param {TimeDirection | unknown} timeDirection
 * @param {number} steps
 * @param {TimeWindow} [window]
 * @returns {ClockState}
 */
export function stepClock(state, timeDirection, steps, window = CLOCK.defaultWindow) {
  const previousLimit = state.limit ?? null;
  const direction = timeDirection === 1 ? 1 : timeDirection === -1 ? -1 : 0;
  // Releasing the direction unlocks a reached bound even when no step elapses.
  if (direction === 0) return previousLimit === null ? state : { step: state.step, limit: null };
  if (!Number.isInteger(steps) || steps <= 0) return state;

  const maxStep = getClockMaxStep(window);
  const target = state.step + direction * steps;
  /** @type {number} */
  let step;
  /** @type {TimeLimit} */
  let limit = null;
  if (direction === 1 && target >= maxStep) {
    step = maxStep;
    limit = 'max';
  } else if (direction === -1 && target <= 0) {
    step = 0;
    limit = 'min';
  } else {
    step = Math.min(Math.max(target, 0), maxStep);
  }
  if (step === state.step && limit === previousLimit) return state;
  return { step, limit };
}

/**
 * Signals a bound only on the first step that pushes into it.
 * @param {ClockState} previous
 * @param {ClockState} next
 * @returns {TimeLimit}
 */
export function getTimeLimitReached(previous, next) {
  return next.limit !== null && next.limit !== (previous.limit ?? null) ? next.limit : null;
}

/**
 * Unwrapped stage hour for a clock state; the only conversion from steps to hours.
 * @param {{ step: number }} clock
 * @param {TimeWindow} [window]
 * @returns {number}
 */
export function clockHour(clock, window = CLOCK.defaultWindow) {
  return window.min + clock.step / CLOCK_STEPS_PER_HOUR;
}

/**
 * Nearest step for an unwrapped hour, without clamping to the window.
 * @param {number} hour
 * @param {TimeWindow} [window]
 * @returns {number}
 */
export function hourToClockStep(hour, window = CLOCK.defaultWindow) {
  return Math.round((hour - window.min) * CLOCK_STEPS_PER_HOUR);
}

/**
 * @param {number} deltaSeconds
 * @returns {number} Whole simulation steps.
 */
export function secondsToClockSteps(deltaSeconds) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return 0;
  const steps = Math.round(deltaSeconds / SIM.stepSeconds);
  if (Math.abs(steps * SIM.stepSeconds - deltaSeconds) > 1e-9) {
    throw new RangeError(`deltaSeconds must be a whole number of simulation steps, received ${deltaSeconds}`);
  }
  return steps;
}

/**
 * Whole-hour boundaries crossed between two unwrapped hours, in traversal order.
 * Arriving exactly on a whole hour crosses it; leaving a whole hour upward does not.
 * @param {number} previousHour
 * @param {number} nextHour
 * @returns {HourCrossedEvent[]}
 */
export function hourCrossings(previousHour, nextHour) {
  /** @type {HourCrossedEvent[]} */
  const crossings = [];
  const from = Math.floor(previousHour);
  const to = Math.floor(nextHour);
  if (nextHour > previousHour) {
    for (let hour = from + 1; hour <= to; hour += 1) crossings.push({ type: 'hourCrossed', hour, direction: 1 });
  } else if (nextHour < previousHour) {
    for (let hour = from; hour > to; hour -= 1) crossings.push({ type: 'hourCrossed', hour, direction: -1 });
  }
  return crossings;
}
