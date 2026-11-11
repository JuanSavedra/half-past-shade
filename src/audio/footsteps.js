// @ts-check
import { walkPhase } from '../player/gait.js';
/** @import {AudioCommand, PlayerState} from '../types.js' */

/** A landing occurs every half-stride, when the animated raised foot reaches the floor.
 * Read actual traveled distance, never held movement keys or clock direction. Emit at most
 * one current landing per rendered frame; resets and suspended frames never catch up later.
 * @param {number} previousDistance
 * @param {PlayerState} player
 * @param {boolean} active False during death, completion, reset, pause, or loading.
 * @returns {AudioCommand[]}
 */
export function mapFootsteps(previousDistance, player, active) {
  if (!active || !player.moving || player.distance <= previousDistance) return [];
  const before = Math.floor(walkPhase(previousDistance) / Math.PI);
  const after = Math.floor(walkPhase(player.distance) / Math.PI);
  return after > before ? [{ type: 'play', cue: 'footstep' }] : [];
}
