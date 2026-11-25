import { describe, expect, it } from 'vitest';
import { FLOW } from '../src/config.js';
import { createFlowState, isSimulationRunning, reduce, stateTicks } from '../src/app/flow.js';
import { applySaveEffect, profileFlowContext, profileIdOf } from '../src/app/save-effects.js';
import {
  PROFILE_FLAGS,
  createProfile,
  getActiveProfile,
  getFlag,
  isOpeningPending,
  recordStageComplete,
  selectProfile,
  setLastStage,
} from '../src/game/progress.js';
import { createDefaultSave } from '../src/save/schema.js';

const NOW = '2026-11-24T12:00:00.000Z';
const ORDER = Object.freeze(['cave', 'garden', 'summit']);
const PAGES = FLOW.openingPages.pages;
/** A covered handoff: the frame that starts drawing the closing curtain, then the frame after it finished closing. */
const COVERED = [
  { type: 'tick', seconds: 0 },
  { type: 'tick', seconds: FLOW.curtainCloseSeconds },
];
const STAGE_EFFECTS = ['startStage', 'restartStage'];

const context = (save, overrides = {}) => ({
  order: ORDER,
  finalStageId: 'summit',
  ...profileFlowContext(save, ORDER),
  ...overrides,
});
const types = (effects) => effects.map((effect) => effect.type);
const screen = (name, patch = {}) => ({ ...createFlowState(), screen: name, ...patch });

/** Runs events through the reducer, feeding every save effect into the save so the context follows it. */
function play(state, save, events, overrides = {}) {
  let current = { state, save, effects: [] };
  for (const event of events) {
    const result = reduce(current.state, event, context(current.save, overrides));
    let next = current.save;
    for (const effect of result.effects) next = applySaveEffect(next, effect, NOW);
    current = { state: result.state, save: next, effects: [...current.effects, ...result.effects] };
  }
  return current;
}

const confirms = (count) => Array.from({ length: count }, () => ({ type: 'confirm' }));
const newGame = () => play(screen('profileCreate'), createDefaultSave(NOW), [{ type: 'submitName', name: 'Ana' }]);

describe('opening story: new game', () => {
  it('returns to earlier opening pages without persisting, resuming, or going before page one', () => {
    const created = newGame();
    const first = play(created.state, created.save, COVERED);
    expect(reduce(first.state, { type: 'previousPage' }, context(first.save)).state).toBe(first.state);
    const later = play(first.state, first.save, confirms(3));
    const previous = play(later.state, later.save, [{ type: 'previousPage' }, { type: 'previousPage' }]);
    expect(previous.state).toMatchObject({ screen: 'storyPages', storySet: 'opening', storyPage: 1, cover: null });
    expect(previous.effects).toEqual([]);
    expect(previous.save).toBe(first.save);
    expect(isSimulationRunning(previous.state)).toBe(false);
    expect(stateTicks(previous.state)).toBe(false);
    expect(getFlag(getActiveProfile(previous.save), PROFILE_FLAGS.openingSeen)).toBe(false);
  });

  it('requires final confirmation again after returning from the last page and ignores reversal during cover', () => {
    const created = newGame();
    const last = play(created.state, created.save, [...COVERED, ...confirms(PAGES - 1)]);
    const previous = play(last.state, last.save, [{ type: 'previousPage' }]);
    expect(previous.state.storyPage).toBe(PAGES - 2);
    expect(previous.effects).toEqual([]);
    expect(getFlag(getActiveProfile(previous.save), PROFILE_FLAGS.openingSeen)).toBe(false);
    const confirmed = play(previous.state, previous.save, confirms(2));
    expect(types(confirmed.effects)).toEqual(['markOpeningSeen', 'persistSave']);
    expect(confirmed.state.cover.to).toEqual({ kind: 'stage', stageId: 'cave' });
    expect(reduce(confirmed.state, { type: 'previousPage' }, context(confirmed.save)).state).toBe(confirmed.state);
  });

  it.each(['chapterInterlude', 'ending'])('does not add reverse-page navigation to %s', (storySet) => {
    const state = screen('storyPages', { storySet, storyPage: 2 });
    const result = reduce(state, { type: 'previousPage' }, context(createDefaultSave(NOW)));
    expect(result.state).toBe(state);
    expect(result.effects).toEqual([]);
  });

  it('saves the new profile, covers the creation screen, and mounts page one only behind the curtain', () => {
    const created = newGame();
    expect(types(created.effects)).toEqual(['createProfile', 'persistSave']);
    expect(created.state).toMatchObject({ screen: 'profileCreate', cover: { elapsed: 0, to: { kind: 'pages' } } });
    expect(stateTicks(created.state)).toBe(true);
    expect(isOpeningPending(getActiveProfile(created.save))).toBe(true);
    // The first frame only starts drawing the closing curtain; its seconds never count, so a long frame cannot cut
    // the cover short. Then a partial curtain keeps the creation screen.
    const started = play(created.state, created.save, [{ type: 'tick', seconds: 5 }]);
    expect(started.state).toMatchObject({ screen: 'profileCreate', cover: { started: true, elapsed: 0 } });
    const half = play(started.state, started.save, [{ type: 'tick', seconds: FLOW.curtainCloseSeconds / 2 }]);
    expect(half.state.screen).toBe('profileCreate');
    const pages = play(half.state, half.save, [{ type: 'tick', seconds: FLOW.curtainCloseSeconds / 2 }]);
    expect(pages.state).toMatchObject({ screen: 'storyPages', storySet: 'opening', storyPage: 0, cover: null });
    expect(types(pages.effects)).toEqual([]);
    expect(isSimulationRunning(pages.state)).toBe(false);
    expect(stateTicks(pages.state)).toBe(false);
  });

  it('turns one page per confirmation, ignores everything else, and loads the first stage only after the last', () => {
    let run = play(newGame().state, newGame().save, [...COVERED]);
    for (let page = 0; page < PAGES - 1; page++) {
      for (const event of [
        { type: 'tick', seconds: 1e6 },
        { type: 'skip' },
        { type: 'pause' },
        { type: 'restart' },
        { type: 'hint' },
        { type: 'stageCompleted', stageId: 'cave' },
        { type: 'stageReady', stageId: 'cave' },
      ]) {
        expect(reduce(run.state, event, context(run.save)).state).toBe(run.state);
      }
      run = play(run.state, run.save, confirms(1));
      expect(run.state).toMatchObject({ screen: 'storyPages', storySet: 'opening', storyPage: page + 1 });
      expect(types(run.effects)).toEqual([]);
      run = { ...run, effects: [] };
    }
    expect(getFlag(getActiveProfile(run.save), PROFILE_FLAGS.openingSeen)).toBe(false);
    const last = play(run.state, run.save, confirms(1));
    // The flag is saved by the explicit last confirmation; the curtain then closes over the page.
    expect(types(last.effects)).toEqual(['markOpeningSeen', 'persistSave']);
    expect(last.state).toMatchObject({ screen: 'storyPages', cover: { to: { kind: 'stage', stageId: 'cave' } } });
    expect(getFlag(getActiveProfile(last.save), PROFILE_FLAGS.openingSeen)).toBe(true);
    // Further confirmations while the curtain closes never leak into the stage.
    expect(reduce(last.state, { type: 'confirm' }, context(last.save)).state).toBe(last.state);
    const loading = play(last.state, last.save, [...COVERED]);
    expect(loading.state).toMatchObject({ screen: 'transition', stageId: 'cave', afterLoad: null });
    expect(loading.effects).toEqual([{ type: 'startStage', stageId: 'cave', immune: false }]);
    const playing = play(loading.state, loading.save, [
      { type: 'stageReady', stageId: 'cave' },
      { type: 'tick', seconds: FLOW.transitionSeconds },
    ]);
    expect(playing.state.screen).toBe('playing');
    // Entering gameplay clears held input and the fixed-step timing.
    expect(types(playing.effects)).toEqual(['clearInput', 'resetFrameTiming']);
    expect(isOpeningPending(getActiveProfile(playing.save))).toBe(false);
  });

  it('never completes a cover in the event that starts it, even with an instant (reduced-motion) curtain', () => {
    const created = play(screen('profileCreate'), createDefaultSave(NOW), [{ type: 'submitName', name: '' }], {
      coverSeconds: 0,
    });
    expect(created.state.screen).toBe('profileCreate');
    // The first frame draws the closed curtain; the next one mounts the page behind it.
    const drawn = play(created.state, created.save, [{ type: 'tick', seconds: 0 }], { coverSeconds: 0 });
    expect(drawn.state.screen).toBe('profileCreate');
    expect(play(drawn.state, drawn.save, [{ type: 'tick', seconds: 0 }], { coverSeconds: 0 }).state.screen).toBe(
      'storyPages',
    );
  });
});

describe('opening story: interrupted first viewing', () => {
  it('restarts from page one on the next normal entry, from the castle map and from profile selection', () => {
    const pages = play(newGame().state, newGame().save, [...COVERED, ...confirms(3)]);
    expect(pages.state.storyPage).toBe(3);
    const left = play(pages.state, pages.save, [{ type: 'back' }]);
    expect(left.state).toMatchObject({ screen: 'storyPages', cover: { to: { kind: 'title' } } });
    const title = play(left.state, left.save, [...COVERED]);
    expect(title.state.screen).toBe('title');
    expect(types([...left.effects, ...title.effects])).not.toContain('markOpeningSeen');
    expect(isOpeningPending(getActiveProfile(title.save))).toBe(true);
    const fromMap = play(title.state, title.save, [{ type: 'levels' }, ...COVERED]);
    expect(fromMap.state).toMatchObject({ screen: 'storyPages', storySet: 'opening', storyPage: 0 });
    expect(types(fromMap.effects)).toEqual([]);
    const selected = play(screen('profiles'), title.save, [
      { type: 'selectProfile', profileId: profileIdOf(0) },
      ...COVERED,
    ]);
    expect(types(selected.effects)).toEqual(['selectProfile', 'persistSave']);
    expect(selected.state).toMatchObject({ screen: 'storyPages', storySet: 'opening', storyPage: 0 });
  });

  it('keeps profiles independent', () => {
    // Slot 0 finished its opening; slot 1 is new and active.
    let save = applySaveEffect(createProfile(createDefaultSave(NOW), 0, 'Ana', NOW), { type: 'markOpeningSeen' }, NOW);
    save = createProfile(save, 1, 'Bia', NOW);
    const ctx = context(save);
    expect(ctx.openingPending).toBe(true);
    expect(ctx.isOpeningPendingFor(profileIdOf(0))).toBe(false);
    expect(ctx.isOpeningPendingFor(profileIdOf(1))).toBe(true);
    const chosen = play(screen('profiles'), save, [{ type: 'selectProfile', profileId: profileIdOf(0) }]);
    expect(chosen.state.screen).toBe('levelSelect');
    expect(getFlag(chosen.save.slots[1], PROFILE_FLAGS.openingSeen)).toBe(false);
  });
});

describe('opening story: when it never appears', () => {
  it('is pending only for a profile that never entered a stage, so older saves need no migration', () => {
    const fresh = createProfile(createDefaultSave(NOW), 0, 'Ana', NOW);
    expect(isOpeningPending(getActiveProfile(fresh))).toBe(true);
    expect(isOpeningPending(getActiveProfile(setLastStage(fresh, 'cave', NOW)))).toBe(false);
    expect(isOpeningPending(getActiveProfile(recordStageComplete(fresh, 'garden', NOW)))).toBe(false);
    const seen = applySaveEffect(fresh, { type: 'markOpeningSeen' }, NOW);
    expect(getActiveProfile(seen).flags).toEqual({ [PROFILE_FLAGS.openingSeen]: true });
    expect(isOpeningPending(getActiveProfile(seen))).toBe(false);
    expect(isOpeningPending(null)).toBe(false);
    expect(context(createDefaultSave(NOW)).openingPending).toBe(false);
  });

  it('never opens for replays of the first stage, R, death, development previews, or a profile-less game', () => {
    const save = createProfile(createDefaultSave(NOW), 0, 'Ana', NOW);
    // Replaying the first stage from the castle map loads it directly, even with the opening still pending.
    const replay = play(screen('levelSelect'), save, [{ type: 'chooseStage', stageId: 'cave' }], {
      isUnlocked: () => true,
    });
    expect(replay.state).toMatchObject({ screen: 'transition', stageId: 'cave' });
    // A development preview enters its stage directly.
    const preview = play(createFlowState(), save, [
      { type: 'booted', webgl: true, directStageId: 'cave' },
      { type: 'activate' },
    ]);
    expect(preview.state).toMatchObject({ screen: 'transition', stageId: 'cave' });
    // R and pause Restart stay in gameplay; deaths never reach the flow.
    const playing = screen('playing', { stageId: 'cave', stageReady: true });
    const restarted = play(playing, save, [{ type: 'pause' }, { type: 'restart' }]);
    expect(restarted.state.screen).toBe('playing');
    for (const run of [replay, preview, restarted]) {
      expect(run.state.storySet).toBeNull();
      expect(types(run.effects)).not.toContain('markOpeningSeen');
    }
    // Completing the first stage goes to the victory card and the next stage, never the opening.
    const cleared = play(playing, save, [{ type: 'stageCompleted', stageId: 'cave' }, ...confirms(1)]);
    expect(cleared.state).toMatchObject({ screen: 'transition', stageId: 'garden' });
    expect(types(cleared.effects).filter((type) => STAGE_EFFECTS.includes(type))).toEqual(['startStage']);
  });

  it('stays distinct from the interlude and ending flags', () => {
    const save = createProfile(createDefaultSave(NOW), 0, 'Ana', NOW);
    for (const type of ['markChapterInterludeSeen', 'markFinalPagesSeen', 'markReunionSeen', 'markCampaignComplete']) {
      expect(getFlag(getActiveProfile(applySaveEffect(save, { type }, NOW)), PROFILE_FLAGS.openingSeen), type).toBe(
        false,
      );
    }
    const other = selectProfile(createProfile(save, 2, 'Cy', NOW), 0, NOW);
    expect(getFlag(applySaveEffect(other, { type: 'markOpeningSeen' }, NOW).slots[2], PROFILE_FLAGS.openingSeen)).toBe(
      false,
    );
  });
});
