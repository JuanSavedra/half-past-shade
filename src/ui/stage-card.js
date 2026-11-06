import { COPY } from './copy.js';
import { resolveStageCopy } from './stage-copy.js';

/**
 * The single player-facing stage name lookup (curtain card, victory card, F1 buttons).
 * @param {string} stageId
 * @returns {string} The stage copy name, or the id when the stage has no copy.
 */
export function stageName(stageId) {
  return COPY.stages[stageId] ? resolveStageCopy(stageId).name : stageId;
}

/**
 * @typedef {{ label: string | null, name: string, chapter: string | null }} StageCard
 */

/**
 * @param {string} stageId
 * @param {number | null | undefined} number Campaign number from the level registry; null for extras.
 * @returns {StageCard} label: 'Prologue' for stage 0, 'Stage N' for later campaign stages, null for extras.
 */
export function stageCard(stageId, number) {
  let label = null;
  if (number === 0) label = COPY.transition.prologue;
  else if (typeof number === 'number') label = COPY.transition.stageNumber.replace('{n}', String(number));
  return { label, name: stageName(stageId), chapter: COPY.stages[stageId]?.chapter ?? null };
}

/**
 * @param {StageCard} card
 * @returns {string} Screen-reader text: "label · name", or the name alone.
 */
export function stageCardText(card) {
  return card.label ? `${card.label} · ${card.name}` : card.name;
}
