// @ts-check
import { LAMP } from '../config.js';

/** @import { Lamp, Part } from '../types.js' */

/** Role of a lamp's post part. */
export const LAMP_POST_ROLE = 'lamp-post';

/**
 * A lamp's post: a square prism LAMP.postWidth wide from the ground to the lamp height, centered under the light.
 * It collides and occludes the sun, the moon, and other lamps. Its structureId is the lamp id, which no other level
 * item shares, so the light field excludes exactly this part from its own lamp's shadows. The lamp head is cosmetic.
 * Lives outside src/level/kit/ because posts come from lamps[], not structures[].
 * @param {Lamp} lamp
 * @returns {{ parts: Part[], colliders: Part[] }}
 */
export function buildLampPost(lamp) {
  /** @type {Part} */
  const post = {
    structureId: lamp.id,
    role: LAMP_POST_ROLE,
    x: lamp.x,
    y: lamp.y,
    w: LAMP.postWidth,
    d: LAMP.postWidth,
    z0: 0,
    z1: lamp.h,
    appearance: LAMP_POST_ROLE,
  };
  return { parts: [post], colliders: [post] };
}
