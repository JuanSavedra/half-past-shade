import { COPY } from './copy.js';

/**
 * Reads a stage's HUD text from its stage file (COPY.stages[stageId]). Never throws: a stage without copy gets its
 * id as the name and empty lines, which the stage copy test rules out for every registered stage.
 * @param {string} stageId
 * @param {typeof COPY} [copy]
 * @returns {{ name: string, chapter: string, area: string, reset: string, canvas: string, hints: readonly string[] }}
 */
export function resolveStageCopy(stageId, copy = COPY) {
  const stage = copy.stages[stageId];
  return {
    name: stage?.name ?? stageId,
    chapter: stage?.chapter ?? '',
    area: stage?.area ?? '',
    reset: stage?.reset ?? '',
    canvas: stage?.canvas ?? '',
    hints: stage?.hints ?? [],
  };
}
