// @ts-check
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult } from '../../types.js' */

export const TABLE_TOP_THICKNESS = 0.18;

/** Rectangular table with benches; the tabletop collides even though it floats. */
export const keys = ['w', 'd', 'h'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
  check.number('h', { gt: TABLE_TOP_THICKNESS });
}

/**
 * Shared by table and round-table: a round table has radius instead of w/d and chairs instead of benches.
 * @param {Structure} s
 * @returns {PieceResult}
 */
export function compileTable(s) {
  const sink = createPartSink(s);
  const w = s.w ?? s.radius * 2;
  const d = s.d ?? s.radius * 2;
  sink.add('table', s.x, s.y, w, d, s.h - 0.18, s.h, { appearance: 'table', collidable: true });
  for (const dx of [-w * 0.34, w * 0.34])
    for (const dy of [-d * 0.3, d * 0.3]) {
      sink.add('table-leg', s.x + dx, s.y + dy, 0.18, 0.18, 0, s.h - 0.18, { appearance: 'detail' });
    }
  if (s.type === 'round-table') {
    for (const sign of [-1, 1]) sink.add('chair', s.x + sign * 2.2, s.y, 0.9, 0.95, 0, 1.9, { appearance: 'detail' });
  } else {
    for (const sign of [-1, 1])
      sink.add('bench', s.x, s.y + sign * 1.65, w + 0.2, 0.65, 0, 0.84, { appearance: 'detail' });
  }
  return sink.result();
}

/** @param {Structure} structure @returns {PieceResult} */
export function compile(structure) {
  return compileTable(structure);
}
