// @ts-check
import { KIT_DEFAULTS } from '../config.js';

/** @import { Cover, Part, PieceResult, Point3 } from '../types.js' */

/** Exact (cos, sin) for 0, 90, 180 and 270 degrees, so right-angle colliders keep exact numbers. */
const QUARTER_TURNS = /** @type {const} */ ([
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]);

/**
 * Normalizes any finite angle into [0, 360) and recognizes right angles within the configured epsilon.
 * @param {number} rotationDegrees
 * @returns {{ degrees: number, quarterTurns: 0 | 1 | 2 | 3 | null }} quarterTurns is null for a non-right angle.
 */
export function normalizeRotation(rotationDegrees) {
  const angle = ((rotationDegrees % 360) + 360) % 360;
  const turns = Math.round(angle / 90);
  if (Math.abs(angle - 90 * turns) <= KIT_DEFAULTS.rotation.rightAngleEpsilonDegrees) {
    const quarterTurns = /** @type {0 | 1 | 2 | 3} */ (turns % 4);
    return { degrees: 90 * quarterTurns, quarterTurns };
  }
  return { degrees: angle, quarterTurns: null };
}

/**
 * True when a rotation keeps footprints axis-aligned (absent or a multiple of 90 degrees).
 * @param {number | undefined} rotationDegrees
 */
export function isRightAngleRotation(rotationDegrees) {
  return rotationDegrees === undefined || normalizeRotation(rotationDegrees).quarterTurns !== null;
}

/**
 * Rotates the built output of one structure around (structure.x, structure.y).
 * Right angles keep exact axis-aligned colliders and covers (w/d swap only for 90 and 270 degrees).
 * Other angles become collisionless scenery: every part gets rotated vertices and a yaw, and
 * colliders and covers are dropped. Returns new arrays and part objects; never mutates the input.
 * @template {PieceResult} T
 * @param {T} built
 * @param {{ x: number, y: number, rotationDegrees?: number }} structure
 * @returns {T}
 */
export function rotateBuiltStructure(built, structure) {
  if (structure.rotationDegrees === undefined) return built;
  const { degrees, quarterTurns } = normalizeRotation(structure.rotationDegrees);
  if (quarterTurns === 0) return built;
  const [cos, sin] =
    quarterTurns === null
      ? [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
      : QUARTER_TURNS[quarterTurns];
  const cx = structure.x;
  const cy = structure.y;
  /** @template {{ x: number, y: number }} P @param {P} point @returns {P} */
  const rotate = (point) => ({
    ...point,
    x: cx + (point.x - cx) * cos - (point.y - cy) * sin,
    y: cy + (point.x - cx) * sin + (point.y - cy) * cos,
  });

  if (quarterTurns !== null) {
    const swap = quarterTurns !== 2;
    /** @template {Part | Cover} R @param {R} item @returns {R} */
    const turn = (item) => {
      const turned = rotate(item);
      if (swap) Object.assign(turned, { w: item.d, d: item.w });
      return turned;
    };
    const copies = new Map(
      built.parts.map((part) => {
        const copy = turn(part);
        if (part.vertices) copy.vertices = part.vertices.map(rotate);
        return [part, copy];
      }),
    );
    return {
      ...built,
      parts: built.parts.map((part) => /** @type {Part} */ (copies.get(part))),
      colliders: built.colliders.map((collider) => copies.get(collider) ?? turn(collider)),
      covers: built.covers.map(turn),
    };
  }

  const yaw = (degrees * Math.PI) / 180;
  const parts = built.parts.map((part) => ({
    ...rotate(part),
    vertices: (part.vertices ?? prismCorners(part)).map(rotate),
    yaw,
    collidable: false,
  }));
  return { ...built, parts, colliders: [], covers: [] };
}

/** @param {Part} part @returns {Point3[]} */
function prismCorners(part) {
  /** @type {Point3[]} */
  const corners = [];
  for (const z of [part.z0, part.z1])
    for (const sideX of [-1, 1])
      for (const sideY of [-1, 1])
        corners.push({ x: part.x + (sideX * part.w) / 2, y: part.y + (sideY * part.d) / 2, z });
  return corners;
}
