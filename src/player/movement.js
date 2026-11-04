// @ts-check
import { PLAYER, WORLD } from '../config.js';
import { moveCircle } from './collision.js';

/** @import { Bounds, MovementInput, PlayerState, Point2, Rect } from '../types.js' */

/**
 * @param {Point2} [start]
 * @returns {PlayerState}
 */
export function createPlayer(start = PLAYER.start) {
  return {
    x: start.x,
    y: start.y,
    heading: PLAYER.initialHeading,
    distance: 0,
    moving: false,
    timeMode: false,
  };
}

/**
 * @param {Set<string>} keys
 * @param {number} [cameraYaw]
 * @returns {MovementInput}
 */
export function readMovement(keys, cameraYaw = 0) {
  const horizontal =
    Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const vertical = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));

  return {
    x: horizontal * Math.cos(cameraYaw) + vertical * Math.sin(cameraYaw),
    y: vertical * Math.cos(cameraYaw) - horizontal * Math.sin(cameraYaw),
    timeMode: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

/**
 * @param {PlayerState} state
 * @param {MovementInput} input
 * @param {number} deltaSeconds
 * @param {Rect[]} [colliders]
 * @param {Bounds} [bounds]
 * @returns {PlayerState}
 */
export function stepPlayer(
  state,
  input,
  deltaSeconds,
  colliders = [],
  bounds = {
    minX: -WORLD.size / 2,
    maxX: WORLD.size / 2,
    minY: -WORLD.size / 2,
    maxY: WORLD.size / 2,
  },
) {
  const next = { ...state, moving: false, timeMode: input.timeMode };
  const magnitude = Math.hypot(input.x, input.y);
  if (input.timeMode || magnitude === 0 || deltaSeconds <= 0) return next;

  const step = PLAYER.speed * deltaSeconds;
  /** @type {(value: number, min: number, max: number) => number} */
  const clamp = (value, min, max) => Math.max(min + PLAYER.radius, Math.min(max - PLAYER.radius, value));
  const target = {
    x: clamp(state.x + (input.x / magnitude) * step, bounds.minX, bounds.maxX),
    y: clamp(state.y + (input.y / magnitude) * step, bounds.minY, bounds.maxY),
  };
  const position = moveCircle(state, { x: target.x - state.x, y: target.y - state.y }, colliders, PLAYER.radius);
  next.x = position.x;
  next.y = position.y;
  const distance = Math.hypot(next.x - state.x, next.y - state.y);
  next.moving = distance > 0;
  next.distance += distance;
  if (next.moving) next.heading = Math.atan2(input.x, input.y);
  return next;
}
