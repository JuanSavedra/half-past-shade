// @ts-check
import { KIT } from './kit.js';
import { addPitchedRoofVertices } from './parts.js';
import { compileTrees, compileRocks } from './natural.js';

/** @import { Level, KitPiece, CompiledLevel, Part, Cover, Structure, VoidRect } from '../types.js' */

const DEFAULTED_ARRAYS = /** @type {const} */ ([
  'trees',
  'rocks',
  'gardens',
  'banners',
  'lanterns',
  'ivy',
  'lamps',
  'mechanisms',
]);

/**
 * Single entry point that turns level data into occluder parts, colliders, cutaway covers and ground voids.
 * Does not validate (mechanic tests pass partial levels), but throws for unknown structure types.
 * @param {Level} level A level that passed validateLevel, or a partial test level ({ bounds, structures }).
 * @param {{ kit?: Readonly<Record<string, KitPiece>> }} [options]
 * @returns {CompiledLevel}
 */
export function compileLevel(level, { kit = KIT } = {}) {
  const source = /** @type {Level} */ ({ ...level });
  for (const key of DEFAULTED_ARRAYS) source[key] ??= [];
  /** @type {Part[]} */
  const parts = [];
  /** @type {Part[]} */
  const colliders = [];
  /** @type {Cover[]} */
  const covers = [];
  /** @type {VoidRect[]} Presentation only: never read by the simulation, shadows or level tests. */
  const voids = [];

  for (const structure of source.structures ?? []) {
    const piece = kit[structure.type];
    if (!piece) throw new Error(`Unknown structure type: ${structure.type}`);
    const built = piece.compile(structure);
    addPitchedRoofVertices(built.parts);
    rotateStructure(structure, built.parts, built.covers);
    applyAppearance(structure, built.parts);
    parts.push(...built.parts);
    colliders.push(...built.colliders);
    covers.push(...built.covers);
    voids.push(...(built.voids ?? []));
  }
  const out = { parts, colliders };
  compileTrees(source.trees ?? [], out);
  compileRocks(source.rocks ?? [], out);
  return {
    parts,
    colliders,
    covers,
    voids,
    bounds: source.bounds,
    level: source,
    mechanisms: [...(source.mechanisms ?? [])],
  };
}

/**
 * Rotates parts (and therefore their colliders, which are the same objects) and covers about (x, y).
 * Only quarter turns are supported, so footprints stay axis-aligned.
 * @param {Structure} structure @param {Part[]} parts @param {Cover[]} covers
 */
function rotateStructure(structure, parts, covers) {
  const degrees = structure.rotationDegrees;
  if (!degrees) return;
  const angle = (degrees * Math.PI) / 180;
  const swap = degrees === 90 || degrees === 270;
  /** @template {{ x: number, y: number }} T @param {T} point @returns {T} */
  const rotate = (point) => ({
    ...point,
    x: structure.x + (point.x - structure.x) * Math.cos(angle) - (point.y - structure.y) * Math.sin(angle),
    y: structure.y + (point.x - structure.x) * Math.sin(angle) + (point.y - structure.y) * Math.cos(angle),
  });
  for (const item of /** @type {(Part | Cover)[]} */ ([...parts, ...covers])) {
    const { x, y } = rotate(item);
    Object.assign(item, { x, y }, swap ? { w: item.d, d: item.w } : {});
  }
  for (const part of parts) if (part.vertices) part.vertices = part.vertices.map(rotate);
}

/**
 * Cave roofs and vaults drop their pitched vertices so they cast prism shadows.
 * @param {Structure} structure @param {Part[]} parts
 */
function applyAppearance(structure, parts) {
  if (structure.appearance === 'cave') {
    for (const part of parts) {
      if (part.role === 'wall' || part.role === 'merlon') part.appearance = 'cave-wall';
      else if (part.role === 'roof') {
        part.appearance = 'cave-roof';
        delete part.vertices;
      }
    }
  } else if (structure.appearance === 'vault') {
    for (const part of parts) {
      part.appearance = 'forest-vault';
      delete part.vertices;
    }
  }
}
