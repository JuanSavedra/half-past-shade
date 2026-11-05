// @ts-check
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

/** Floating pitched roof between z0 and z1; its footprint is a cutaway cover. */
export const keys = ['w', 'd', 'z0', 'z1'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('z0', { gte: 0 });
  check.number('z1', { gt: 0 });
  if (Number.isFinite(structure.z0) && Number.isFinite(structure.z1) && structure.z0 >= structure.z1) {
    check.fail('z1', `z1 must be greater than z0 (got ${structure.z1})`);
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  sink.add('roof', s.x, s.y, s.w, s.d, s.z0, s.z1, { appearance: 'roof' });
  sink.cover(s.x, s.y, s.w, s.d);
  return sink.result();
}
