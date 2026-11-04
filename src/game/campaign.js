import meadow from '../../levels/first-shade.json';
import forest from '../../levels/forest-entrance.json';
import courtyard from '../../levels/castle-courtyard.json';
import { createSession, stepSession } from './session.js';

export const CAMPAIGN_STAGES = [meadow.id, forest.id];
export const LEVELS = { [meadow.id]: meadow, [forest.id]: forest, [courtyard.id]: courtyard };

export function resolveStageId(requested) {
  return Object.hasOwn(LEVELS, requested) ? requested : CAMPAIGN_STAGES[0];
}

export function resolveLaunchStageId(search = '') {
  return resolveStageId(new URLSearchParams(search).get('preview'));
}

export function getPreviousStageIds(stageId) {
  const index = CAMPAIGN_STAGES.indexOf(stageId);
  return index < 0 ? [] : CAMPAIGN_STAGES.slice(0, index);
}

export function getNextStageId(stageId) {
  const index = CAMPAIGN_STAGES.indexOf(stageId);
  return index < 0 ? null : CAMPAIGN_STAGES[index + 1] ?? null;
}

export function createCampaign(stageId, worlds) {
  const id = resolveStageId(stageId);
  return { stageId: id, session: createSession(worlds[id]) };
}

export function stepCampaign(state, input, deltaSeconds, worlds) {
  const result = stepSession(state.session, input, deltaSeconds, worlds[state.stageId]);
  return { ...result, campaign: { ...state, session: result.session } };
}

export function advanceCampaign(state, worlds) {
  const next = getNextStageId(state.stageId);
  if (state.session.phase !== 'complete' || !next) return state;
  return createCampaign(next, worlds);
}
