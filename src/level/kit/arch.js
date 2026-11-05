// @ts-check
import { CASTLE } from '../../config.js';
import { createPartSink } from '../parts.js';

/** @import { Structure, PieceCheck, PieceResult, Point3 } from '../../types.js' */

/** Open arch along x: two solid piers and passable convex wedge stones above the opening. */
export const keys = ['w', 'd', 'spring', 'radius', 'ring'];

/** @param {Structure} structure @param {PieceCheck} check */
export function validate(structure, check) {
  for (const key of keys) check.number(key, { gt: 0 });
  if (Number.isFinite(structure.w) && Number.isFinite(structure.radius) && structure.w <= 2 * structure.radius) {
    check.fail('w', `w must be greater than 2 * radius so both piers have width (got ${structure.w})`);
  }
}

/** @param {Structure} s @returns {PieceResult} */
export function compile(s) {
  const sink = createPartSink(s);
  const pier = (s.w - s.radius * 2) / 2;
  for (const sign of [-1, 1]) {
    const x = s.x + sign * (s.radius + pier / 2);
    sink.add('pier', x, s.y, pier, s.d, 0, s.spring, { appearance: 'masonry' });
    sink.add('base', x, s.y, pier + 0.34, s.d + 0.34, 0, 0.38, { appearance: 'trim' });
    sink.add('capital', x, s.y, pier + 0.3, s.d + 0.25, s.spring - 0.3, s.spring, {
      appearance: 'trim',
      collidable: false,
    });
  }
  for (let step = 0; step < CASTLE.archSegments; step++) {
    const a = (step / CASTLE.archSegments) * Math.PI + 0.008;
    const b = ((step + 1) / CASTLE.archSegments) * Math.PI - 0.008;
    /** @type {Point3[]} */
    const vertices = [];
    for (const y of [s.y - s.d / 2, s.y + s.d / 2]) {
      for (const [angle, radius] of [
        [a, s.radius],
        [b, s.radius],
        [b, s.radius + s.ring],
        [a, s.radius + s.ring],
      ]) {
        vertices.push({ x: s.x + Math.cos(angle) * radius, y, z: s.spring + Math.sin(angle) * radius });
      }
    }
    sink.add('arch', s.x, s.y, s.w, s.d, s.spring, s.spring + s.radius + s.ring, {
      vertices,
      appearance: 'arch',
      collidable: false,
    });
  }
  return sink.result();
}
