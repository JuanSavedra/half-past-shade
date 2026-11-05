// @ts-check
import { PLAYER } from '../config.js';

/** @import { LevelExit, Point2 } from '../types.js' */

/**
 * @param {Point2} player
 * @param {LevelExit} [exit]
 * @returns {boolean}
 */
export function hasReachedExit(player, exit) {
  if (!exit) return false;
  if (exit.kind === 'flag') {
    return Math.hypot(player.x - exit.x, player.y - exit.y) <= PLAYER.radius + exit.radius;
  }
  return Math.abs(player.x - exit.x) <= exit.w / 2 && Math.abs(player.y - exit.y) <= exit.d / 2;
}
