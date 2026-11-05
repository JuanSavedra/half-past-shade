import { describe, expect, it } from 'vitest';
import { CLOCK } from '../src/config.js';
import { createClock, readClockInput, stepClock } from '../src/time/clock.js';

describe('player-controlled clock', () => {
  it('starts at 06:00 and recreates that state for reset', () => {
    const initial = createClock();
    const advanced = stepClock(initial, true, 4);
    expect(initial.hour).toBe(6);
    expect(advanced.hour).not.toBe(initial.hour);
    expect(createClock()).toEqual(initial);
    expect(createClock()).not.toBe(initial);
  });

  it.each([
    { codes: [] },
    { codes: ['ShiftRight'] },
    { codes: ['KeyA'] },
    { codes: ['KeyD'] },
    { codes: ['ArrowRight'] },
  ])('keeps time frozen without left Shift (keys: $codes)', ({ codes }) => {
    const state = createClock();
    expect(stepClock(state, readClockInput(new Set(codes)), 10)).toEqual(state);
  });

  it('advances continuously with left Shift alone and stops immediately on release', () => {
    const keys = new Set(['ShiftLeft']);
    const advanced = stepClock(createClock(), readClockInput(keys), 2.5);
    expect(advanced.hour).toBeCloseTo(6 + CLOCK.hoursPerSecond * 2.5);
    keys.clear();
    expect(stepClock(advanced, readClockInput(keys), 5)).toEqual(advanced);
    keys.add('ShiftRight');
    expect(stepClock(advanced, readClockInput(keys), 5)).toEqual(advanced);
  });

  it('does not change speed or direction when movement keys or right Shift are held', () => {
    const state = createClock();
    const keys = new Set(['ShiftLeft', 'ShiftRight', 'KeyA', 'KeyD', 'ArrowLeft']);
    expect(stepClock(state, readClockInput(keys), 2)).toEqual(stepClock(state, true, 2));
  });

  it.each([0, -1])('does not advance for a nonpositive frame duration of %s', (duration) => {
    const state = createClock();
    expect(stepClock(state, true, duration)).toEqual(state);
  });

  it('continues into the night after 18:00', () => {
    expect(stepClock({ hour: 17.5 }, true, 1 / CLOCK.hoursPerSecond).hour).toBeCloseTo(18.5);
  });

  it('wraps midnight to 00:00 and preserves elapsed time across multiple days', () => {
    expect(stepClock({ hour: 23 }, true, 1 / CLOCK.hoursPerSecond).hour).toBe(0);
    expect(stepClock({ hour: 23.75 }, true, 0.5 / CLOCK.hoursPerSecond).hour).toBeCloseTo(0.25);
    expect(stepClock(createClock(), true, 50 / CLOCK.hoursPerSecond).hour).toBeCloseTo(8);
  });

  it('produces the same time for held and released durations across frame rates', () => {
    function simulate(frameRate) {
      let state = createClock();
      for (const [advancing, seconds] of [
        [true, 20],
        [false, 5],
        [true, 7],
      ]) {
        for (let frame = 0; frame < frameRate * seconds; frame++) {
          state = stepClock(state, advancing, 1 / frameRate);
        }
      }
      return state;
    }
    expect(simulate(30).hour).toBeCloseTo(9);
    expect(simulate(144).hour).toBeCloseTo(simulate(30).hour);
  });
});
