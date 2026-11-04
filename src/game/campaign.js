// @ts-check
import meadow from '../../levels/first-shade.json';
import forest from '../../levels/forest-entrance.json';
import courtyard from '../../levels/castle-courtyard.json';
import { createSession, stepSession } from './session.js';

/** @import { CampaignState, CampaignStepResult, SessionInput, World } from '../types.js' */

export const CAMPAIGN_STAGES = [meadow.id, forest.id];
export const LEVELS = { [meadow.id]: meadow, [forest.id]: forest, [courtyard.id]: courtyard };

/**
 * @param {string | null | undefined} requested
 * @returns {string}
 */
export function resolveStageId(requested) {
  return Object.hasOwn(LEVELS, /** @type {PropertyKey} */ (requested))
    ? /** @type {string} */ (requested)
    : CAMPAIGN_STAGES[0];
}

/**
 * @param {string} [search]
 * @returns {string}
 */
export function resolveLaunchStageId(search = '') {
  return resolveStageId(new URLSearchParams(search).get('preview'));
}

/**
 * @param {string} stageId
 * @returns {string[]}
 */
export function getPreviousStageIds(stageId) {
  const index = CAMPAIGN_STAGES.indexOf(stageId);
  return index < 0 ? [] : CAMPAIGN_STAGES.slice(0, index);
}

/**
 * @param {string} stageId
 * @returns {string | null}
 */
export function getNextStageId(stageId) {
  const index = CAMPAIGN_STAGES.indexOf(stageId);
  return index < 0 ? null : (CAMPAIGN_STAGES[index + 1] ?? null);
}

/**
 * @param {string | null | undefined} stageId
 * @param {Record<string, World>} worlds
 * @returns {CampaignState}
 */
export function createCampaign(stageId, worlds) {
  const id = resolveStageId(stageId);
  return { stageId: id, session: createSession(worlds[id]) };
}

/**
 * @param {CampaignState} state
 * @param {SessionInput} input
 * @param {number} deltaSeconds
 * @param {Record<string, World>} worlds
 * @returns {CampaignStepResult}
 */
export function stepCampaign(state, input, deltaSeconds, worlds) {
  const result = stepSession(state.session, input, deltaSeconds, worlds[state.stageId]);
  return { ...result, campaign: { ...state, session: result.session } };
}

/**
 * @param {CampaignState} state
 * @param {Record<string, World>} worlds
 * @returns {CampaignState}
 */
export function advanceCampaign(state, worlds) {
  const next = getNextStageId(state.stageId);
  if (state.session.phase !== 'complete' || !next) return state;
  return createCampaign(next, worlds);
}
