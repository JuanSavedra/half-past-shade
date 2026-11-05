// @ts-check
/** @import { KitPiece } from '../types.js' */

/**
 * Builds the structure kit from piece modules keyed by path; the type is the file name without .js.
 * @param {Record<string, unknown>} modules Result of import.meta.glob('./kit/*.js', { eager: true }).
 * @returns {Readonly<Record<string, KitPiece>>}
 */
export function buildKit(modules) {
  /** @type {Record<string, KitPiece>} */
  const kit = {};
  for (const [path, module] of Object.entries(modules)) {
    const type = path.replace(/^.*\//, '').replace(/\.js$/, '');
    const piece = /** @type {Partial<KitPiece> | null} */ (module);
    if (
      !piece ||
      !Array.isArray(piece.keys) ||
      !piece.keys.every((key) => typeof key === 'string') ||
      typeof piece.validate !== 'function' ||
      typeof piece.compile !== 'function' ||
      (piece.appearances !== undefined && !Array.isArray(piece.appearances))
    ) {
      throw new Error(`Kit piece "${type}" must export keys, validate and compile`);
    }
    kit[type] = Object.freeze({
      keys: Object.freeze([...piece.keys]),
      validate: piece.validate,
      compile: piece.compile,
      ...(piece.appearances ? { appearances: Object.freeze([...piece.appearances]) } : {}),
    });
  }
  return Object.freeze(kit);
}

/** Every structure type a level may use: one module per type in src/level/kit/. */
export const KIT = buildKit(import.meta.glob('./kit/*.js', { eager: true }));
