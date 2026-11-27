// @ts-check
// Bridge between the app screen flow (src/app/flow.js) and the save: the profile part of FlowContext and the
// execution of the flow's profile, progress, and persistSave effects. Pure apart from the injected store.
import { FLOW } from '../config.js';
import { SLOT_COUNT, isSlotIndex, isValidProfileName } from '../save/schema.js';
import {
  PROFILE_FLAGS,
  countProfiles,
  createProfile,
  deleteProfile,
  firstEmptySlot,
  getActiveProfile,
  getFlag,
  markCampaignComplete,
  markChapterInterludeSeen,
  markFinalPagesSeen,
  markReunionSeen,
  isOpeningPending,
  isStageCompleted,
  isStageUnlocked,
  markOpeningSeen,
  recordStageComplete,
  selectProfile,
  setLastStage,
} from '../game/progress.js';

/**
 * @import { EndingResume, FlowContext, FlowEffect, Profile, SaveCommitResult, SaveData, SaveStore,
 *   SlotIndex } from '../types.js'
 */

const PROFILE_ID_PREFIX = 'slot-';

/**
 * Flow profile ids are strings; a profile's identity is its slot.
 * @param {SlotIndex} slot
 * @returns {string} 'slot-0' | 'slot-1' | 'slot-2'
 */
export function profileIdOf(slot) {
  return `${PROFILE_ID_PREFIX}${slot}`;
}

/**
 * @param {unknown} profileId
 * @returns {SlotIndex | null} Null for anything profileIdOf does not produce.
 */
export function slotOfProfileId(profileId) {
  if (typeof profileId !== 'string' || !profileId.startsWith(PROFILE_ID_PREFIX)) return null;
  const digits = profileId.slice(PROFILE_ID_PREFIX.length);
  if (!/^\d$/.test(digits)) return null;
  const slot = Number(digits);
  return slot < SLOT_COUNT ? /** @type {SlotIndex} */ (slot) : null;
}

/**
 * A first ending is pending once the final stage recorded the campaign flags and until its last illustrated page was
 * confirmed. It resumes with the reunion when that was never fully watched, otherwise with the pages from page one.
 * @param {Profile | null} profile
 * @returns {EndingResume}
 */
export function endingResumeOf(profile) {
  if (!getFlag(profile, PROFILE_FLAGS.campaignComplete) || getFlag(profile, PROFILE_FLAGS.finalPagesSeen)) return null;
  return getFlag(profile, PROFILE_FLAGS.reunionSeen) ? 'pages' : 'reunion';
}

/**
 * The save-derived fields of FlowContext; the controller adds `order` and `finalStageId`.
 * @param {SaveData} save
 * @param {readonly string[]} order Available campaign order (levelRegistry.order).
 * @returns {Omit<FlowContext, 'order' | 'finalStageId'>}
 */
export function profileFlowContext(save, order) {
  const profile = getActiveProfile(save);
  /** @param {ReturnType<typeof getActiveProfile>} candidate */
  const interludePending = (candidate) =>
    candidate !== null &&
    isStageCompleted(candidate, FLOW.chapterInterlude.stageId) &&
    !getFlag(candidate, PROFILE_FLAGS.chapterInterludeSeen);
  return {
    openingPending: isOpeningPending(profile),
    isOpeningPendingFor(profileId) {
      const slot = slotOfProfileId(profileId);
      return slot !== null && isOpeningPending(save.slots[slot]);
    },
    interludePending: interludePending(profile),
    isInterludePendingFor(profileId) {
      const slot = slotOfProfileId(profileId);
      return slot !== null && interludePending(save.slots[slot]);
    },
    endingResume: endingResumeOf(profile),
    endingResumeFor(profileId) {
      const slot = slotOfProfileId(profileId);
      return slot === null ? null : endingResumeOf(save.slots[slot]);
    },
    activeProfileId: save.activeSlot === null ? null : profileIdOf(save.activeSlot),
    profileIds: save.slots.flatMap((candidate, slot) =>
      candidate === null ? [] : [profileIdOf(/** @type {SlotIndex} */ (slot))],
    ),
    profileCount: countProfiles(save),
    maxProfiles: SLOT_COUNT,
    isValidName: isValidProfileName,
    isProfileSlotEmpty: (slot) => isSlotIndex(slot) && save.slots[slot] === null,
    canSkipReunion: getFlag(profile, PROFILE_FLAGS.reunionSeen),
    isUnlocked: (stageId) => profile !== null && isStageUnlocked(profile, order, stageId),
    isUnlockedFor(profileId, stageId) {
      const slot = slotOfProfileId(profileId);
      const candidate = slot === null ? null : save.slots[slot];
      return candidate !== null && isStageUnlocked(candidate, order, stageId);
    },
  };
}

/**
 * Applies one flow effect to the save. Effects that do not concern the save, and invalid ones (unknown profile id,
 * no free slot, no active profile), return the same reference.
 * - createProfile: the chosen empty slot (or the first empty slot), made active.
 * - recordCompletion: completion plus the map cursor (lastStageId) on the active profile.
 * - markCampaignComplete: the campaignComplete and endingSeen flags (idempotent).
 * - markReunionSeen: the reunionSeen flag, which allows skipping the reunion afterwards.
 * - markChapterInterludeSeen: the flag set only by confirming the interlude's last page.
 * - markFinalPagesSeen: the flag set only by confirming the last illustrated ending page.
 * - markOpeningSeen: the flag set only by confirming the last page of the opening story.
 * @param {SaveData} save
 * @param {FlowEffect} effect
 * @param {string} now
 * @returns {SaveData}
 */
export function applySaveEffect(save, effect, now) {
  switch (effect.type) {
    case 'createProfile': {
      const slot = effect.slotIndex === undefined ? firstEmptySlot(save) : effect.slotIndex;
      return slot === null ? save : createProfile(save, slot, effect.name, now);
    }
    case 'selectProfile': {
      const slot = slotOfProfileId(effect.profileId);
      return slot === null ? save : selectProfile(save, slot, now);
    }
    case 'deleteProfile': {
      const slot = slotOfProfileId(effect.profileId);
      return slot === null ? save : deleteProfile(save, slot);
    }
    case 'recordCompletion':
      return setLastStage(recordStageComplete(save, effect.stageId, now), effect.stageId, now);
    case 'markCampaignComplete':
      return markCampaignComplete(save, now);
    case 'markReunionSeen':
      return markReunionSeen(save, now);
    case 'markChapterInterludeSeen':
      return markChapterInterludeSeen(save, now);
    case 'markFinalPagesSeen':
      return markFinalPagesSeen(save, now);
    case 'markOpeningSeen':
      return markOpeningSeen(save, now);
    default:
      return save;
  }
}

/**
 * Runs the save part of a flow effect list against the store, in order: profile and progress effects update the
 * in-memory document, and persistSave writes it when it changed. Other effects are left to the controller.
 * @param {Pick<SaveStore, 'update' | 'commitIfDirty'>} store
 * @param {readonly FlowEffect[]} effects
 * @returns {SaveCommitResult[]} One result per persistSave effect.
 */
export function runSaveEffects(store, effects) {
  /** @type {SaveCommitResult[]} */
  const results = [];
  for (const effect of effects) {
    if (effect.type === 'persistSave') results.push(store.commitIfDirty());
    else store.update((save, now) => applySaveEffect(save, effect, now));
  }
  return results;
}
