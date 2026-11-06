// @ts-check
import { CLOCK, MOON } from '../config.js';

/** @import { LevelMoon, MoonOverrides, MoonSettings, MoonState } from '../types.js' */

/** @param {number} value @param {number} period @returns {number} value modulo period, in [0, period). */
function wrap(value, period) {
  const wrapped = value - Math.floor(value / period) * period;
  return wrapped >= period ? 0 : wrapped;
}

/**
 * Resolves a level's `moon` block into the world's normalized moon: null for a stage without a moon,
 * otherwise complete overrides with the configured defaults.
 * @param {LevelMoon | null | undefined} moon
 * @returns {MoonOverrides | null}
 */
export function resolveMoonOverrides(moon) {
  if (moon === null) return null;
  return {
    azimuthOffsetDegrees: moon?.azimuthOffsetDegrees ?? MOON.azimuthOffsetDegrees,
    phase: moon?.phase ?? MOON.defaultPhase,
  };
}

/**
 * Moon state at an hour. Uses the sun's directional curve (rises in the east, +x, and sets in the west)
 * over [riseHour, setHour), which crosses midnight, with a lower arc and a higher elevation floor.
 * @param {number} hour May be an unwrapped stage hour (0–48) or negative; the returned `hour` is in [0, 24).
 * @param {LevelMoon} [overrides] Per-stage azimuth offset and cosmetic phase.
 * @param {MoonSettings} [settings]
 * @returns {MoonState}
 */
export function getMoonState(hour, overrides = {}, settings = MOON) {
  const day = CLOCK.hoursPerDay;
  const span = wrap(settings.setHour - settings.riseHour, day);
  if (span === 0) throw new Error('MOON.setHour must differ from MOON.riseHour');
  const normalizedHour = wrap(hour, day);
  const progress = wrap(normalizedHour - settings.riseHour, day) / span;
  const isUp = progress < 1;
  const radians = Math.PI / 180;
  const offset = (overrides.azimuthOffsetDegrees ?? settings.azimuthOffsetDegrees) * radians;
  const azimuth = Math.PI * progress + offset;
  const arcElevation = settings.maxElevationDegrees * radians * Math.sin(Math.PI * progress);
  const elevation = isUp ? Math.max(settings.minElevationDegrees * radians, arcElevation) : arcElevation;
  const horizontal = Math.cos(elevation);
  return {
    hour: normalizedHour,
    isUp,
    azimuth,
    elevation,
    direction: {
      x: Math.cos(azimuth) * horizontal,
      y: Math.sin(azimuth) * horizontal,
      z: Math.sin(elevation),
    },
    phase: wrap(overrides.phase ?? settings.defaultPhase, 1),
  };
}
