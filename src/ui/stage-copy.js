import { COPY } from './copy.js';

/**
 * Merges the default HUD copy with a stage's copy. Never throws.
 * Per-stage fields come from COPY.stages[stageId] over the legacy COPY.scenes[stageId] override (whose
 * `subtitle` stands for `name`) while stages still have entries there; missing fields use the HUD defaults.
 * @param {string} stageId
 * @param {typeof COPY} [copy]
 * @returns {{ name: string, chapter: string, area: string, reset: string, canvas: string, hints: readonly string[] }}
 */
export function resolveStageCopy(stageId, copy = COPY) {
  const legacy = copy.scenes?.[stageId] ?? {};
  const stage = { ...legacy, ...copy.stages[stageId] };
  return {
    name: stage.name ?? legacy.subtitle ?? copy.subtitle,
    chapter: stage.chapter ?? copy.chapter,
    area: stage.area ?? copy.area,
    reset: stage.reset ?? copy.reset,
    canvas: stage.canvas ?? copy.canvas,
    hints: stage.hints ?? [],
  };
}
