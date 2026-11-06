// @ts-check
import { LAMP } from '../config.js';

/** @import { Lamp, LampLogEntry, LampState, Point2 } from '../types.js' */

/** Shared empty log; sessions start with it and keep it while nothing is toggled. */
export const EMPTY_LAMP_LOG = Object.freeze(/** @type {LampLogEntry[]} */ ([]));

/**
 * State of every lamp at a clock step: initiallyOn flipped once per log entry of that lamp with entry.step <= step.
 * Pure and independent of log order; entries for unknown lamp ids are ignored.
 * @param {readonly Lamp[]} lamps
 * @param {readonly LampLogEntry[]} log
 * @param {number} step Whole clock step.
 * @returns {LampState[]} In lamp order.
 */
export function getLampStates(lamps, log, step) {
  return lamps.map((lamp) => {
    let flips = 0;
    for (const entry of log) if (entry.lampId === lamp.id && entry.step <= step) flips += 1;
    return {
      id: lamp.id,
      x: lamp.x,
      y: lamp.y,
      h: lamp.h,
      radius: lamp.radius,
      active: lamp.initiallyOn !== (flips % 2 === 1),
    };
  });
}

/**
 * Drops the entries after the current clock step (rewinding before a toggle discards it, so advancing again never
 * replays it). Returns the same array when nothing is dropped.
 * @param {readonly LampLogEntry[]} log
 * @param {number} currentStep
 * @returns {readonly LampLogEntry[]}
 */
export function pruneLampLog(log, currentStep) {
  return log.some((entry) => entry.step > currentStep) ? log.filter((entry) => entry.step <= currentStep) : log;
}

/**
 * Nearest lamp whose post center lies within range of the point (edge inclusive); exact ties go to the first lamp.
 * Ignores walls, line of sight, and whether the lamp is lit.
 * @param {readonly Lamp[]} lamps
 * @param {Point2} point Creature center.
 * @param {number} [range]
 * @returns {Lamp | null}
 */
export function findInteractableLamp(lamps, point, range = LAMP.interactRadius) {
  /** @type {Lamp | null} */
  let nearest = null;
  let nearestDistance = Infinity;
  for (const lamp of lamps) {
    const distance = Math.hypot(point.x - lamp.x, point.y - lamp.y);
    if (distance <= range && distance < nearestDistance) {
      nearest = lamp;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/**
 * Records a toggle of lampId at a clock step without mutating the log. A second toggle of the same lamp at the
 * same step removes the first one instead (two flips cancel), so repeated presses never grow the log.
 * @param {readonly LampLogEntry[]} log
 * @param {string} lampId
 * @param {number} step
 * @returns {readonly LampLogEntry[]}
 */
export function toggleLampInLog(log, lampId, step) {
  for (let index = log.length - 1; index >= 0; index--) {
    if (log[index].lampId !== lampId) continue;
    if (log[index].step === step) return [...log.slice(0, index), ...log.slice(index + 1)];
    break;
  }
  return [...log, { lampId, step }];
}

/**
 * @param {readonly LampState[]} a @param {readonly LampState[]} b
 * @returns {boolean} True when both lists have the same lamps with the same active flags.
 */
export function sameLampStates(a, b) {
  return (
    a === b ||
    (a.length === b.length && a.every((state, index) => state.id === b[index].id && state.active === b[index].active))
  );
}
