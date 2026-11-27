import { describe, expect, it } from 'vitest';
import campaign from '../levels/campaign.json';
import { createFlowState, reduce } from '../src/app/flow.js';
import { applySaveEffect, profileFlowContext, profileIdOf } from '../src/app/save-effects.js';
import { createProfile, recordStageComplete, selectProfile, setLastStage } from '../src/game/progress.js';
import { createDefaultSave } from '../src/save/schema.js';
import { buildCastleMapModel } from '../src/ui/castle-map.js';

const NOW = '2026-11-27T12:00:00.000Z';
const ORDER = campaign.order;
const FIRST = ORDER[0];
const SECOND = ORDER[1];
const context = (save) => ({ order: ORDER, finalStageId: ORDER.at(-1), ...profileFlowContext(save, ORDER) });
const title = () => ({ ...createFlowState(), screen: 'title' });
function savedProfiles() {
  let save = setLastStage(createProfile(createDefaultSave(NOW), 0, 'Ana', NOW), FIRST, NOW);
  save = recordStageComplete(save, FIRST, NOW);
  save = setLastStage(createProfile(save, 2, 'Bia', NOW), FIRST, NOW);
  return selectProfile(save, 0, NOW);
}
const statesFor = (save, id) =>
  buildCastleMapModel({
    order: ORDER,
    numberOf: (stageId) => ORDER.indexOf(stageId) + 1,
    isUnlocked: (stageId) => context(save).isUnlockedFor(id, stageId),
    isCompleted: (stageId) => save.slots[Number(id.at(-1))]?.stages[stageId]?.completed === true,
  }).nodes.map((node) => node.state);

describe('castle map save previews', () => {
  it('opens an empty map with every campaign stage locked and never creates a profile from a map action', () => {
    const save = createDefaultSave(NOW);
    const ctx = context(save);
    const opened = reduce(title(), { type: 'levels' }, ctx);
    expect(opened.state).toMatchObject({ screen: 'levelSelect', mapProfileId: null });
    expect(opened.effects).toEqual([]);
    expect(ctx.profileIds).toEqual([]);
    expect(statesFor(save, 'slot-0')).toEqual(ORDER.map(() => 'locked'));
    expect(reduce(opened.state, { type: 'chooseStage', stageId: FIRST }, ctx).effects).toEqual([
      { type: 'announce', key: 'locked' },
    ]);
    const back = reduce(opened.state, { type: 'back' }, ctx);
    expect(back.state.screen).toBe('title');
    expect(back.effects).toEqual([]);
    expect(save.slots).toEqual([null, null, null]);
  });

  it('previews only occupied slots and keeps each map independent without changing the active save', () => {
    const save = savedProfiles();
    const snapshot = JSON.stringify(save);
    const ctx = context(save);
    expect(ctx.profileIds).toEqual(['slot-0', 'slot-2']);
    const opened = reduce(title(), { type: 'levels' }, ctx);
    expect(opened.state.mapProfileId).toBe('slot-0');
    const preview = reduce(opened.state, { type: 'viewMapProfile', profileId: 'slot-2' }, ctx);
    expect(preview.state.mapProfileId).toBe('slot-2');
    expect(preview.effects).toEqual([]);
    expect(statesFor(save, 'slot-0').slice(0, 3)).toEqual(['cleared', 'open', 'locked']);
    expect(statesFor(save, 'slot-2').slice(0, 3)).toEqual(['open', 'locked', 'locked']);
    expect(reduce(preview.state, { type: 'back' }, ctx).state.mapProfileId).toBeNull();
    expect(JSON.stringify(save)).toBe(snapshot);
    expect(save.activeSlot).toBe(0);
    const withoutActive = { ...save, activeSlot: null };
    expect(reduce(title(), { type: 'levels' }, context(withoutActive)).state.mapProfileId).toBe('slot-0');
  });

  it('checks the previewed save before activating it, then persists that save before loading a stage', () => {
    const save = savedProfiles();
    const ctx = context(save);
    const opened = reduce(title(), { type: 'levels' }, ctx);
    const preview = reduce(opened.state, { type: 'viewMapProfile', profileId: 'slot-2' }, ctx).state;
    expect(ctx.isUnlocked(SECOND)).toBe(true);
    expect(reduce(preview, { type: 'chooseStage', stageId: SECOND }, ctx).effects).toEqual([
      { type: 'announce', key: 'locked' },
    ]);
    const started = reduce(preview, { type: 'chooseStage', stageId: FIRST }, ctx);
    expect(started.state).toMatchObject({ screen: 'transition', stageId: FIRST, mapProfileId: null });
    expect(started.effects).toEqual([
      { type: 'selectProfile', profileId: 'slot-2' },
      { type: 'persistSave' },
      { type: 'startStage', stageId: FIRST, immune: false },
    ]);
    let next = started.effects.reduce((current, effect) => applySaveEffect(current, effect, NOW), save);
    next = recordStageComplete(next, SECOND, NOW);
    expect(next.activeSlot).toBe(2);
    expect(next.slots[2].stages[SECOND].completed).toBe(true);
    expect(next.slots[0]).toBe(save.slots[0]);
    expect(save.activeSlot).toBe(0);
  });

  it('ignores missing or malformed save tabs and rejects unknown stages without activating a profile', () => {
    const ctx = context(savedProfiles());
    const state = reduce(title(), { type: 'levels' }, ctx).state;
    for (const profileId of ['slot-1', 'slot-3', '__proto__', 'slot-00', null]) {
      expect(reduce(state, { type: 'viewMapProfile', profileId }, ctx)).toEqual({ state, effects: [] });
    }
    expect(reduce(state, { type: 'chooseStage', stageId: 'unknown-stage' }, ctx).effects).toEqual([
      { type: 'announce', key: 'locked' },
    ]);
  });

  it('keeps a new save visible in its tab and resumes its pending opening only when Play is activated', () => {
    const save = createProfile(savedProfiles(), 1, 'New shadow', NOW);
    const restored = selectProfile(save, 0, NOW);
    const ctx = context(restored);
    const opened = reduce(title(), { type: 'levels' }, ctx);
    const preview = reduce(opened.state, { type: 'viewMapProfile', profileId: profileIdOf(1) }, ctx);
    expect(preview.state.screen).toBe('levelSelect');
    expect(preview.effects).toEqual([]);
    const started = reduce(preview.state, { type: 'chooseStage', stageId: FIRST }, ctx);
    expect(started.state).toMatchObject({
      screen: 'levelSelect',
      cover: { to: { kind: 'pages', storySet: 'opening' } },
    });
    expect(started.effects).toEqual([{ type: 'selectProfile', profileId: 'slot-1' }, { type: 'persistSave' }]);
    expect(restored.activeSlot).toBe(0);
  });
});
