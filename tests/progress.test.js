import { describe, expect, it } from 'vitest';
import { createDefaultSave } from '../src/save/schema.js';
import {
  continueStageId,
  countCompletedStages,
  countProfiles,
  createProfile,
  deleteProfile,
  firstEmptySlot,
  getActiveProfile,
  getFlag,
  markCampaignComplete,
  markReunionSeen,
  isStageCompleted,
  isStageUnlocked,
  listProfiles,
  listUnlockedStages,
  recordStageComplete,
  renameProfile,
  selectProfile,
  setFlag,
  setLastStage,
  updateSettings,
} from '../src/game/progress.js';

const T0 = '2026-11-04T12:00:00.000Z';
const T1 = '2026-11-04T12:05:00.000Z';
const T2 = '2026-11-04T12:10:00.000Z';
const ORDER = Object.freeze(['first-shade', 'forest-entrance', 'gatehouse', 'summit']);

describe('ending progress', () => {
  it('marks the active profile ending without affecting another profile and is idempotent', () => {
    const save = createProfile(createProfile(createDefaultSave(T0), 0, 'First', T0), 1, 'Second', T0);
    const complete = markCampaignComplete(save, T1);
    expect(complete.slots[1].flags).toMatchObject({ endingSeen: true, campaignComplete: true });
    expect(complete.slots[0]).toBe(save.slots[0]);
    expect(save.slots[1].flags.endingSeen).toBeUndefined();
    expect(markCampaignComplete(complete, T2)).toBe(complete);
    const seen = markReunionSeen(complete, T1);
    expect(seen.slots[1].flags.reunionSeen).toBe(true);
    expect(markReunionSeen(seen, T2)).toBe(seen);
  });
  it('does not write ending flags without an active profile', () => {
    const save = createDefaultSave(T0);
    expect(markCampaignComplete(save, T1)).toBe(save);
    expect(markReunionSeen(save, T1)).toBe(save);
  });
});

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

/** A save with one active profile in slot 0 that completed the given stages. */
function withProgress(completed = []) {
  let save = createProfile(createDefaultSave(T0), 0, 'Ana', T0);
  for (const id of completed) save = recordStageComplete(save, id, T1);
  return save;
}

describe('profile slots', () => {
  it('creates a profile only in an empty slot and makes it active', () => {
    const empty = createDefaultSave(T0);
    expect(firstEmptySlot(empty)).toBe(0);
    const one = createProfile(empty, 1, 'Ana', T0);
    expect(one.activeSlot).toBe(1);
    expect(getActiveProfile(one)).toEqual({
      name: 'Ana',
      createdAt: T0,
      updatedAt: T0,
      lastPlayedAt: T0,
      lastStageId: null,
      stages: {},
      flags: {},
    });
    expect(createProfile(one, 1, 'Bia', T1)).toBe(one);
    expect(firstEmptySlot(one)).toBe(0);
    const full = createProfile(createProfile(one, 0, 'Bia', T1), 2, 'Cy', T1);
    expect(firstEmptySlot(full)).toBe(null);
    expect(countProfiles(full)).toBe(3);
    expect(listProfiles(full).map(({ slot, profile }) => [slot, profile.name])).toEqual([
      [0, 'Bia'],
      [1, 'Ana'],
      [2, 'Cy'],
    ]);
  });

  it('creates a profile with the slot default name when the name is empty', () => {
    const save = createProfile(createDefaultSave(T0), 2, '   ', T0);
    expect(save.slots[2].name).toBe('Shade 3');
    expect(createProfile(createDefaultSave(T0), 0, '', T0).slots[0].name).toBe('Shade 1');
  });

  it('selects an occupied slot and renames with sanitization', () => {
    const save = createProfile(createProfile(createDefaultSave(T0), 0, 'Ana', T0), 1, 'Bia', T0);
    const selected = selectProfile(save, 0, T1);
    expect(selected.activeSlot).toBe(0);
    expect(selected.slots[0].lastPlayedAt).toBe(T1);
    const renamed = renameProfile(selected, 1, '  Bia   Two ', T2);
    expect(renamed.slots[1]).toMatchObject({ name: 'Bia Two', updatedAt: T2 });
    expect(renameProfile(renamed, 1, 'Bia Two', T2)).toBe(renamed);
    expect(renameProfile(renamed, 1, '', T2).slots[1].name).toBe('Shade 2');
  });

  it('deleting the active profile clears activeSlot and keeps settings', () => {
    const save = updateSettings(withProgress(['first-shade']), { highContrast: true });
    const deleted = deleteProfile(save, 0);
    expect(deleted.slots).toEqual([null, null, null]);
    expect(deleted.activeSlot).toBe(null);
    expect(deleted.settings).toBe(save.settings);
    const two = createProfile(save, 1, 'Bia', T1);
    expect(deleteProfile(two, 0).activeSlot).toBe(1);
  });

  it('reducers return the same reference for invalid operations', () => {
    const empty = createDefaultSave(T0);
    const save = withProgress();
    expect(createProfile(save, 3, 'x', T1)).toBe(save);
    expect(createProfile(save, -1, 'x', T1)).toBe(save);
    expect(createProfile(save, 0.5, 'x', T1)).toBe(save);
    expect(selectProfile(save, 1, T1)).toBe(save);
    expect(renameProfile(save, 2, 'x', T1)).toBe(save);
    expect(deleteProfile(save, 1)).toBe(save);
    expect(deleteProfile(save, '0')).toBe(save);
    expect(recordStageComplete(empty, 'first-shade', T1)).toBe(empty);
    expect(recordStageComplete(save, 'Bad Id', T1)).toBe(save);
    expect(setLastStage(empty, 'first-shade', T1)).toBe(empty);
    expect(setLastStage(save, '', T1)).toBe(save);
    expect(setFlag(empty, 'reunionSeen', true, T1)).toBe(empty);
    expect(setFlag(save, 'Bad', true, T1)).toBe(save);
    expect(setFlag(save, '__proto__', true, T1)).toBe(save);
    expect(setFlag(save, 'reunionSeen', 1, T1)).toBe(save);
    expect(updateSettings(save, {})).toBe(save);
    expect(updateSettings(save, { shiftMode: 'nope', volumes: { master: 'loud' } })).toBe(save);
  });

  it('reducers do not mutate their input', () => {
    const save = deepFreeze(withProgress(['first-shade']));
    const snapshot = JSON.stringify(save);
    createProfile(save, 1, 'Bia', T2);
    selectProfile(save, 0, T2);
    renameProfile(save, 0, 'Zed', T2);
    deleteProfile(save, 0);
    recordStageComplete(save, 'gatehouse', T2);
    setLastStage(save, 'gatehouse', T2);
    setFlag(save, 'reunionSeen', true, T2);
    updateSettings(save, { volumes: { sfx: 0.1 }, bindings: { interact: [{ device: 'keyboard', code: 'KeyF' }] } });
    expect(JSON.stringify(save)).toBe(snapshot);
  });
});

describe('progress', () => {
  it('records stage completion on the active profile and keeps the first completion time', () => {
    const once = withProgress(['first-shade']);
    expect(once.slots[0].stages['first-shade']).toEqual({ completed: true, firstCompletedAt: T1 });
    expect(once.slots[0].updatedAt).toBe(T1);
    const twice = recordStageComplete(once, 'first-shade', T2);
    expect(twice.slots[0].stages['first-shade']).toEqual({ completed: true, firstCompletedAt: T1 });
    expect(twice.slots[0].lastPlayedAt).toBe(T2);
    expect(isStageCompleted(twice.slots[0], 'first-shade')).toBe(true);
    expect(isStageCompleted(twice.slots[0], 'gatehouse')).toBe(false);
    expect(isStageCompleted(null, 'first-shade')).toBe(false);
    // Only the active profile changes.
    const other = createProfile(twice, 1, 'Bia', T2);
    expect(recordStageComplete(other, 'gatehouse', T2).slots[0]).toBe(other.slots[0]);
  });

  it('sets the last stage cursor and refreshes lastPlayedAt for the same id', () => {
    const save = setLastStage(withProgress(), 'gatehouse', T1);
    expect(save.slots[0]).toMatchObject({ lastStageId: 'gatehouse', lastPlayedAt: T1 });
    const again = setLastStage(save, 'gatehouse', T2);
    expect(again).not.toBe(save);
    expect(again.slots[0].lastPlayedAt).toBe(T2);
  });

  it('setFlag and getFlag persist boolean flags per profile', () => {
    const save = withProgress();
    expect(getFlag(save.slots[0], 'reunionSeen')).toBe(false);
    const seen = setFlag(save, 'reunionSeen', true, T1);
    expect(getFlag(seen.slots[0], 'reunionSeen')).toBe(true);
    expect(setFlag(seen, 'reunionSeen', true, T2)).toBe(seen);
    expect(getFlag(setFlag(seen, 'reunionSeen', false, T2).slots[0], 'reunionSeen')).toBe(false);
    const other = createProfile(seen, 1, 'Bia', T1);
    expect(getFlag(getActiveProfile(other), 'reunionSeen')).toBe(false);
    expect(getFlag(null, 'reunionSeen')).toBe(false);
    expect(getFlag(seen.slots[0], 'toString')).toBe(false);
    let many = withProgress();
    for (let i = 0; i < 32; i += 1) many = setFlag(many, `f${i}`, true, T1);
    expect(setFlag(many, 'oneMore', true, T1)).toBe(many);
    expect(getFlag(setFlag(many, 'f3', false, T1).slots[0], 'f3')).toBe(false);
  });
});

describe('settings', () => {
  it('updateSettings merges partial volumes and sanitizes the result', () => {
    const save = withProgress();
    const next = updateSettings(save, { volumes: { music: 0.2, sfx: 4 }, hintNotice: false, crt: 'yes' });
    expect(next.settings.volumes).toEqual({ master: 0.05, music: 0.2, sfx: 1, ambience: 0.8 });
    expect(next.settings.hintNotice).toBe(false);
    expect(next.settings.crt).toBe(null);
    expect(next.slots).toBe(save.slots);
    const bound = updateSettings(next, { bindings: { interact: [{ device: 'keyboard', code: 'KeyF' }] } });
    const replaced = updateSettings(bound, { bindings: { restart: [] } });
    expect(replaced.settings.bindings).toEqual({ restart: [] });
    expect(updateSettings(replaced, { bindings: { restart: [] } })).toBe(replaced);
    expect(updateSettings(bound, { bindings: { interact: [{ device: 'keyboard', code: 'KeyG' }] } })).not.toBe(bound);
  });
});

describe('derived unlocks', () => {
  it('the first campaign stage is always unlocked', () => {
    for (const profile of [null, undefined, withProgress().slots[0]]) {
      expect(isStageUnlocked(profile, ORDER, 'first-shade')).toBe(true);
      expect(listUnlockedStages(profile, ORDER)).toEqual(['first-shade']);
    }
    expect(isStageUnlocked(null, ORDER, 'castle-courtyard')).toBe(false);
  });

  it('unlocks stages linearly by registry order, not by save key order', () => {
    // Completed in reverse key order: gatehouse first, then first-shade.
    const profile = withProgress(['gatehouse', 'first-shade']).slots[0];
    expect(Object.keys(profile.stages)).toEqual(['gatehouse', 'first-shade']);
    expect(listUnlockedStages(profile, ORDER)).toEqual(['first-shade', 'forest-entrance', 'gatehouse', 'summit']);
    const linear = withProgress(['first-shade']).slots[0];
    expect(isStageUnlocked(linear, ORDER, 'forest-entrance')).toBe(true);
    expect(isStageUnlocked(linear, ORDER, 'gatehouse')).toBe(false);
    expect(isStageUnlocked(linear, ORDER, 'summit')).toBe(false);
  });

  it('a completed stage stays unlocked after the campaign order changes', () => {
    const profile = withProgress(['first-shade', 'forest-entrance', 'gatehouse']).slots[0];
    const reordered = ['first-shade', 'arcade', 'gatehouse', 'summit'];
    expect(listUnlockedStages(profile, reordered)).toEqual(['first-shade', 'arcade', 'gatehouse', 'summit']);
    expect(isStageUnlocked(profile, reordered, 'forest-entrance')).toBe(false);
  });

  it('counts only completed stages that exist in the current order', () => {
    const save = recordStageComplete(withProgress(['first-shade', 'cut-stage', 'gatehouse']), 'x', T1);
    expect(countCompletedStages(save.slots[0], ORDER)).toBe(2);
    expect(countCompletedStages(null, ORDER)).toBe(0);
  });

  it('continue points to the first unlocked stage that is not completed', () => {
    expect(continueStageId(null, ORDER)).toBe('first-shade');
    expect(continueStageId(withProgress().slots[0], [])).toBe(null);
    expect(continueStageId(withProgress().slots[0], ORDER)).toBe('first-shade');
    expect(continueStageId(withProgress(['first-shade']).slots[0], ORDER)).toBe('forest-entrance');
    expect(continueStageId(withProgress(['first-shade', 'gatehouse']).slots[0], ORDER)).toBe('forest-entrance');
    const done = setLastStage(withProgress(ORDER), 'gatehouse', T2);
    expect(continueStageId(done.slots[0], ORDER)).toBe('gatehouse');
    const doneElsewhere = setLastStage(withProgress(ORDER), 'cut-stage', T2);
    expect(continueStageId(doneElsewhere.slots[0], ORDER)).toBe('first-shade');
  });
});
