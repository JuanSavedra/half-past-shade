// @ts-check
import { CLOCK } from '../config.js';

/** @import { Clock } from '../types.js' */

/** @returns {Clock} */
export function createClock() {
  return { hour: CLOCK.startHour };
}

/**
 * @param {Set<string>} keys
 * @returns {boolean}
 */
export function readClockInput(keys) {
  return keys.has('ShiftLeft');
}

/**
 * @param {Clock} state
 * @param {boolean} advancing
 * @param {number} deltaSeconds
 * @returns {Clock}
 */
export function stepClock(state, advancing, deltaSeconds) {
  if (!advancing || deltaSeconds <= 0) return state;

  return {
    hour: (state.hour + CLOCK.hoursPerSecond * deltaSeconds) % CLOCK.hoursPerDay,
  };
}
