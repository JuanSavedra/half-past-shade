// @ts-check
import { CLOCK, SUN } from '../config.js';

/** @import { LevelSun, SunState } from '../types.js' */

/**
 * Resolves a level's optional `sun` overrides over the configured defaults.
 * @param {LevelSun | undefined} [sun]
 * @returns {typeof SUN}
 */
export function resolveSunSettings(sun) {
  const settings = { ...SUN };
  if (sun?.azimuthOffsetDegrees !== undefined) settings.azimuthOffsetDegrees = sun.azimuthOffsetDegrees;
  if (sun?.maxElevationDegrees !== undefined) settings.maxElevationDegrees = sun.maxElevationDegrees;
  if (!Number.isFinite(settings.azimuthOffsetDegrees)) {
    throw new RangeError(
      `Invalid sun azimuthOffsetDegrees: expected a finite number, received ${settings.azimuthOffsetDegrees}`,
    );
  }
  const elevation = settings.maxElevationDegrees;
  if (!Number.isFinite(elevation) || elevation <= SUN.minElevationDegrees || elevation > 90) {
    throw new RangeError(
      `Invalid sun maxElevationDegrees: expected ${SUN.minElevationDegrees} < value <= 90, received ${elevation}`,
    );
  }
  return settings;
}

/**
 * @param {number} hour May be an unwrapped stage hour (0–48); the returned `hour` is normalized to [0, 24).
 * @param {typeof SUN} [settings]
 * @returns {SunState}
 */
export function getSunState(hour, settings = SUN) {
  const normalizedHour = ((hour % CLOCK.hoursPerDay) + CLOCK.hoursPerDay) % CLOCK.hoursPerDay;
  const progress = (normalizedHour - settings.sunriseHour) / (settings.sunsetHour - settings.sunriseHour);
  const isDaytime = normalizedHour >= settings.sunriseHour && normalizedHour < settings.sunsetHour;
  const radians = Math.PI / 180;
  const azimuth = Math.PI * progress + settings.azimuthOffsetDegrees * radians;
  const arcElevation = settings.maxElevationDegrees * radians * Math.sin(Math.PI * progress);
  const elevation = isDaytime ? Math.max(settings.minElevationDegrees * radians, arcElevation) : arcElevation;
  const horizontal = Math.cos(elevation);

  return {
    hour: normalizedHour,
    isDaytime,
    azimuth,
    elevation,
    // Simulation coordinates: x/y are the ground plane, z is height.
    direction: {
      x: Math.cos(azimuth) * horizontal,
      y: Math.sin(azimuth) * horizontal,
      z: Math.sin(elevation),
    },
  };
}
