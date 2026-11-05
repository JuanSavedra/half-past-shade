// @ts-check
// Development-only helpers that carry the clock and creature across a live level reload.
import { CLOCK, PLAYER, SIM } from '../config.js';
import { stepSession } from '../game/session.js';
import { hasReachedExit } from '../game/objectives.js';
import { hourToClockStep } from '../time/clock.js';

/** @import { Point2, Session, SessionInput, World } from '../types.js' */

/**
 * @typedef {object} CarryOver
 * @property {number} hour Unwrapped stage hour before the reload, so it survives a window edit.
 * @property {Point2} position Creature position before the reload.
 */

/**
 * True when a creature centered at `point` stays inside the bounds, overlaps no collider solid at
 * `hour` (static or mechanism), and has not already reached the exit.
 * @param {Point2} point
 * @param {World} world
 * @param {number} hour
 * @returns {boolean}
 */
export function isPositionClear(point, world, hour) {
  const r = PLAYER.radius;
  const { bounds } = world;
  if (point.x < bounds.minX + r || point.x > bounds.maxX - r) return false;
  if (point.y < bounds.minY + r || point.y > bounds.maxY - r) return false;
  const colliders = world.mechanisms ? world.mechanisms.frameAt(hour).solidColliders : world.colliders;
  for (const c of colliders) {
    const dx = Math.max(Math.abs(point.x - c.x) - c.w / 2, 0);
    const dy = Math.max(Math.abs(point.y - c.y) - c.d / 2, 0);
    if (dx * dx + dy * dy < r * r) return false;
  }
  return !hasReachedExit(point, world.exit);
}

/**
 * Advances a fresh session with the real stepSession, standing still and turning time forward in
 * whole simulation steps, until the clock reaches the step nearest `targetHour`.
 * @param {Session} session A fresh createSession(world) result.
 * @param {World} world
 * @param {number} targetHour Already clamped to the stage window.
 * @returns {{ session: Session, ok: boolean }} ok is false when the creature did not stay alive.
 */
export function fastForwardSession(session, world, targetHour) {
  /** @type {SessionInput} */
  const input = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
  const maxSteps = Math.ceil(CLOCK.maxHour / CLOCK.hoursPerSecond / SIM.stepSeconds) + 1;
  const targetStep = hourToClockStep(targetHour, world.time);
  let current = session;
  for (let i = 0; current.clock.step < targetStep && i < maxSteps; i += 1) {
    current = stepSession(current, input, SIM.stepSeconds, world).session;
    if (current.phase !== 'alive') return { session: current, ok: false };
    if (current.clock.limit === 'max') break;
  }
  return { session: current, ok: true };
}
