// @ts-check
import { CASTLE } from '../config.js';
import { buildStructures } from './structures.js';

/** @import { Part, Cover, PieceResult, Point3, Structure } from '../types.js' */

/**
 * Collects the parts, colliders and covers of one structure.
 * A part is a collider when extras.collidable is true or, if unset, when it touches the ground (z0 === 0);
 * the collider is the same object as the part, so later transforms move both.
 * @param {{ id: string }} structure
 */
export function createPartSink(structure) {
  /** @type {Part[]} */
  const parts = [];
  /** @type {Part[]} */
  const colliders = [];
  /** @type {Cover[]} */
  const covers = [];
  return {
    /**
     * @param {string} role
     * @param {number} x @param {number} y @param {number} w @param {number} d
     * @param {number} z0 @param {number} z1
     * @param {Partial<Part>} [extras]
     * @returns {Part}
     */
    add(role, x, y, w, d, z0, z1, extras = {}) {
      /** @type {Part} */
      const part = { structureId: structure.id, role, x, y, w, d, z0, z1, ...extras };
      parts.push(part);
      if (extras.collidable ?? z0 === 0) colliders.push(part);
      return part;
    },
    /** @param {number} x @param {number} y @param {number} w @param {number} d */
    cover(x, y, w, d) {
      covers.push({ structureId: structure.id, x, y, w, d });
    },
    /** @returns {PieceResult} */
    result() {
      return { parts, colliders, covers };
    },
  };
}

/**
 * @param {number} x @param {number} y @param {number} radius @param {number} height
 * @param {number} [count]
 * @returns {Point3[]}
 */
export function ringPoints(x, y, radius, height, count = 12) {
  return Array.from({ length: count }, (_, index) => ({
    x: x + Math.cos((index / count) * Math.PI * 2) * radius,
    y: y + Math.sin((index / count) * Math.PI * 2) * radius,
    z: height,
  }));
}

/**
 * Gives every part with role 'roof' pitched vertices: the eight box corners plus a ridge at
 * z1 + CASTLE.roofPitch along x. Any new piece that uses the 'roof' role gets this ridge.
 * @param {Part[]} parts
 */
export function addPitchedRoofVertices(parts) {
  for (const part of parts) {
    if (part.role !== 'roof') continue;
    part.vertices = [];
    for (const height of [part.z0, part.z1])
      for (const sideX of [-1, 1])
        for (const sideY of [-1, 1]) {
          part.vertices.push({ x: part.x + (sideX * part.w) / 2, y: part.y + (sideY * part.d) / 2, z: height });
        }
    for (const side of [-1, 1])
      part.vertices.push({ x: part.x + (side * part.w) / 2, y: part.y, z: part.z1 + CASTLE.roofPitch });
  }
}

/**
 * Compiles a tunnel or canopy through the shared prism builder, tagging roofs and masonry for the castle kit.
 * @param {Structure} structure
 * @returns {PieceResult}
 */
export function compileShelter(structure) {
  const built = buildStructures([structure]);
  const parts = built.parts.map((part) => ({ ...part, appearance: part.role === 'roof' ? 'roof' : 'masonry' }));
  return { parts, colliders: parts.filter((part) => part.z0 === 0), covers: built.covers };
}

/**
 * True when a centered rectangle and the bounds share positive area.
 * @param {{ x: number, y: number, w: number, d: number }} rect
 * @param {import('../types.js').Bounds} bounds
 */
export function rectOverlapsBounds(rect, bounds) {
  return (
    Math.min(rect.x + rect.w / 2, bounds.maxX) > Math.max(rect.x - rect.w / 2, bounds.minX) &&
    Math.min(rect.y + rect.d / 2, bounds.maxY) > Math.max(rect.y - rect.d / 2, bounds.minY)
  );
}

/**
 * True when the bounds are four finite numbers, so geometric piece checks can use them.
 * @param {unknown} bounds
 * @returns {bounds is import('../types.js').Bounds}
 */
export function hasFiniteBounds(bounds) {
  const value = /** @type {Record<string, unknown> | null | undefined} */ (bounds);
  return ['minX', 'maxX', 'minY', 'maxY'].every((axis) => Number.isFinite(value?.[axis]));
}
