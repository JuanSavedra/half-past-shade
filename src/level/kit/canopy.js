// @ts-check
import { STRUCTURES } from '../../config.js';
import { compileShelter } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Four corner columns under a flat roof; the roof footprint is a cutaway cover. */
export const keys = ['w', 'd', 'clearance'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gte: 2 * STRUCTURES.postWidth });
  check.number('d', { gte: 2 * STRUCTURES.postWidth });
  check.number('clearance', { gt: 0 });
}

/** @param {Structure} structure @returns {PieceResult} */
export function compile(structure) {
  return compileShelter(structure);
}
