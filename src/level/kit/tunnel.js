// @ts-check
import { STRUCTURES } from '../../config.js';
import { compileShelter } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Two side walls under a flat roof; the roof footprint is a cutaway cover. */
export const keys = ['w', 'd', 'clearance'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gt: 2 * STRUCTURES.wallThickness });
  check.number('d', { gt: 0 });
  check.number('clearance', { gt: 0 });
}

/** @param {Structure} structure @returns {PieceResult} */
export function compile(structure) {
  return compileShelter(structure);
}
