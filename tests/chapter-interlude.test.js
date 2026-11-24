import { describe, expect, it } from 'vitest';
import { FLOW } from '../src/config.js';
import { createFlowState, isSimulationRunning, reduce } from '../src/app/flow.js';
import { applySaveEffect, profileFlowContext, profileIdOf } from '../src/app/save-effects.js';
import { PROFILE_FLAGS, createProfile, getActiveProfile, getFlag, recordStageComplete } from '../src/game/progress.js';
import { createDefaultSave } from '../src/save/schema.js';

const NOW = '2026-11-23T12:00:00.000Z';
const CHAPTER_END = FLOW.chapterInterlude.stageId;
const PAGES = FLOW.chapterInterlude.pages;
const ORDER = Object.freeze(['before', CHAPTER_END]);

const context = (save, order = ORDER) => ({ order, finalStageId: 'summit', ...profileFlowContext(save, order) });
const saved = (complete = true) => {
  const save = createProfile(createDefaultSave(NOW), 0, 'Ana', NOW);
  return complete ? recordStageComplete(save, CHAPTER_END, NOW) : save;
};
const onScreen = (screen, patch = {}) => ({ ...createFlowState(), screen, stageId: CHAPTER_END, ...patch });
const types = (result) => result.effects.map((effect) => effect.type);

function turnPages(state, ctx) {
  let current = state;
  for (let page = 0; page < PAGES - 1; page++) current = reduce(current, { type: 'confirm' }, ctx).state;
  return current;
}

describe('Chapter 1 interlude', () => {
  it('opens after the finale victory is confirmed and never for another stage', () => {
    const ctx = context(saved());
    const result = reduce(onScreen('victory'), { type: 'confirm' }, ctx);
    expect(result.state).toMatchObject({ screen: 'storyPages', storyPage: 0 });
    expect(isSimulationRunning(result.state)).toBe(false);
    const other = reduce(onScreen('victory', { stageId: 'before' }), { type: 'confirm' }, ctx);
    expect(other.state.screen).toBe('transition');
  });

  it('turns exactly one page per confirmation and marks it seen only on the last', () => {
    const ctx = context(saved());
    let state = onScreen('storyPages');
    for (let page = 1; page < PAGES; page++) {
      const result = reduce(state, { type: 'confirm' }, ctx);
      expect(result.state.storyPage).toBe(page);
      expect(types(result)).toEqual([]);
      state = result.state;
    }
    const last = reduce(state, { type: 'confirm' }, ctx);
    expect(types(last).slice(0, 2)).toEqual(['markChapterInterludeSeen', 'persistSave']);
  });

  it('ignores ticks, skips, and unrelated events on a page', () => {
    const ctx = context(saved());
    const state = onScreen('storyPages', { storyPage: 2 });
    for (const event of [{ type: 'tick', seconds: 100 }, { type: 'skip' }, { type: 'pause' }, { type: 'restart' }]) {
      expect(reduce(state, event, ctx).state).toBe(state);
    }
  });

  it('returns to the title when Chapter 2 has no stage, without any ending effect', () => {
    const ctx = context(saved());
    const result = reduce(turnPages(onScreen('storyPages'), ctx), { type: 'confirm' }, ctx);
    expect(result.state.screen).toBe('title');
    for (const type of ['markCampaignComplete', 'markReunionSeen', 'playReunion', 'beginImmunityLap']) {
      expect(types(result)).not.toContain(type);
    }
  });

  it('loads the next stage when Chapter 2 exists', () => {
    const ctx = context(saved(), Object.freeze([CHAPTER_END, 'moonlit-terrace']));
    const result = reduce(turnPages(onScreen('storyPages'), ctx), { type: 'confirm' }, ctx);
    expect(result.state).toMatchObject({ screen: 'transition', stageId: 'moonlit-terrace' });
    expect(types(result)).toContain('startStage');
  });

  it('keeps the first viewing pending when the player leaves early, and resumes from page one', () => {
    const save = saved();
    const ctx = context(save);
    const left = reduce(onScreen('storyPages', { storyPage: 3 }), { type: 'back' }, ctx);
    expect(left.state.screen).toBe('title');
    expect(types(left)).not.toContain('markChapterInterludeSeen');
    const fromMap = reduce(left.state, { type: 'levels' }, ctx);
    expect(fromMap.state).toMatchObject({ screen: 'storyPages', storyPage: 0 });
    const profiles = { ...left.state, screen: 'profiles' };
    const selected = reduce(profiles, { type: 'selectProfile', profileId: profileIdOf(0) }, ctx);
    expect(selected.state).toMatchObject({ screen: 'storyPages', storyPage: 0 });
  });

  it('stops being pending once seen, per profile, without touching the ending flags', () => {
    let save = saved();
    expect(context(save).interludePending).toBe(true);
    save = applySaveEffect(save, { type: 'markChapterInterludeSeen' }, NOW);
    const profile = getActiveProfile(save);
    expect(getFlag(profile, PROFILE_FLAGS.chapterInterludeSeen)).toBe(true);
    expect(getFlag(profile, PROFILE_FLAGS.campaignComplete)).toBe(false);
    expect(getFlag(profile, PROFILE_FLAGS.endingSeen)).toBe(false);
    expect(context(save).interludePending).toBe(false);
    const second = createProfile(save, 1, 'Bia', NOW);
    expect(context(second).interludePending).toBe(false);
    const secondDone = recordStageComplete(second, CHAPTER_END, NOW);
    expect(context(secondDone).interludePending).toBe(true);
    expect(context(secondDone).isInterludePendingFor(profileIdOf(0))).toBe(false);
  });

  it('is not pending before the finale is cleared', () => {
    expect(context(saved(false)).interludePending).toBe(false);
  });
});
