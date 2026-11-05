import { describe, expect, it } from 'vitest';
import { CLOCK, SIM } from '../src/config.js';
import {
  CLOCK_STEPS_PER_HOUR,
  clockHour,
  createClock,
  getClockMaxStep,
  getTimeLimitReached,
  hourCrossings,
  hourToClockStep,
  resolveTimeWindow,
  secondsToClockSteps,
  stepClock,
} from '../src/time/clock.js';
import { getSunState } from '../src/time/sun.js';

const day = { min: 6, max: 17.5 };
const overnight = { min: 20, max: 28 };

function stepEach(state, direction, steps, window) {
  let current = state;
  for (let i = 0; i < steps; i++) current = stepClock(current, direction, 1, window);
  return current;
}

describe('stage clock window', () => {
  it('starts at step zero, which is the window minimum, and recreates an equal state for reset', () => {
    const initial = createClock();
    expect(initial).toEqual({ step: 0, limit: null });
    expect(createClock()).toEqual(initial);
    expect(createClock()).not.toBe(initial);
    expect(clockHour(createClock(), { min: 9, max: 15 })).toBe(9);
  });

  it('derives a whole number of clock steps per hour from the fixed simulation step', () => {
    expect(CLOCK_STEPS_PER_HOUR).toBe(60);
    expect(Number.isInteger(CLOCK_STEPS_PER_HOUR)).toBe(true);
  });

  it('computes the maximum step of a window, flooring durations that are not whole steps', () => {
    expect(getClockMaxStep({ min: 6, max: 17.5 })).toBe(690);
    expect(getClockMaxStep({ min: 6, max: 17.75 })).toBe(705);
    expect(getClockMaxStep(overnight)).toBe(480);
    expect(getClockMaxStep({ min: 6, max: 30 })).toBe(1440);
    const uneven = { min: 6, max: 7.005 };
    expect(getClockMaxStep(uneven)).toBe(60);
    const clamped = stepClock(createClock(), 1, 1000, uneven);
    expect(clamped).toEqual({ step: 60, limit: 'max' });
    expect(clockHour(clamped, uneven)).toBe(7);
  });

  it('reaches whole hours exactly from integer steps', () => {
    const long = { min: 6, max: 20 };
    expect(clockHour(stepEach(createClock(), 1, 720, long), long)).toBe(18);
    expect(clockHour(stepEach(createClock(), 1, 240, overnight), overnight)).toBe(24);
    expect(clockHour(stepClock(createClock(), 1, 5000, day), day)).toBe(17.5);
  });

  it('converts between hours and steps without drift', () => {
    for (const window of [{ min: 6, max: 17.75 }, overnight]) {
      for (let step = 0; step <= getClockMaxStep(window); step++) {
        expect(hourToClockStep(clockHour({ step }, window), window)).toBe(step);
      }
    }
  });

  it.each([
    { seconds: SIM.stepSeconds, steps: 1 },
    { seconds: 1 / 30, steps: 2 },
    { seconds: 0.5, steps: 30 },
    { seconds: 0, steps: 0 },
    { seconds: -1, steps: 0 },
    { seconds: NaN, steps: 0 },
    { seconds: Infinity, steps: 0 },
  ])('converts a simulation duration of $seconds s into $steps whole steps', ({ seconds, steps }) => {
    expect(secondsToClockSteps(seconds)).toBe(steps);
  });

  it('rejects a simulation duration that is not a whole number of steps', () => {
    expect(() => secondsToClockSteps(0.02)).toThrow(RangeError);
  });

  it('falls back to the configured default window when the level declares none', () => {
    const window = resolveTimeWindow(undefined);
    expect(window).toEqual(CLOCK.defaultWindow);
    expect(window).not.toBe(CLOCK.defaultWindow);
    expect(resolveTimeWindow(null)).toEqual(CLOCK.defaultWindow);
    expect(clockHour(createClock())).toBe(CLOCK.defaultWindow.min);
  });

  it.each([
    { label: 'empty', time: { min: 12, max: 12 } },
    { label: 'reversed', time: { min: 20, max: 12 } },
    { label: 'negative min', time: { min: -1, max: 6 } },
    { label: 'max above 48', time: { min: 6, max: 48.5 } },
    { label: 'min at 24', time: { min: 24, max: 30 } },
    { label: 'longer than a day', time: { min: 2, max: 26.5 } },
    { label: 'NaN min', time: { min: NaN, max: 10 } },
    { label: 'missing min', time: { max: 10 } },
    { label: 'string', time: '06-18' },
  ])('rejects invalid time windows ($label)', ({ time }) => {
    expect(() => resolveTimeWindow(time)).toThrow(RangeError);
  });

  it('accepts windows at the duration and start limits', () => {
    for (const time of [
      { min: 6, max: 30 },
      { min: 23.5, max: 28 },
      { min: 5, max: 8 },
    ]) {
      expect(resolveTimeWindow(time)).toEqual(time);
    }
  });

  it('keeps unwrapped windows that cross midnight', () => {
    expect(resolveTimeWindow({ min: 20, max: 28, extra: true })).toEqual({ min: 20, max: 28 });
  });

  it('advances with direction 1 and rewinds with direction -1 by the same number of steps', () => {
    const start = { step: 300, limit: null };
    expect(stepClock(start, 1, 45, day).step).toBe(345);
    expect(stepClock(start, -1, 45, day).step).toBe(255);
  });

  it('returns to the identical step after advancing and rewinding the same number of steps', () => {
    for (const initial of [0, 137, 600]) {
      const start = { step: initial, limit: null };
      const steps = Math.min(80, getClockMaxStep(day) - initial - 1);
      const back = stepEach(stepEach(start, 1, steps, day), -1, steps, day);
      expect(back.step).toBe(initial);
      expect(Object.is(clockHour(back, day), clockHour(start, day))).toBe(true);
    }
  });

  it('matches one call of N steps with N calls of one step', () => {
    for (const [initial, direction, steps] of [
      [100, 1, 250],
      [600, 1, 300],
      [50, -1, 20],
      [50, -1, 200],
    ]) {
      const start = { step: initial, limit: null };
      expect(stepClock(start, direction, steps, day)).toEqual(stepEach(start, direction, steps, day));
    }
  });

  it.each([0, 2, -0.5, true, undefined, NaN])('keeps time frozen for direction %s', (direction) => {
    const state = { step: 100, limit: null };
    expect(stepClock(state, direction, 10, day)).toBe(state);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('does not change for a step count of %s', (steps) => {
    const state = { step: 100, limit: null };
    expect(stepClock(state, 1, steps, day)).toBe(state);
    expect(stepClock(state, -1, steps, day)).toBe(state);
  });

  it('clamps at the window maximum without wrapping and reports the max limit', () => {
    expect(stepClock({ step: 660, limit: null }, 1, 300, day)).toEqual({ step: 690, limit: 'max' });
    const late = stepClock({ step: 420, limit: null }, 1, 300, overnight);
    expect(late).toEqual({ step: 480, limit: 'max' });
    expect(clockHour(late, overnight)).toBe(28);
  });

  it('clamps rewinding at the window minimum and reports the min limit', () => {
    expect(stepClock({ step: 30, limit: null }, -1, 300, day)).toEqual({ step: 0, limit: 'min' });
    const first = stepClock(createClock(), -1, 1, day);
    expect(first).toEqual({ step: 0, limit: 'min' });
    expect(getTimeLimitReached(createClock(), first)).toBe('min');
  });

  it('clears the limit when the direction is released or reversed', () => {
    const atMax = stepClock({ step: 689, limit: null }, 1, 5, day);
    expect(atMax.limit).toBe('max');
    expect(stepClock(atMax, 0, 1, day)).toEqual({ step: 690, limit: null });
    expect(stepClock(atMax, 0, 0, day)).toEqual({ step: 690, limit: null });
    expect(stepClock(atMax, -1, 1, day)).toEqual({ step: 689, limit: null });
  });

  it('reports a reached limit only on the first step that pushes into a bound', () => {
    let state = { step: 689, limit: null };
    const reports = [];
    for (const direction of [1, 1, 0, 1]) {
      const next = stepClock(state, direction, 1, day);
      reports.push(getTimeLimitReached(state, next));
      state = next;
    }
    expect(reports).toEqual(['max', null, null, 'max']);
  });

  it('produces the same step for the same held directions, including clamped segments', () => {
    const script = [
      [1, 1200],
      [0, 180],
      [-1, 240],
      [1, 60],
    ];
    let single = createClock();
    let blocks = createClock();
    for (const [direction, steps] of script) {
      single = stepEach(single, direction, steps, day);
      blocks = stepClock(blocks, direction, steps, day);
    }
    expect(single.step).toBe(510);
    expect(blocks.step).toBe(510);
    expect(clockHour(single, day)).toBe(14.5);
    expect(clockHour(blocks, day)).toBe(14.5);
  });

  it('returns to an identical sun state after advancing and rewinding the same number of steps', () => {
    const start = { step: 137, limit: null };
    const back = stepEach(stepEach(start, 1, 333, day), -1, 333, day);
    expect(getSunState(clockHour(back, day))).toEqual(getSunState(clockHour(start, day)));
  });
});

describe('hour crossings', () => {
  const crossed = (hours, direction) => hours.map((hour) => ({ type: 'hourCrossed', hour, direction }));

  it('hourCrossings returns boundaries in traversal order with direction', () => {
    expect(hourCrossings(6.9, 7)).toEqual(crossed([7], 1));
    expect(hourCrossings(7, 6.9)).toEqual(crossed([7], -1));
    expect(hourCrossings(7, 7.5)).toEqual([]);
    expect(hourCrossings(7.5, 7)).toEqual([]);
    expect(hourCrossings(7, 7)).toEqual([]);
    expect(hourCrossings(5.5, 8.2)).toEqual(crossed([6, 7, 8], 1));
    expect(hourCrossings(25.1, 23.9)).toEqual(crossed([25, 24], -1));
  });
});
