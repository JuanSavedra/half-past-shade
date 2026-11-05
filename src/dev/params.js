// @ts-check
// Development-only URL parameters for level authoring. Callers guard every use with import.meta.env.DEV.
import { CLOCK } from '../config.js';

/** @import { TimeWindow } from '../types.js' */

/**
 * @typedef {object} DevParams
 * @property {string | null} hour Raw value of ?hour= (trimmed); null when absent or empty.
 * @property {boolean} unlockAll True only for ?unlockAll=1.
 * @property {boolean} resetSave True only for ?resetSave=1.
 */

/**
 * @param {string} search e.g. window.location.search
 * @returns {DevParams}
 */
export function parseDevParams(search) {
  const params = new URLSearchParams(search);
  return {
    hour: params.get('hour')?.trim() || null,
    unlockAll: params.get('unlockAll') === '1',
    resetSave: params.get('resetSave') === '1',
  };
}

/**
 * Formats an unwrapped stage hour as a 24-hour HH:MM time of day.
 * @param {number} hour
 * @returns {string}
 */
export function formatDevHour(hour) {
  const minutes = Math.round(hour * 60);
  const dayMinutes = ((minutes % (CLOCK.hoursPerDay * 60)) + CLOCK.hoursPerDay * 60) % (CLOCK.hoursPerDay * 60);
  const pad = (/** @type {number} */ value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(dayMinutes / 60))}:${pad(dayMinutes % 60)}`;
}

/**
 * Resolves a raw ?hour= value ("H", "H.d" or "H:MM", below 48) against a stage time window.
 * A time of day before 24 maps to the next day when only that fits a window crossing midnight.
 * @param {string} raw
 * @param {TimeWindow} window
 * @returns {{ hour: number | null, warning: string | null }} hour null means the input is ignored.
 */
export function resolveDevHour(raw, { min, max }) {
  /** @type {number | null} */
  let value = null;
  const clock = /^(\d{1,2}):([0-5]\d)$/.exec(raw);
  if (/^\d{1,2}(\.\d+)?$/.test(raw)) value = Number(raw);
  else if (clock) value = Number(clock[1]) + Number(clock[2]) / 60;
  if (value === null || value >= CLOCK.maxHour) {
    return { hour: null, warning: `Ignoring ?hour=${raw}: expected H, H.d or H:MM below ${CLOCK.maxHour}` };
  }
  if (value >= min && value <= max) return { hour: value, warning: null };
  const nextDay = value + CLOCK.hoursPerDay;
  if (value < CLOCK.hoursPerDay && nextDay >= min && nextDay <= max) return { hour: nextDay, warning: null };
  const hour = value < min ? min : max;
  return { hour, warning: `?hour=${raw} is outside ${min}–${max}; using ${formatDevHour(hour)}` };
}
