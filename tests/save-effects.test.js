import { describe, expect, it } from 'vitest';
import {
  applySaveEffect,
  profileFlowContext,
  profileIdOf,
  runSaveEffects,
  slotOfProfileId,
} from '../src/app/save-effects.js';
import { createFlowState, reduce } from '../src/app/flow.js';
import { createDefaultSave } from '../src/save/schema.js';
import { createSaveStore } from '../src/save/save-store.js';
import { createMemoryStorageAdapter, saveKeys } from '../src/save/storage.js';
import { createProfile, getFlag, recordStageComplete, setFlag } from '../src/game/progress.js';

const T0 = '2026-11-04T12:00:00.000Z';
const T1 = '2026-11-04T13:00:00.000Z';
const ORDER = Object.freeze(['first-shade', 'forest-entrance', 'summit']);

function loadedStore(seed) {
  const adapter = createMemoryStorageAdapter(seed);
  const store = createSaveStore({ adapter, namespace: 'fx', now: () => T0 });
  store.load();
  return { store, adapter };
}

function flowContext(save) {
  return { order: ORDER, finalStageId: 'summit', ...profileFlowContext(save, ORDER) };
}

describe('profile ids', () => {
  it('maps slots to flow profile ids and back, rejecting anything else', () => {
    expect([0, 1, 2].map(profileIdOf)).toEqual(['slot-0', 'slot-1', 'slot-2']);
    expect([0, 1, 2].map((slot) => slotOfProfileId(profileIdOf(slot)))).toEqual([0, 1, 2]);
    for (const id of ['slot-3', 'slot-01', 'slot-', 'p1', '0', 0, null]) expect(slotOfProfileId(id)).toBe(null);
  });
});

describe('flow context from the save', () => {
  it('derives the active profile, counts, unlocks, and reunion skipping', () => {
    const empty = profileFlowContext(createDefaultSave(T0), ORDER);
    expect(empty).toMatchObject({ activeProfileId: null, profileCount: 0, maxProfiles: 3, canSkipReunion: false });
    expect(empty.isUnlocked('first-shade')).toBe(false);
    expect(empty.profileIds).toEqual([]);
    expect(empty.isUnlockedFor('slot-0', 'first-shade')).toBe(false);
    expect(empty.isUnlocked('forest-entrance')).toBe(false);
    let save = createProfile(createDefaultSave(T0), 1, 'Ana', T0);
    save = recordStageComplete(save, 'first-shade', T0);
    const ctx = profileFlowContext(save, ORDER);
    expect(ctx).toMatchObject({ activeProfileId: 'slot-1', profileCount: 1, canSkipReunion: false });
    expect(ORDER.filter(ctx.isUnlocked)).toEqual(['first-shade', 'forest-entrance']);
    expect(ctx.isUnlocked('castle-courtyard')).toBe(false);
    expect(ctx.isValidName('')).toBe(true);
    expect(ctx.isValidName('x'.repeat(17))).toBe(false);
    expect(profileFlowContext(setFlag(save, 'reunionSeen', true, T0), ORDER).canSkipReunion).toBe(true);
  });
});

describe('save effects', () => {
  it('creates in the chosen slot without filling earlier holes or overwriting another profile', () => {
    const { store, adapter } = loadedStore();
    const ctx = flowContext(store.get());
    expect([0, 1, 2].every(ctx.isProfileSlotEmpty)).toBe(true);
    const profiles = { ...createFlowState(), screen: 'profiles' };
    const creating = reduce(profiles, { type: 'newProfile', slotIndex: 2 }, ctx).state;
    const submission = reduce(creating, { type: 'submitName', name: '   ' }, flowContext(store.get()));
    runSaveEffects(store, submission.effects);
    const written = JSON.parse(adapter.dump()[saveKeys('fx').main]);
    expect(written.activeSlot).toBe(2);
    expect(written.slots.slice(0, 2)).toEqual([null, null]);
    expect(written.slots[2].name).toBe('Shade 3');
    expect(flowContext(store.get()).isProfileSlotEmpty(2)).toBe(false);
    for (const slotIndex of [2, -1, 3]) {
      expect(applySaveEffect(store.get(), { type: 'createProfile', slotIndex, name: 'Other' }, T1)).toBe(store.get());
    }
    const reloaded = createSaveStore({ adapter, namespace: 'fx', now: () => T1 });
    expect(reloaded.load().save).toEqual(written);
  });

  it('creates the profile in the first empty slot and ignores creation when full', () => {
    let save = createProfile(createDefaultSave(T0), 0, 'Ana', T0);
    save = applySaveEffect(save, { type: 'createProfile', name: '' }, T0);
    expect(save.activeSlot).toBe(1);
    expect(save.slots[1].name).toBe('Shade 2');
    const full = applySaveEffect(save, { type: 'createProfile', name: 'Cy' }, T0);
    expect(applySaveEffect(full, { type: 'createProfile', name: 'Dee' }, T0)).toBe(full);
  });

  it('selects and deletes by profile id and ignores unknown ids and other effects', () => {
    const save = createProfile(createProfile(createDefaultSave(T0), 0, 'Ana', T0), 1, 'Bia', T0);
    expect(applySaveEffect(save, { type: 'selectProfile', profileId: 'slot-0' }, T0).activeSlot).toBe(0);
    expect(applySaveEffect(save, { type: 'deleteProfile', profileId: 'slot-1' }, T0).activeSlot).toBe(null);
    expect(applySaveEffect(save, { type: 'selectProfile', profileId: 'p1' }, T0)).toBe(save);
    expect(applySaveEffect(save, { type: 'deleteProfile', profileId: 'slot-2' }, T0)).toBe(save);
    for (const effect of [{ type: 'persistSave' }, { type: 'startStage', stageId: 'summit', immune: false }]) {
      expect(applySaveEffect(save, effect, T0)).toBe(save);
    }
  });

  it('records completion with the map cursor and keeps markCampaignComplete idempotent', () => {
    let save = createProfile(createDefaultSave(T0), 0, 'Ana', T0);
    save = applySaveEffect(save, { type: 'recordCompletion', stageId: 'summit' }, T0);
    expect(save.slots[0]).toMatchObject({ lastStageId: 'summit', stages: { summit: { completed: true } } });
    const complete = applySaveEffect(save, { type: 'markCampaignComplete' }, T0);
    expect(getFlag(complete.slots[0], 'campaignComplete')).toBe(true);
    expect(applySaveEffect(complete, { type: 'markCampaignComplete' }, T0)).toBe(complete);
    const seen = applySaveEffect(complete, { type: 'markReunionSeen' }, T0);
    expect(getFlag(seen.slots[0], 'reunionSeen')).toBe(true);
    const noProfile = createDefaultSave(T0);
    expect(applySaveEffect(noProfile, { type: 'recordCompletion', stageId: 'summit' }, T0)).toBe(noProfile);
  });

  it('runs a real flow profile creation and saves before the opening story', () => {
    const { store, adapter } = loadedStore();
    const state = { ...createFlowState(), screen: 'profileCreate' };
    const { effects } = reduce(state, { type: 'submitName', name: '  Ana ' }, flowContext(store.get()));
    expect(effects.map((effect) => effect.type)).toEqual(['createProfile', 'persistSave']);
    expect(runSaveEffects(store, effects)).toEqual([{ ok: true }]);
    const written = JSON.parse(adapter.dump()[saveKeys('fx').main]);
    expect(written.activeSlot).toBe(0);
    expect(written.slots[0].name).toBe('Ana');
  });

  it('persists a completed final stage and keeps its record and flag stable on a repeat', () => {
    const { store, adapter } = loadedStore();
    store.update((save, now) => createProfile(save, 0, 'Ana', now));
    store.commit();
    const playing = { ...createFlowState(), screen: 'playing', stageId: 'summit', stageReady: true };
    const completed = reduce(playing, { type: 'stageCompleted', stageId: 'summit' }, flowContext(store.get()));
    runSaveEffects(store, completed.effects);
    const first = adapter.dump()[saveKeys('fx').main];
    expect(JSON.parse(first).slots[0].flags).toEqual({ campaignComplete: true, endingSeen: true });
    expect(JSON.parse(first).slots[0].stages.summit).toEqual({ completed: true, firstCompletedAt: T0 });
    store.update((save) => applySaveEffect(save, { type: 'recordCompletion', stageId: 'summit' }, T1));
    runSaveEffects(store, completed.effects.slice(1));
    const repeat = JSON.parse(adapter.dump()[saveKeys('fx').main]).slots[0];
    expect(repeat.stages.summit).toEqual({ completed: true, firstCompletedAt: T0 });
    expect(repeat.flags).toEqual({ campaignComplete: true, endingSeen: true });
    expect(store.dirty).toBe(false);
  });
});
