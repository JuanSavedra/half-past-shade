// @ts-check
import { CLOCK, SUN } from '../config.js';

/** @import { SunState } from '../types.js' */

/**
 * @param {number} hour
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
