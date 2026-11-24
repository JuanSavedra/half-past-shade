// @ts-check
/** @import { LevelRegistry } from '../types.js' */

/**
 * @typedef {{ code: 'unknown-level' | 'pending-level', requested: string, param: 'preview' }} LevelSelectWarning
 * @typedef {{ levelId: string, source: 'preview' | 'default', warning: LevelSelectWarning | null }} LevelSelection
 */

/**
 * Resolves the level to start from a query string. Only ?preview=<id> selects a level, and only when
 * allowPreview is true (development builds); legacy scene/level and any other parameters are ignored.
 * @param {string} search Query string such as "?preview=leaving-the-cave" or "".
 * @param {Pick<LevelRegistry, 'has' | 'isPending' | 'defaultLevelId'>} registry
 * @param {{ allowPreview?: boolean }} [options]
 * @returns {LevelSelection}
 */
export function selectLevelId(search, registry, { allowPreview = false } = {}) {
  /** @type {LevelSelection} */
  const fallback = { levelId: registry.defaultLevelId, source: 'default', warning: null };
  if (!allowPreview) return fallback;
  const requested = (new URLSearchParams(search).get('preview') ?? '').trim();
  if (!requested) return fallback;
  if (registry.has(requested)) return { levelId: requested, source: 'preview', warning: null };
  const code = registry.isPending(requested) ? 'pending-level' : 'unknown-level';
  return { ...fallback, warning: { code, requested, param: 'preview' } };
}
