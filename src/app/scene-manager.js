// @ts-check
import { createWorld } from '../level/world.js';

/** @import { CompiledLevel, Level, LevelIssue, LevelRegistry, World } from '../types.js' */

/**
 * @typedef {object} LevelView Presentation of one loaded stage (src/world/scene-builder.js).
 * @property {() => void} dispose
 * @typedef {{ levelId: string, inCampaign: boolean, level: Level, compiled: CompiledLevel, world: World, history: World[] }} StageData
 *   history: worlds of the earlier campaign stages, in campaign order (empty for the first stage and extras).
 * @typedef {StageData & { view: any }} LoadedStage
 * @typedef {object} SceneManagerDeps
 * @property {Pick<LevelRegistry, 'has' | 'getLevel' | 'getEntry'>} registry
 * @property {(levelId: string) => string[]} previousStageIds Earlier campaign ids in order; [] outside the campaign.
 * @property {(level: Level) => { ok: boolean, errors: LevelIssue[] }} validateLevel
 * @property {(level: Level) => CompiledLevel} compileLevel
 * @property {(stage: StageData) => LevelView} buildView
 * @property {(stage: LoadedStage) => void} [onLoaded]
 * @property {(stage: LoadedStage) => void} [onUnloaded]
 */

export class LevelLoadError extends Error {
  /**
   * @param {string} levelId
   * @param {'unknown-level' | 'invalid-level'} reason
   * @param {LevelIssue[]} details
   */
  constructor(levelId, reason, details) {
    super(`Level "${levelId}" could not be loaded: ${reason}`);
    this.name = 'LevelLoadError';
    this.levelId = levelId;
    this.reason = reason;
    this.details = details;
  }
}

/**
 * Owns the loaded stage and its view. Every validation and compilation happens before the current
 * stage is touched, so a failed load keeps it; only a failing buildView leaves no current stage.
 * @param {SceneManagerDeps} deps
 */
export function createSceneManager(deps) {
  const { registry, previousStageIds, validateLevel, compileLevel, buildView, onLoaded, onUnloaded } = deps;
  /** @type {LoadedStage | null} */
  let current = null;

  /** @param {string} id */
  function prepare(id) {
    if (!registry.has(id)) throw new LevelLoadError(id, 'unknown-level', []);
    const level = registry.getLevel(id);
    const { ok, errors } = validateLevel(level);
    if (!ok) throw new LevelLoadError(id, 'invalid-level', errors);
    const compiled = compileLevel(level);
    return { level, compiled, world: createWorld(level, compiled) };
  }

  function unload() {
    if (!current) return;
    const stage = current;
    current = null;
    stage.view.dispose();
    onUnloaded?.(stage);
  }

  return {
    /**
     * Loads (or rebuilds) a stage by id.
     * @param {string} levelId
     * @returns {LoadedStage}
     * @throws {LevelLoadError} for unknown or invalid levels, keeping the current stage.
     */
    load(levelId) {
      const { level, compiled, world } = prepare(levelId);
      const history = previousStageIds(levelId).map((id) => prepare(id).world);
      const inCampaign = registry.getEntry(levelId)?.inCampaign ?? false;
      unload();
      /** @type {StageData} */
      const stage = { levelId, inCampaign, level, compiled, world, history };
      const view = buildView(stage);
      current = { ...stage, view };
      onLoaded?.(current);
      return current;
    },
    /**
     * Disposes the current view and builds a new one from the same level, compiled, world, and history objects,
     * without validating or compiling again (after a lost graphics context). The session is not touched.
     * @returns {LoadedStage} The same current object with a new view.
     * @throws {Error} when no stage is loaded; a failing buildView leaves no current stage and rethrows.
     */
    rebuildView() {
      if (!current) throw new Error('No stage loaded');
      const stage = current;
      stage.view.dispose();
      const { levelId, inCampaign, level, compiled, world, history } = stage;
      try {
        stage.view = buildView({ levelId, inCampaign, level, compiled, world, history });
      } catch (error) {
        current = null;
        throw error;
      }
      return stage;
    },
    unload,
    get current() {
      return current;
    },
  };
}
