// @ts-check
import { KIT } from './kit.js';
import { addPitchedRoofVertices } from './parts.js';
import { rotateBuiltStructure } from './rotation.js';
import { compileTrees, compileRocks, compileBushes } from './natural.js';
import { buildLampPost } from './lamp-post.js';

/** @import { Level, KitPiece, CompiledLevel, Part, Cover, Structure, VoidRect } from '../types.js' */

const DEFAULTED_ARRAYS = /** @type {const} */ ([
  'trees',
  'rocks',
  'bushes',
  'gardens',
  'banners',
  'lanterns',
  'ivy',
  'murals',
  'lamps',
  'mechanisms',
]);

/**
 * Single entry point that turns level data into occluder parts, colliders, cutaway covers and ground voids.
 * Each lamp adds its post (see buildLampPost) after the structures, trees, rocks and bushes.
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
    const compiled = piece.compile(structure);
    // Ridges and appearance edits run before rotation so pitched roofs turn with their structure.
    addPitchedRoofVertices(compiled.parts);
    applyAppearance(structure, compiled.parts);
    const built = rotateBuiltStructure(compiled, structure);
    parts.push(...built.parts);
    colliders.push(...built.colliders);
    covers.push(...built.covers);
    voids.push(...(built.voids ?? []));
  }
  dropRoofedMerlons(parts);
  const out = { parts, colliders };
  compileTrees(source.trees ?? [], out);
  compileRocks(source.rocks ?? [], out);
  compileBushes(source.bushes ?? [], out);
  const lamps = (source.lamps ?? []).map((lamp) => ({ ...lamp }));
  for (const lamp of lamps) {
    const post = buildLampPost(lamp);
    parts.push(...post.parts);
    colliders.push(...post.colliders);
  }
  return {
    parts,
    colliders,
    covers,
    voids,
    bounds: source.bounds,
    level: source,
    mechanisms: [...(source.mechanisms ?? [])],
    lamps,
    ending: source.ending
      ? Object.freeze({
          companion: Object.freeze({ ...source.ending.companion }),
          lapStart: Object.freeze({ ...source.ending.lapStart }),
          lapExit: Object.freeze({ ...source.ending.lapExit }),
        })
      : null,
  };
}

/**
 * A pitched roof rests on the walls under its eaves, so those walls carry no battlements there: every merlon whose
 * footprint overlaps a pitched roof's footprint, and whose base (the wall top) is at or above the roof's base, is
 * removed in place. Merlons never collide, so only occluders change; walls outside every pitched roof, and the parapets
 * around flat vaults and cave roofs, keep their merlons.
 * @param {Part[]} parts
 */
function dropRoofedMerlons(parts) {
  const roofs = parts.filter((part) => part.role === 'roof' && part.vertices);
  if (roofs.length === 0) return;
  const roofed = (/** @type {Part} */ merlon) =>
    roofs.some(
      (roof) =>
        merlon.z0 >= roof.z0 - 1e-9 &&
        Math.abs(merlon.x - roof.x) < (merlon.w + roof.w) / 2 &&
        Math.abs(merlon.y - roof.y) < (merlon.d + roof.d) / 2,
    );
  const kept = parts.filter((part) => part.role !== 'merlon' || part.appearance !== 'masonry' || !roofed(part));
  parts.splice(0, parts.length, ...kept);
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
