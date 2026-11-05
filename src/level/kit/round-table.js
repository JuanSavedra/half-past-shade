// @ts-check
import { compileTable, TABLE_TOP_THICKNESS } from './table.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Round table with two chairs; the tabletop collides even though it floats. */
export const keys = ['radius', 'h'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('radius', { gt: 0 });
  check.number('h', { gt: TABLE_TOP_THICKNESS });
}

/** @param {Structure} structure @returns {PieceResult} */
export function compile(structure) {
  return compileTable(structure);
}
