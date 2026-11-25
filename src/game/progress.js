// @ts-check
// Pure reducers and queries over the save document. Reducers never mutate their input, never read a clock (they
// receive `now`), and return a new SaveData, or the same reference when the operation is invalid or changes
// nothing, so callers can compare with ===. Unlocking is derived from the campaign order; nothing about it is stored.
import { firstStageId, indexOfStage, previousStageId } from './campaign.js';
import {
  MAX_FLAGS,
  SLOT_COUNT,
  createDefaultProfile,
  defaultProfileName,
  isSlotIndex,
  isValidFlagName,
  isValidStageId,
  sanitizeProfileName,
  sanitizeSettings,
} from '../save/schema.js';

/** @import { Profile, SaveData, Settings, SlotIndex, VolumeSettings } from '../types.js' */

/**
 * Profile flag names written by the game. New names need no save migration.
 * @type {Readonly<{ reunionSeen: 'reunionSeen', campaignComplete: 'campaignComplete', endingSeen: 'endingSeen',
 *   rewindCardSeen: 'rewindCardSeen', chapterInterludeSeen: 'chapterInterludeSeen', finalPagesSeen: 'finalPagesSeen',
 *   openingSeen: 'openingSeen' }>}
 */
export const PROFILE_FLAGS = Object.freeze({
  reunionSeen: 'reunionSeen', // watched the reunion animation fully; allows skipping it afterwards
  campaignComplete: 'campaignComplete', // completed the final campaign stage at least once
  endingSeen: 'endingSeen', // completed the final stage; set with campaignComplete, before the victory card
  rewindCardSeen: 'rewindCardSeen', // reserved for the one-time rewind card
  chapterInterludeSeen: 'chapterInterludeSeen', // confirmed the last page of the Chapter 1 interlude
  finalPagesSeen: 'finalPagesSeen', // confirmed the last page of the illustrated ending
  openingSeen: 'openingSeen', // confirmed the last page of the opening story before Stage 1
});

/**
 * @param {SaveData} save
 * @param {number} slot
 * @param {Profile | null} profile
 * @param {Partial<SaveData>} [patch]
 * @returns {SaveData}
 */
function withSlot(save, slot, profile, patch = {}) {
  const slots = save.slots.slice();
  slots[slot] = profile;
  return { ...save, ...patch, slots };
}

/**
 * @param {SaveData} save
 * @param {(profile: Profile) => Profile} change Returns the same profile to leave the save unchanged.
 * @returns {SaveData}
 */
function withActiveProfile(save, change) {
  const profile = getActiveProfile(save);
  if (profile === null || save.activeSlot === null) return save;
  const next = change(profile);
  return next === profile ? save : withSlot(save, save.activeSlot, next);
}

// Slots

/**
 * @param {SaveData} save
 * @returns {Array<{ slot: SlotIndex, profile: Profile | null }>}
 */
export function listProfiles(save) {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => ({
    slot: /** @type {SlotIndex} */ (slot),
    profile: save.slots[slot] ?? null,
  }));
}

/**
 * @param {SaveData} save
 * @returns {number} Occupied slots.
 */
export function countProfiles(save) {
  return save.slots.filter((profile) => profile !== null).length;
}

/**
 * @param {SaveData} save
 * @returns {SlotIndex | null}
 */
export function firstEmptySlot(save) {
  const index = save.slots.findIndex((profile) => profile === null);
  return isSlotIndex(index) ? index : null;
}

/**
 * @param {SaveData} save
 * @returns {Profile | null}
 */
export function getActiveProfile(save) {
  return save.activeSlot === null ? null : (save.slots[save.activeSlot] ?? null);
}

/**
 * Occupies an empty slot and makes it active. An occupied slot returns the same save.
 * @param {SaveData} save
 * @param {number} slot
 * @param {unknown} name Empty yields the slot's "Shade N".
 * @param {string} now
 * @returns {SaveData}
 */
export function createProfile(save, slot, name, now) {
  if (!isSlotIndex(slot) || save.slots[slot] !== null) return save;
  return withSlot(save, slot, createDefaultProfile(slot, name, now), { activeSlot: slot });
}

/**
 * @param {SaveData} save
 * @param {number} slot Must be occupied.
 * @param {string} now
 * @returns {SaveData}
 */
export function selectProfile(save, slot, now) {
  if (!isSlotIndex(slot)) return save;
  const profile = save.slots[slot];
  if (!profile) return save;
  return withSlot(save, slot, { ...profile, lastPlayedAt: now }, { activeSlot: slot });
}

/**
 * @param {SaveData} save
 * @param {number} slot Must be occupied.
 * @param {unknown} name
 * @param {string} now
 * @returns {SaveData}
 */
export function renameProfile(save, slot, name, now) {
  if (!isSlotIndex(slot)) return save;
  const profile = save.slots[slot];
  if (!profile) return save;
  const nextName = sanitizeProfileName(name, defaultProfileName(slot));
  if (nextName === profile.name) return save;
  return withSlot(save, slot, { ...profile, name: nextName, updatedAt: now });
}

/**
 * Empties a slot; clears activeSlot when it pointed there. Device settings never change.
 * @param {SaveData} save
 * @param {number} slot
 * @returns {SaveData}
 */
export function deleteProfile(save, slot) {
  if (!isSlotIndex(slot) || save.slots[slot] === null) return save;
  return withSlot(save, slot, null, save.activeSlot === slot ? { activeSlot: null } : {});
}

// Progress (always the active profile; no-op without one)

/**
 * Idempotent for firstCompletedAt. Does not touch flags.
 * @param {SaveData} save
 * @param {string} stageId
 * @param {string} now
 * @returns {SaveData}
 */
export function recordStageComplete(save, stageId, now) {
  if (!isValidStageId(stageId)) return save;
  return withActiveProfile(save, (profile) => {
    const previous = Object.hasOwn(profile.stages, stageId) ? profile.stages[stageId] : null;
    return {
      ...profile,
      stages: {
        ...profile.stages,
        [stageId]: { completed: true, firstCompletedAt: previous?.firstCompletedAt ?? now },
      },
      updatedAt: now,
      lastPlayedAt: now,
    };
  });
}

/**
 * Sets the castle map cursor; the same id still refreshes lastPlayedAt.
 * @param {SaveData} save
 * @param {string} stageId
 * @param {string} now
 * @returns {SaveData}
 */
export function setLastStage(save, stageId, now) {
  if (!isValidStageId(stageId)) return save;
  return withActiveProfile(save, (profile) => ({ ...profile, lastStageId: stageId, lastPlayedAt: now }));
}

/**
 * The same value, or a new flag beyond the limit, returns the same save.
 * @param {SaveData} save
 * @param {string} flag
 * @param {boolean} value
 * @param {string} now
 * @returns {SaveData}
 */
export function setFlag(save, flag, value, now) {
  if (!isValidFlagName(flag) || typeof value !== 'boolean') return save;
  return withActiveProfile(save, (profile) => {
    const exists = Object.hasOwn(profile.flags, flag);
    if (exists && profile.flags[flag] === value) return profile;
    if (!exists && Object.keys(profile.flags).length >= MAX_FLAGS) return profile;
    return { ...profile, flags: { ...profile.flags, [flag]: value }, updatedAt: now };
  });
}

/**
 * @param {Profile | null | undefined} profile
 * @param {string} flag
 * @returns {boolean} False when absent.
 */
export function getFlag(profile, flag) {
  return !!profile && Object.hasOwn(profile.flags, flag) && profile.flags[flag] === true;
}

// Settings (device level)

/**
 * @param {Settings} a
 * @param {Settings} b
 * @returns {boolean}
 */
function sameSettings(a, b) {
  if (a.locale !== b.locale) return false;
  if (a.shiftMode !== b.shiftMode || a.highContrast !== b.highContrast) return false;
  if (a.crt !== b.crt || a.hintNotice !== b.hintNotice) return false;
  for (const key of /** @type {(keyof VolumeSettings)[]} */ (Object.keys(a.volumes))) {
    if (a.volumes[key] !== b.volumes[key]) return false;
  }
  const actions = Object.keys(a.bindings);
  if (actions.length !== Object.keys(b.bindings).length) return false;
  return actions.every((action) => {
    const left = /** @type {Record<string, unknown[]>} */ (a.bindings)[action];
    const right = /** @type {Record<string, unknown[] | undefined>} */ (b.bindings)[action];
    if (!right || left.length !== right.length) return false;
    return left.every((binding, index) => sameBinding(binding, right[index]));
  });
}

/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean} Field equality of two sanitized bindings.
 */
function sameBinding(a, b) {
  const left = /** @type {Record<string, unknown>} */ (a);
  const right = /** @type {Record<string, unknown>} */ (b);
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}

/**
 * Merges a partial patch (with partial volumes) and sanitizes the result. `bindings`, when present, replaces the
 * whole overrides object. A structurally equal result returns the same save.
 * @param {SaveData} save
 * @param {Partial<Omit<Settings, 'volumes'>> & { volumes?: Partial<VolumeSettings> }} patch
 * @returns {SaveData}
 */
export function updateSettings(save, patch) {
  const source = patch !== null && typeof patch === 'object' ? patch : {};
  const settings = sanitizeSettings({
    ...save.settings,
    ...source,
    volumes: { ...save.settings.volumes, ...source.volumes },
  });
  return sameSettings(settings, save.settings) ? save : { ...save, settings };
}

// Derived queries (order = levelRegistry.order)

/**
 * @param {Profile | null | undefined} profile
 * @param {string} stageId
 * @returns {boolean}
 */
export function isStageCompleted(profile, stageId) {
  return !!profile && Object.hasOwn(profile.stages, stageId) && profile.stages[stageId].completed === true;
}

/**
 * Linear unlock: the first stage, any completed stage (reordering or cutting stages never locks a won stage), and
 * any stage whose predecessor in order is completed. Ids outside order are locked.
 * @param {Profile | null | undefined} profile
 * @param {readonly string[]} order
 * @param {string} stageId
 * @returns {boolean}
 */
export function isStageUnlocked(profile, order, stageId) {
  if (indexOfStage(order, stageId) < 0) return false;
  if (firstStageId(order) === stageId || isStageCompleted(profile, stageId)) return true;
  const previous = previousStageId(order, stageId);
  return previous !== null && isStageCompleted(profile, previous);
}

/**
 * @param {Profile | null | undefined} profile
 * @param {readonly string[]} order
 * @returns {string[]} In campaign order.
 */
export function listUnlockedStages(profile, order) {
  return order.filter((id) => isStageUnlocked(profile, order, id));
}

/**
 * @param {Profile | null | undefined} profile
 * @param {readonly string[]} order
 * @returns {number} Only ids present in order count.
 */
export function countCompletedStages(profile, order) {
  return order.filter((id) => isStageCompleted(profile, id)).length;
}

/**
 * @param {Profile | null | undefined} profile
 * @param {readonly string[]} order
 * @returns {string | null} The first unlocked, uncompleted stage; once all are completed, lastStageId when it is in
 *   order, otherwise the first stage.
 */
export function continueStageId(profile, order) {
  const first = firstStageId(order);
  if (first === null || !profile) return first;
  const next = order.find((id) => isStageUnlocked(profile, order, id) && !isStageCompleted(profile, id));
  if (next !== undefined) return next;
  return profile.lastStageId !== null && indexOfStage(order, profile.lastStageId) >= 0 ? profile.lastStageId : first;
}

/** Preserve the established completion flag and record reaching the ending.
 * @param {SaveData} save @param {string} now @returns {SaveData}
 */
export function markCampaignComplete(save, now) {
  return setFlag(setFlag(save, PROFILE_FLAGS.campaignComplete, true, now), PROFILE_FLAGS.endingSeen, true, now);
}

/** @param {SaveData} save @param {string} now @returns {SaveData} */
export function markReunionSeen(save, now) {
  return setFlag(save, PROFILE_FLAGS.reunionSeen, true, now);
}

/** @param {SaveData} save @param {string} now @returns {SaveData} */
export function markChapterInterludeSeen(save, now) {
  return setFlag(save, PROFILE_FLAGS.chapterInterludeSeen, true, now);
}

/** Set only by confirming the last illustrated ending page; never by opening it.
 * @param {SaveData} save @param {string} now @returns {SaveData}
 */
export function markFinalPagesSeen(save, now) {
  return setFlag(save, PROFILE_FLAGS.finalPagesSeen, true, now);
}

/** Set only by confirming the last opening story page; never by opening it.
 * @param {SaveData} save @param {string} now @returns {SaveData}
 */
export function markOpeningSeen(save, now) {
  return setFlag(save, PROFILE_FLAGS.openingSeen, true, now);
}

/**
 * The opening story is pending only for a profile that has never entered a stage: no completion, no map cursor, and
 * no confirmed opening. A new profile meets it before Stage 1 loads; older profiles that already played never do,
 * so no save migration is needed.
 * @param {Profile | null | undefined} profile
 * @returns {boolean}
 */
export function isOpeningPending(profile) {
  if (!profile || getFlag(profile, PROFILE_FLAGS.openingSeen)) return false;
  return profile.lastStageId === null && !Object.values(profile.stages).some((record) => record?.completed === true);
}
