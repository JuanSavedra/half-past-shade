import { describe, expect, it } from 'vitest';
import { MOON, SUN } from '../src/config.js';
import { getMoonState } from '../src/time/moon.js';
import { getSunState } from '../src/time/sun.js';

const degrees = (radians) => (radians * 180) / Math.PI;

describe('moon geometry', () => {
  it('keeps the moon up from 18:00 until just before 06:00', () => {
    for (const hour of [18, 23, 0, 5.99]) expect(getMoonState(hour).isUp, `hour ${hour}`).toBe(true);
    for (const hour of [6, 12, 17.99]) expect(getMoonState(hour).isUp, `hour ${hour}`).toBe(false);
  });

  it('peaks near 40 degrees at midnight and never drops below the 12 degree floor while up', () => {
    expect(degrees(getMoonState(0).elevation)).toBeCloseTo(MOON.maxElevationDegrees);
    expect(degrees(getMoonState(18).elevation)).toBeCloseTo(MOON.minElevationDegrees);
    for (let step = 0; step < 24 * 60; step++) {
      const moon = getMoonState(step / 60);
      if (!moon.isUp) continue;
      expect(degrees(moon.elevation)).toBeGreaterThanOrEqual(MOON.minElevationDegrees - 1e-9);
      expect(degrees(moon.elevation)).toBeLessThanOrEqual(MOON.maxElevationDegrees + 1e-9);
      expect(Math.hypot(moon.direction.x, moon.direction.y, moon.direction.z)).toBeCloseTo(1);
    }
  });

  it('rises in the east and sets in the west, opposite to the setting sun at 18:00', () => {
    const rise = getMoonState(18);
    expect(rise.direction.x).toBeCloseTo(Math.cos((MOON.minElevationDegrees * Math.PI) / 180));
    expect(getSunState(17.99).direction.x).toBeLessThan(0);
    const midnight = getMoonState(0);
    expect(midnight.direction.x).toBeCloseTo(0);
    expect(midnight.direction.y).toBeGreaterThan(0);
    expect(getMoonState(5.99).direction.x).toBeLessThan(0);
  });

  it('returns the same state for unwrapped and negative hours', () => {
    expect(getMoonState(26)).toEqual(getMoonState(2));
    expect(getMoonState(42)).toEqual(getMoonState(18));
    expect(getMoonState(-6)).toEqual(getMoonState(18));
    expect(getMoonState(26).hour).toBe(2);
  });

  it('rotates with the azimuth offset without changing elevation', () => {
    for (const hour of [19, 0, 4.5]) {
      const base = getMoonState(hour);
      const turned = getMoonState(hour, { azimuthOffsetDegrees: 90 });
      expect(turned.elevation).toBe(base.elevation);
      expect(turned.isUp).toBe(base.isUp);
      expect(turned.direction.x).toBeCloseTo(-base.direction.y);
      expect(turned.direction.y).toBeCloseTo(base.direction.x);
      expect(turned.direction.z).toBeCloseTo(base.direction.z);
    }
  });

  it('keeps the moon phase cosmetic', () => {
    for (const hour of [18, 22, 3]) {
      const full = getMoonState(hour, { phase: 0.5 });
      const crescent = getMoonState(hour, { phase: 0.1 });
      expect(crescent.phase).toBe(0.1);
      expect({ ...crescent, phase: full.phase }).toEqual(full);
    }
    expect(getMoonState(0).phase).toBe(MOON.defaultPhase);
    expect(getMoonState(0, { phase: 1.25 }).phase).toBeCloseTo(0.25);
  });

  it('matches moon rise and set to sunset and sunrise in the default configuration', () => {
    expect(MOON.riseHour).toBe(SUN.sunsetHour);
    expect(MOON.setHour).toBe(SUN.sunriseHour);
  });

  it('rejects a configuration whose rise and set hours coincide', () => {
    expect(() => getMoonState(0, {}, { ...MOON, setHour: MOON.riseHour + 24 })).toThrow(/must differ/);
  });
});
