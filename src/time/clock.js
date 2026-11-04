import { CLOCK } from '../config.js';

export function createClock() {
  return { hour: CLOCK.startHour };
}

export function readClockInput(keys) {
  return keys.has('ShiftLeft');
}

export function stepClock(state, advancing, deltaSeconds) {
  if (!advancing || deltaSeconds <= 0) return state;

  return {
    hour: (state.hour + CLOCK.hoursPerSecond * deltaSeconds) % CLOCK.hoursPerDay,
  };
}
