// @ts-check
import { createSession, stepSession } from './session.js';

/** @import { CampaignState, CampaignStepResult, SessionInput, World } from '../types.js' */

// Order functions take the available campaign order (levelRegistry.order in the game) as a parameter.

/**
 * @param {readonly string[]} order
 * @param {string} id
 * @returns {number} Index in order, or -1.
 */
export function indexOfStage(order, id) {
  return order.indexOf(id);
}

/**
 * @param {readonly string[]} order
 * @param {string} id
 * @returns {boolean}
 */
export function isCampaignStage(order, id) {
  return order.includes(id);
}

/**
 * @param {readonly string[]} order
 * @returns {string | null}
 */
export function firstStageId(order) {
  return order[0] ?? null;
}

/**
 * @param {readonly string[]} order
 * @param {string} id
 * @returns {string | null} Null when id is last or outside the campaign.
 */
export function nextStageId(order, id) {
  const index = order.indexOf(id);
  return index < 0 ? null : (order[index + 1] ?? null);
}

/**
 * @param {readonly string[]} order
 * @param {string} id
 * @returns {string | null} Null when id is first or outside the campaign.
 */
export function previousStageId(order, id) {
  const index = order.indexOf(id);
  return index > 0 ? order[index - 1] : null;
}

/**
 * @param {readonly string[]} order
 * @param {string} id
 * @returns {string[]} Earlier stages, oldest first; empty when id is first or outside the campaign.
 */
export function previousStageIds(order, id) {
  const index = order.indexOf(id);
  return index < 0 ? [] : order.slice(0, index);
}

/**
 * @param {string} stageId
 * @param {Record<string, World>} worlds
 * @returns {CampaignState}
 */
export function createCampaign(stageId, worlds) {
  if (!Object.hasOwn(worlds, stageId)) throw new Error(`Unknown stage: ${stageId}`);
  return { stageId, session: createSession(worlds[stageId]) };
}

/**
 * @param {CampaignState} state
 * @param {SessionInput} input
 * @param {number} deltaSeconds
 * @param {Record<string, World>} worlds
 * @returns {CampaignStepResult}
 */
export function stepCampaign(state, input, deltaSeconds, worlds) {
  const { session, events } = stepSession(state.session, input, deltaSeconds, worlds[state.stageId]);
  return { campaign: { ...state, session }, events };
}

/**
 * Returns state unchanged unless its session is complete and the order has a next stage.
 * @param {CampaignState} state
 * @param {Record<string, World>} worlds
 * @param {readonly string[]} order
 * @returns {CampaignState}
 */
export function advanceCampaign(state, worlds, order) {
  const next = nextStageId(order, state.stageId);
  if (state.session.phase !== 'complete' || !next) return state;
  return createCampaign(next, worlds);
}
