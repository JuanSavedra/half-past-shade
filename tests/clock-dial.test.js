import { describe, expect, it } from 'vitest';
import { CLOCK } from '../src/config.js';
import { dialAngle, computeDialLayout, createDialStage } from '../src/ui/clock-dial.js';
import { resolveTimeWindow } from '../src/time/clock.js';

const TAU = Math.PI * 2;
const mark = (hour, kind = 'gate-open', mechanismId = 'gate') => ({
  hour,
  kind,
  mechanismId,
  mechanismType: 'clock-gate',
});

describe('stage clock dial', () => {
  it('maps stage hours to the dial with noon at the top and 06:00 on the left', () => {
    for (const [hour, angle] of [
      [0, Math.PI / 2],
      [6, Math.PI],
      [12, (3 * Math.PI) / 2],
      [18, 0],
    ])
      expect(dialAngle(hour)).toBeCloseTo(angle);
  });
  it('treats unwrapped hours past midnight like their wall-clock hour', () => {
    expect(dialAngle(28)).toBeCloseTo(dialAngle(4));
    expect(dialAngle(48)).toBeCloseTo(dialAngle(0));
    for (let hour = 0; hour <= 48; hour += 0.25) {
      expect(dialAngle(hour)).toBeGreaterThanOrEqual(0);
      expect(dialAngle(hour)).toBeLessThan(TAU);
    }
  });
  it('draws the window clockwise and dims only the remainder', () => {
    const layout = computeDialLayout({ min: 6, max: 12 });
    expect(layout.full).toBe(false);
    expect(layout.window.start).toBeCloseTo(Math.PI);
    expect(layout.window.span).toBeCloseTo(Math.PI / 2);
    expect(layout.window.largeArc).toBe(false);
    expect(layout.remainder.start).toBeCloseTo(layout.window.end);
    expect(layout.remainder.span).toBeCloseTo((3 * Math.PI) / 2);
    expect(layout.remainder.largeArc).toBe(true);
    expect(layout.window.span + layout.remainder.span).toBeCloseTo(TAU);
    expect(layout.edges.map((edge) => edge.edge)).toEqual(['min', 'max']);
    expect(layout.edges[0].angle).toBeCloseTo(Math.PI);
    expect(layout.edges[1].angle).toBeCloseTo((3 * Math.PI) / 2);
  });
  it('keeps a window crossing midnight as one continuous arc', () => {
    const layout = computeDialLayout({ min: 20, max: 28 });
    expect(layout.full).toBe(false);
    expect(layout.window.start).toBeCloseTo(dialAngle(20));
    expect(layout.window.span).toBeCloseTo((TAU * 8) / 24);
    expect(layout.window.end).toBeGreaterThan(dialAngle(24));
    expect(layout.edges[1].angle).toBeCloseTo(dialAngle(4));
  });
  it.each([
    { min: 6, max: 30 },
    { min: 0, max: 48 },
  ])('marks a window of at least 24 hours as a full ring: %j', (time) => {
    const layout = computeDialLayout(time);
    expect(layout.full).toBe(true);
    expect(layout.remainder).toBeNull();
    expect(layout.window.span).toBeCloseTo(TAU);
    expect(layout.edges[1].angle).toBeCloseTo(dialAngle(time.max));
  });
  it.each([
    { min: 6, max: 6 },
    { min: 10, max: 6 },
    { min: NaN, max: 8 },
    { min: 0, max: Infinity },
  ])('rejects an invalid time window: %j', (time) => {
    expect(() => computeDialLayout(time)).toThrow('invalid time window');
  });
  it('preserves collected mark order, identity, angles, and opening or closing meaning', () => {
    const marks = [
      mark(8),
      mark(11, 'awning-close', 'awning'),
      mark(12, 'open', 'shutter'),
      mark(13, 'close', 'shutter'),
      mark(14, 'turn', 'rotor'),
    ];
    const time = Object.freeze({ min: 6, max: 17 });
    marks.forEach(Object.freeze);
    Object.freeze(marks);
    const layout = computeDialLayout(time, marks);
    expect(layout.marks.map((entry) => entry.flavor)).toEqual(['open', 'close', 'open', 'close', 'other']);
    layout.marks.forEach((entry, index) => {
      expect(entry).toMatchObject(marks[index]);
      expect(entry.angle).toBeCloseTo(dialAngle(marks[index].hour));
      expect(entry.stack).toBe(0);
    });
    expect(computeDialLayout(time, marks)).toEqual(layout);
  });
  it('stacks coincident marks including repeated wall-clock hours and the circular seam', () => {
    const marks = [mark(8), mark(8, 'close', 'other'), mark(32), mark(9), mark(18 - 1e-8), mark(18 + 1e-8)];
    expect(computeDialLayout({ min: 6, max: 36 }, marks).marks.map((entry) => entry.stack)).toEqual([0, 1, 2, 0, 0, 1]);
  });
  it.each([undefined, { min: 20.5, max: 27.5 }])(
    'uses the session window resolver and the shared mark collector: %j',
    (time) => {
      const mechanisms = [{ id: 'test', type: 'test-door' }];
      const marks = [mark(21)];
      const calls = [];
      const collect = (specs, window) => {
        calls.push({ specs, window });
        return marks;
      };
      const stage = createDialStage({ time }, { mechanisms }, { collect });
      expect(stage.time).toEqual(resolveTimeWindow(time));
      if (!time) expect(stage.time).toEqual(CLOCK.defaultWindow);
      expect(calls[0].specs).toBe(mechanisms);
      expect(calls[0].window).toBe(stage.time);
      expect(stage.layout.marks[0]).toMatchObject(marks[0]);
      createDialStage({ time }, {}, { collect });
      expect(calls[1].specs).toEqual([]);
    },
  );
});
