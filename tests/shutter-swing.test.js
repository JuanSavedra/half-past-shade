import { describe, expect, it } from 'vitest';
import { WINDOW_VIEW } from '../src/config.js';
import { isShutterClosed } from '../src/mechanisms/shutter.js';
import { shutterClosure, shutterSwingDuration } from '../src/world/shutter-swing.js';

// The drawn leaves must never look fully closed while the gameplay shutter lights the opening, must be fully closed
// the moment the occluder appears, and fully open the moment it disappears.
const OPTIONS = {
  swingHours: WINDOW_VIEW.shutterSwingHours,
  settleFraction: WINDOW_VIEW.shutterSettleFraction,
  settleAmplitude: WINDOW_VIEW.shutterSettleAmplitude,
};
const SPECS = [
  { closeFrom: 8.25, closeTo: 8.95 }, // short schedule: the swing is clamped
  { closeFrom: 9.05, closeTo: 9.75 },
  { closeFrom: 19.25, closeTo: 20.5 },
  { closeFrom: 23.5, closeTo: 26.15 }, // across midnight on unwrapped hours
];

describe('shutter leaf swing', () => {
  it('covers the opening fully only while the gameplay shutter is closed', () => {
    for (const spec of SPECS) {
      for (let hour = spec.closeFrom - 1; hour <= spec.closeTo + 1; hour += 0.001) {
        const closure = shutterClosure(spec, hour, OPTIONS);
        expect(closure).toBeGreaterThanOrEqual(0);
        expect(closure).toBeLessThanOrEqual(1);
        if (closure === 1) expect(isShutterClosed(spec, hour)).toBe(true);
      }
    }
  });

  it('is fully closed at closeFrom and fully open at and after closeTo', () => {
    for (const spec of SPECS) {
      expect(shutterClosure(spec, spec.closeFrom, OPTIONS)).toBe(1);
      expect(shutterClosure(spec, spec.closeFrom - 1e-6, OPTIONS)).toBeLessThan(1);
      expect(shutterClosure(spec, spec.closeTo, OPTIONS)).toBe(0);
      expect(shutterClosure(spec, spec.closeTo + 0.5, OPTIONS)).toBe(0);
      const d = shutterSwingDuration(spec, OPTIONS.swingHours);
      expect(shutterClosure(spec, spec.closeFrom - d, OPTIONS)).toBe(0);
      expect(shutterClosure(spec, spec.closeTo - d, OPTIONS)).toBe(1);
    }
  });

  it('clamps the swing to half the closed interval so the two swings never overlap', () => {
    const spec = { closeFrom: 8.25, closeTo: 8.95 };
    expect(shutterSwingDuration(spec, 2)).toBeCloseTo(0.35, 12);
    const options = { ...OPTIONS, swingHours: 2 };
    expect(shutterClosure(spec, 8.6, options)).toBe(1);
    expect(shutterClosure(spec, 8.25 - 0.36, options)).toBe(0);
  });

  it('gives the same pose for the same hour in any call order', () => {
    const spec = SPECS[1];
    const hours = [9.6, 8.8, 9.7, 9.0, 9.6, 8.8];
    const poses = hours.map((hour) => shutterClosure(spec, hour, OPTIONS));
    expect(poses[4]).toBe(poses[0]);
    expect(poses[5]).toBe(poses[1]);
  });
});
