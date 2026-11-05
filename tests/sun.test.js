import { describe, expect, it } from 'vitest';
import { SUN } from '../src/config.js';
import { getSunState, resolveSunSettings } from '../src/time/sun.js';

describe('clock-driven sun geometry', () => {
  it.each([
    { hour: 0, daytime: false },
    { hour: 5.99, daytime: false },
    { hour: 6, daytime: true },
    { hour: 12, daytime: true },
    { hour: 17.99, daytime: true },
    { hour: 18, daytime: false },
  ])('classifies hour $hour as daytime: $daytime', ({ hour, daytime }) => {
    expect(getSunState(hour).isDaytime).toBe(daytime);
  });

  it('moves the sun from east to west with its highest elevation at noon', () => {
    const morning = getSunState(6);
    const noon = getSunState(12);
    const afternoon = getSunState(17.99);
    expect(morning.direction.x).toBeGreaterThan(0);
    expect(noon.direction.x).toBeCloseTo(0);
    expect(afternoon.direction.x).toBeLessThan(0);
    expect((noon.elevation * 180) / Math.PI).toBeCloseTo(SUN.maxElevationDegrees);
    expect(getSunState(9).elevation).toBeCloseTo(getSunState(15).elevation);
  });

  it('keeps daytime elevation above the minimum to prevent unbounded future shadow projections', () => {
    for (const hour of [6, 6.01, 17.99]) {
      const sun = getSunState(hour);
      expect((sun.elevation * 180) / Math.PI).toBeCloseTo(SUN.minElevationDegrees);
      expect(sun.direction.z).toBeGreaterThan(0);
    }
  });

  it('returns a unit direction in ground-plane x/y and height z coordinates', () => {
    for (const hour of [0, 6, 9, 12, 15, 18, 21]) {
      const { x, y, z } = getSunState(hour).direction;
      expect(Math.hypot(x, y, z)).toBeCloseTo(1);
    }
  });

  it('rotates the ground direction with the configured azimuth offset without changing elevation', () => {
    const original = getSunState(9);
    const rotated = getSunState(9, { ...SUN, azimuthOffsetDegrees: 90 });
    expect(rotated.elevation).toBe(original.elevation);
    expect(rotated.direction.x).toBeCloseTo(-original.direction.y);
    expect(rotated.direction.y).toBeCloseTo(original.direction.x);
    expect(rotated.direction.z).toBeCloseTo(original.direction.z);
  });

  it('recreates the same sun state for the same time regardless of prior queries or day count', () => {
    const morning = getSunState(9);
    getSunState(18);
    expect(getSunState(9)).toEqual(morning);
    expect(getSunState(33)).toEqual(morning);
    expect(getSunState(-15)).toEqual(morning);
    expect(getSunState(24)).toEqual(getSunState(0));
  });

  it('applies per-level azimuth offset and maximum elevation over the defaults', () => {
    const settings = resolveSunSettings({ azimuthOffsetDegrees: 30, maxElevationDegrees: 50 });
    expect(settings).toEqual({ ...SUN, azimuthOffsetDegrees: 30, maxElevationDegrees: 50 });
    expect((getSunState(12, settings).elevation * 180) / Math.PI).toBeCloseTo(50);
  });

  it('keeps the default sun settings when the level declares none or a partial override', () => {
    expect(resolveSunSettings(undefined)).toEqual(SUN);
    expect(resolveSunSettings(undefined)).not.toBe(SUN);
    expect(resolveSunSettings({ maxElevationDegrees: 40 })).toEqual({ ...SUN, maxElevationDegrees: 40 });
    expect(resolveSunSettings({ azimuthOffsetDegrees: -15 })).toEqual({ ...SUN, azimuthOffsetDegrees: -15 });
  });

  it.each([
    { label: 'elevation at the minimum', sun: { maxElevationDegrees: SUN.minElevationDegrees } },
    { label: 'elevation above 90', sun: { maxElevationDegrees: 91 } },
    { label: 'NaN elevation', sun: { maxElevationDegrees: NaN } },
    { label: 'infinite azimuth', sun: { azimuthOffsetDegrees: Infinity } },
  ])('rejects an invalid sun override ($label)', ({ sun }) => {
    expect(() => resolveSunSettings(sun)).toThrow(RangeError);
  });
});
