import { describe, expect, it } from 'vitest';
import { advance, resetAccumulator } from '../src/app/fixed-step.js';

const STEP = 1 / 60;

describe('fixed-step accumulator', () => {
  it('returns zero steps and keeps the remainder for a frame shorter than one step', () => {
    const result = advance(0, 0.01);
    expect(result.steps).toBe(0);
    expect(result.acc).toBeCloseTo(0.01, 12);
  });

  it('accumulates remainders across frames until a full step is reached', () => {
    const first = advance(0, 0.01);
    const second = advance(first.acc, 0.01);
    expect(second.steps).toBe(1);
    expect(second.acc).toBeCloseTo(0.02 - STEP, 12);
  });

  it('runs exactly two steps for a 30 Hz frame', () => {
    const result = advance(0, 1 / 30);
    expect(result.steps).toBe(2);
    expect(result.acc).toBeCloseTo(0, 9);
  });

  it('caps steps at maxSteps and discards excess frame time', () => {
    const fromEmpty = advance(0, 1);
    expect(fromEmpty.steps).toBe(5);
    expect(fromEmpty.acc).toBeCloseTo(0, 9);

    const fromCarry = advance(0.016, 1);
    expect(fromCarry.steps).toBe(5);
    expect(fromCarry.acc).toBeLessThan(STEP + 1e-9);
  });

  it('honors custom step and maxSteps arguments', () => {
    expect(advance(0, 0.35, 0.1, 3).steps).toBe(3);
  });

  it('treats negative, NaN and infinite frame times as zero', () => {
    for (const frameSeconds of [-1, NaN, Infinity]) {
      expect(advance(0.005, frameSeconds)).toEqual({ steps: 0, acc: 0.005 });
    }
  });

  it('produces the same total step count at 30, 60, 120, 144 and 165 Hz over ten seconds', () => {
    for (const hz of [30, 60, 120, 144, 165]) {
      let acc = resetAccumulator();
      let total = 0;
      for (let frame = 0; frame < Math.round(10 * hz); frame += 1) {
        const result = advance(acc, 1 / hz);
        acc = result.acc;
        total += result.steps;
      }
      expect(total, `${hz} Hz`).toBe(600);
    }
  });

  it('never returns a negative or step-sized remainder', () => {
    for (const frameSeconds of [0.007, 0.0169, 0.05, 1 / 144]) {
      let acc = 0;
      for (let frame = 0; frame < 1000; frame += 1) {
        const result = advance(acc, frameSeconds);
        expect(Number.isInteger(result.steps)).toBe(true);
        expect(result.acc).toBeGreaterThanOrEqual(0);
        expect(result.acc).toBeLessThan(STEP + 1e-9);
        acc = result.acc;
      }
    }
  });

  it('resetAccumulator returns a cleared accumulator that yields no steps', () => {
    expect(advance(resetAccumulator(), 0)).toEqual({ steps: 0, acc: 0 });
  });
});
