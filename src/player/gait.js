// @ts-check
import { PLAYER, VIEW } from '../config.js';

/** Shared distance-driven walk phase for the creature pose and footstep feedback.
 * @param {number} distance
 */
export function walkPhase(distance) {
  return (distance / PLAYER.speed) * VIEW.walkFrequency;
}
