import { describe, expect, it } from 'vitest';
import { FLOW, SIM } from '../src/config.js';
import { createFlowState, isSimulationRunning, reduce } from '../src/app/flow.js';
import { applySaveEffect, endingResumeOf, profileFlowContext, profileIdOf } from '../src/app/save-effects.js';
import { beginImmunityLap, createEndingSession, endingResumeHour } from '../src/game/ending.js';
import { hourToClockStep } from '../src/time/clock.js';
import { stepSession } from '../src/game/session.js';
import { levelRegistry } from '../src/level/registry.js';
import {
  PROFILE_FLAGS,
  createProfile,
  getActiveProfile,
  getFlag,
  recordStageComplete,
  selectProfile,
} from '../src/game/progress.js';
import { createDefaultSave } from '../src/save/schema.js';
import { loadRegisteredLevel, replaySolution } from './helpers/level-harness.js';

const NOW = '2026-11-24T12:00:00.000Z';
const ORDER = levelRegistry.order;
const FINAL = levelRegistry.plannedOrder.at(-1);
const PAGES = FLOW.endingPages.pages;
const ENDING_EFFECTS = [
  'markCampaignComplete',
  'markReunionSeen',
  'markFinalPagesSeen',
  'playReunion',
  'beginImmunityLap',
];
const STILL = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false, interact: false };

const context = (save) => ({ order: ORDER, finalStageId: FINAL, ...profileFlowContext(save, ORDER) });
const types = (effects) => effects.map((effect) => effect.type);
const fresh = () => createProfile(createDefaultSave(NOW), 0, 'Ana', NOW);
const apply = (save, ...effects) => effects.reduce((next, type) => applySaveEffect(next, { type }, NOW), save);
/** A profile that cleared the final stage: completion plus the campaign flags, as the completion effects write them. */
const cleared = (save = fresh()) => apply(recordStageComplete(save, FINAL, NOW), 'markCampaignComplete');

/** Runs events through the reducer, feeding every save effect into the save so the context follows it. */
function play(state, save, events) {
  let current = { state, save, effects: [] };
  for (const event of events) {
    const result = reduce(current.state, event, context(current.save));
    let next = current.save;
    for (const effect of result.effects) next = applySaveEffect(next, effect, NOW);
    current = { state: result.state, save: next, effects: [...current.effects, ...result.effects] };
  }
  return current;
}
const playing = (stageId) => ({ ...createFlowState(), screen: 'playing', stageId, stageReady: true });
const confirms = (count) => Array.from({ length: count }, () => ({ type: 'confirm' }));
/** A covered handoff: the frame that starts drawing the closing curtain, then the frame after it finished closing. */
const COVERED = [
  { type: 'tick', seconds: 0 },
  { type: 'tick', seconds: FLOW.curtainCloseSeconds },
];
const loaded = (stageId) => [
  { type: 'stageReady', stageId },
  { type: 'tick', seconds: FLOW.transitionSeconds },
];

describe('official ending: campaign mapping', () => {
  it('lets the four illustrated ending pages go backward without saving or starting the shared jump', () => {
    expect(PAGES).toBe(4);
    const save = apply(cleared(), 'markReunionSeen');
    let state = {
      ...createFlowState(),
      screen: 'storyPages',
      storySet: 'ending',
      storyPage: PAGES - 1,
      stageId: FINAL,
    };
    for (let page = PAGES - 2; page >= 0; page--) {
      const result = reduce(state, { type: 'previousPage' }, context(save));
      expect(result.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: page });
      expect(result.effects).toEqual([]);
      expect(isSimulationRunning(result.state)).toBe(false);
      state = result.state;
    }
    expect(reduce(state, { type: 'previousPage' }, context(save)).state).toBe(state);
    expect(endingResumeOf(getActiveProfile(save))).toBe('pages');
    const almost = play(state, save, confirms(PAGES - 1));
    expect(getFlag(getActiveProfile(almost.save), PROFILE_FLAGS.finalPagesSeen)).toBe(false);
    const last = play(almost.state, almost.save, confirms(1));
    expect(types(last.effects)).toEqual(['markFinalPagesSeen', 'persistSave']);
    expect(last.state.cover.to.kind).toBe('summitDeparture');
    expect(reduce(last.state, { type: 'previousPage' }, context(last.save)).state).toBe(last.state);
    const departure = play(last.state, last.save, COVERED);
    expect(departure.state.screen).toBe('summitDeparture');
    expect(types(departure.effects)).toEqual([]);
  });

  it('maps crown-keep as the only final stage, last in the campaign order, and the only one with ending data', () => {
    expect(FINAL).toBe('crown-keep');
    expect(ORDER.at(-1)).toBe(FINAL);
    for (const id of ORDER) expect(Boolean(levelRegistry.getLevel(id).ending)).toBe(id === FINAL);
  });

  it('never opens or flags the ending from any other stage or the Chapter 1 interlude', () => {
    for (const stageId of ORDER.filter((id) => id !== FINAL)) {
      const events = [{ type: 'stageCompleted', stageId }, ...confirms(1), ...COVERED];
      if (stageId === FLOW.chapterInterlude.stageId) events.push(...confirms(FLOW.chapterInterlude.pages), ...COVERED);
      const run = play(playing(stageId), fresh(), events);
      for (const type of ENDING_EFFECTS) expect(types(run.effects), stageId).not.toContain(type);
      expect(endingResumeOf(getActiveProfile(run.save)), stageId).toBeNull();
      expect(run.state.screen, stageId).not.toMatch(/reunion|immunityLap|credits/);
    }
  });
});

describe('official ending: first viewing', () => {
  it('covers the confirmed final victory before starting the summit reunion, including reduced motion', () => {
    const save = cleared();
    const victory = { ...playing(FINAL), screen: 'victory' };
    for (const coverSeconds of [0, FLOW.curtainCloseSeconds]) {
      const ctx = { ...context(save), coverSeconds };
      const covered = reduce(victory, { type: 'confirm' }, ctx);
      expect(covered.state).toMatchObject({ screen: 'victory', cover: { to: { kind: 'reunion' } } });
      expect(covered.effects).toEqual([]);
      expect(isSimulationRunning(covered.state)).toBe(false);
      for (const type of ['confirm', 'skip', 'restart', 'pause', 'back']) {
        expect(reduce(covered.state, { type }, ctx).state).toBe(covered.state);
      }
      // Even an instant curtain must draw one closed frame before the set changes.
      const drawn = reduce(covered.state, { type: 'tick', seconds: 1000 }, ctx);
      expect(drawn.state.screen).toBe('victory');
      expect(drawn.effects).toEqual([]);
      const entered = reduce(drawn.state, { type: 'tick', seconds: coverSeconds }, ctx);
      expect(entered.state).toMatchObject({ screen: 'reunion', elapsed: 0, cover: null });
      expect(entered.effects).toEqual([{ type: 'playReunion', stageId: FINAL }]);
      expect(reduce(entered.state, { type: 'confirm' }, ctx).effects).toEqual([]);
      expect(endingResumeOf(getActiveProfile(save))).toBe('reunion');
    }
  });

  it('saves before the victory card and reaches the shared jump only through the reunion and four confirmed pages', () => {
    const done = play(playing(FINAL), fresh(), [{ type: 'stageCompleted', stageId: FINAL }]);
    expect(done.state.screen).toBe('victory');
    expect(types(done.effects).slice(0, 3)).toEqual(['recordCompletion', 'markCampaignComplete', 'persistSave']);
    const profile = getActiveProfile(done.save);
    expect(profile.stages[FINAL].completed).toBe(true);
    expect(getFlag(profile, PROFILE_FLAGS.campaignComplete)).toBe(true);
    expect(getFlag(profile, PROFILE_FLAGS.endingSeen)).toBe(true);
    expect(getFlag(profile, PROFILE_FLAGS.reunionSeen)).toBe(false);
    expect(getFlag(profile, PROFILE_FLAGS.finalPagesSeen)).toBe(false);
    expect(endingResumeOf(profile)).toBe('reunion');

    const reunion = play(done.state, done.save, [...confirms(1), ...COVERED]);
    expect(reunion.state.screen).toBe('reunion');
    expect(types(reunion.effects)).toEqual(['playReunion']);
    const pages = play(reunion.state, reunion.save, [{ type: 'tick', seconds: FLOW.reunionSeconds }, ...COVERED]);
    expect(pages.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: 0 });
    expect(getFlag(getActiveProfile(pages.save), PROFILE_FLAGS.reunionSeen)).toBe(true);
    expect(endingResumeOf(getActiveProfile(pages.save))).toBe('pages');

    // Timers, skips, pause, restart, interact-style events, and held repeats never turn a page.
    for (const event of [
      { type: 'tick', seconds: 1e6 },
      { type: 'skip' },
      { type: 'pause' },
      { type: 'restart' },
      { type: 'stageCompleted', stageId: FINAL },
    ]) {
      expect(reduce(pages.state, event, context(pages.save)).state).toBe(pages.state);
    }
    const almost = play(pages.state, pages.save, confirms(PAGES - 1));
    expect(almost.state).toMatchObject({ screen: 'storyPages', storyPage: PAGES - 1 });
    expect(types(almost.effects)).toEqual([]);
    expect(getFlag(getActiveProfile(almost.save), PROFILE_FLAGS.finalPagesSeen)).toBe(false);
    const last = play(almost.state, almost.save, confirms(1));
    // The curtain closes over the last page; the jump starts only once it covers the screen.
    expect(last.state).toMatchObject({ screen: 'storyPages', cover: { to: { kind: 'summitDeparture' } } });
    expect(isSimulationRunning(last.state)).toBe(false);
    const departure = play(last.state, last.save, COVERED);
    expect(departure.state).toMatchObject({ screen: 'summitDeparture', stageId: FINAL });
    expect(types([...last.effects, ...departure.effects])).toEqual(['markFinalPagesSeen', 'persistSave']);
    expect(isSimulationRunning(departure.state)).toBe(false);
    expect(endingResumeOf(getActiveProfile(departure.save))).toBeNull();
  });

  it('freezes gameplay through the shared jump and covers the tower before credits, including reduced motion', () => {
    const save = apply(cleared(), 'markReunionSeen', 'markFinalPagesSeen');
    for (const seconds of [FLOW.summitDepartureSeconds, 0]) {
      const ctx = {
        ...context(save),
        summitDepartureSeconds: seconds,
        coverSeconds: seconds === 0 ? 0 : FLOW.curtainCloseSeconds,
      };
      const departure = { ...playing(FINAL), screen: 'summitDeparture', elapsed: 0 };
      expect(isSimulationRunning(departure)).toBe(false);
      for (const type of ['confirm', 'back', 'skip', 'restart', 'pause', 'hint', 'previousPage', 'stageCompleted']) {
        expect(reduce(departure, { type, stageId: FINAL }, ctx)).toEqual({ state: departure, effects: [] });
      }
      const covering = reduce(departure, { type: 'tick', seconds }, ctx);
      expect(covering.state).toMatchObject({ screen: 'summitDeparture', cover: { to: { kind: 'credits' } } });
      expect(covering.effects).toEqual([]);
      const drawn = reduce(covering.state, { type: 'tick', seconds: 1000 }, ctx);
      expect(drawn.state.screen).toBe('summitDeparture');
      const credits = reduce(drawn.state, { type: 'tick', seconds: ctx.coverSeconds }, ctx);
      expect(credits.state).toMatchObject({ screen: 'credits', cover: null });
      expect(credits.effects).toEqual([]);
      expect(endingResumeOf(getActiveProfile(save))).toBeNull();
    }
  });

  it('keeps the flags distinct: no other flag sets finalPagesSeen and it sets nothing else', () => {
    const base = fresh();
    for (const type of ['markCampaignComplete', 'markReunionSeen', 'markChapterInterludeSeen']) {
      expect(getFlag(getActiveProfile(apply(base, type)), PROFILE_FLAGS.finalPagesSeen), type).toBe(false);
    }
    const flags = getActiveProfile(apply(base, 'markFinalPagesSeen')).flags;
    expect(flags).toEqual({ [PROFILE_FLAGS.finalPagesSeen]: true });
  });

  it('works without a profile: the same screens, no save effects', () => {
    const save = createDefaultSave(NOW);
    const run = play(playing(FINAL), save, [
      { type: 'stageCompleted', stageId: FINAL },
      ...confirms(1),
      ...COVERED,
      { type: 'tick', seconds: FLOW.reunionSeconds },
      ...COVERED,
      ...confirms(PAGES),
      ...COVERED,
    ]);
    expect(run.state.screen).toBe('summitDeparture');
    expect(types(run.effects)).toEqual(['clearInput', 'resetFrameTiming', 'announce', 'playReunion']);
    expect(run.save).toBe(save);
  });

  it('runs the ending again on a replay, with the already watched reunion skippable into the pages', () => {
    const seen = apply(cleared(), 'markReunionSeen', 'markFinalPagesSeen');
    expect(endingResumeOf(getActiveProfile(seen))).toBeNull();
    const reunion = play(playing(FINAL), seen, [
      { type: 'stageCompleted', stageId: FINAL },
      ...confirms(1),
      ...COVERED,
    ]);
    expect(reunion.state.screen).toBe('reunion');
    const skipped = play(reunion.state, reunion.save, [{ type: 'skip' }, ...COVERED]);
    expect(skipped.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: 0 });
    expect(types(skipped.effects)).toEqual([]);
    expect(play(skipped.state, skipped.save, [...confirms(PAGES), ...COVERED]).state.screen).toBe('summitDeparture');
  });
});

describe('official ending: interrupted first viewing', () => {
  const title = { ...createFlowState(), screen: 'title' };

  it('resumes the reunion from the castle map when it was never fully watched, without replaying the stage', () => {
    const run = play(title, cleared(), [{ type: 'levels' }]);
    expect(run.state).toMatchObject({ screen: 'transition', stageId: FINAL, afterLoad: 'reunion' });
    expect(run.effects).toEqual([{ type: 'startStage', stageId: FINAL, immune: false, ending: true }]);
    const reunion = play(run.state, run.save, loaded(FINAL));
    expect(reunion.state).toMatchObject({ screen: 'reunion', stageId: FINAL, afterLoad: null, elapsed: 0 });
    expect(types(reunion.effects)).toEqual(['playReunion']);
    // Skipping is still refused: the reunion was never watched.
    expect(reduce(reunion.state, { type: 'skip' }, context(reunion.save)).state).toBe(reunion.state);
  });

  it('resumes the pages from page one after a watched reunion, through profile selection too', () => {
    const save = apply(cleared(), 'markReunionSeen');
    const fromMap = play(title, save, [{ type: 'levels' }, ...loaded(FINAL)]);
    expect(fromMap.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: 0, stageId: FINAL });
    expect(types(fromMap.effects)).toEqual(['startStage']);
    const left = play(fromMap.state, fromMap.save, [...confirms(3), { type: 'back' }, ...COVERED]);
    expect(left.state).toMatchObject({ screen: 'title', stageId: null });
    expect(endingResumeOf(getActiveProfile(left.save))).toBe('pages');
    const profiles = { ...left.state, screen: 'profiles' };
    const selected = play(profiles, left.save, [{ type: 'selectProfile', profileId: profileIdOf(0) }]);
    expect(types(selected.effects)).toEqual(['selectProfile', 'persistSave', 'startStage']);
    expect(selected.state).toMatchObject({ screen: 'transition', afterLoad: 'endingPages' });
    const again = play(selected.state, selected.save, loaded(FINAL));
    expect(again.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: 0 });
  });

  it('keeps every profile independent', () => {
    // Slot 0 has a pending ending; slot 1 is active and has none.
    // Slot 1 already left the cave: its opening story is done.
    const save = apply(selectProfile(createProfile(cleared(), 1, 'Bia', NOW), 1, NOW), 'markOpeningSeen');
    expect(context(save).endingResume).toBeNull();
    expect(context(save).endingResumeFor(profileIdOf(0))).toBe('reunion');
    expect(context(save).endingResumeFor(profileIdOf(1))).toBeNull();
    expect(play(title, save, [{ type: 'levels' }]).state.screen).toBe('levelSelect');
    const chosen = play({ ...title, screen: 'profiles' }, save, [{ type: 'selectProfile', profileId: profileIdOf(0) }]);
    expect(chosen.state).toMatchObject({ screen: 'transition', afterLoad: 'reunion' });
    // Finishing slot 0's pages leaves slot 1 untouched.
    const finished = apply(chosen.save, 'markReunionSeen', 'markFinalPagesSeen');
    expect(getFlag(finished.slots[1], PROFILE_FLAGS.finalPagesSeen)).toBe(false);
    expect(endingResumeOf(finished.slots[0])).toBeNull();
  });

  it('never resumes the ending on R, death, or pause restart', () => {
    const save = cleared();
    const state = playing(FINAL);
    for (const event of [{ type: 'restart' }, { type: 'skip' }, { type: 'confirm' }]) {
      expect(reduce(state, event, context(save)).state).toBe(state);
    }
    const paused = play(state, save, [{ type: 'pause' }, { type: 'restart' }]);
    expect(paused.state.screen).toBe('playing');
    for (const type of ENDING_EFFECTS) expect(types(paused.effects)).not.toContain(type);
  });
});

describe('official ending: resumed session', () => {
  it('resumes at the reunion point in the daylight of a real completion, and the immune lap restart still works', () => {
    const fixture = loadRegisteredLevel(FINAL);
    const { world, level } = fixture;
    const hour = endingResumeHour(level);
    expect(hour).toBe(level.solution.filter((step) => 'advanceTo' in step || 'rewindTo' in step).at(-1).advanceTo);
    const session = createEndingSession(world);
    expect(session.phase).toBe('complete');
    expect(session.rules.lethalLight).toBe(true);
    expect({ x: session.player.x, y: session.player.y }).toEqual(level.ending.lapStart);
    // Not the night of the window start: the same clock, sky, lamps, and mechanisms the real solution ends with.
    expect(session.clock.step).toBe(hourToClockStep(hour, world.time));
    expect(session.clock.step).toBeGreaterThan(0);
    expect(session.lighting.sun.isDaytime).toBe(true);
    const replay = replaySolution(fixture, { exact: true });
    expect(replay.completed).toBe(true);
    expect(session.clock.step).toBe(replay.session.clock.step);
    expect(session.lighting).toEqual(replay.session.lighting);
    expect(session.lamps).toEqual(replay.session.lamps);
    expect(session.mechanisms.states).toEqual(replay.session.mechanisms.states);
    expect(replay.session.lampLog).toEqual([]);
    // Frozen: a completed session never steps or emits events.
    expect(stepSession(session, { ...STILL, timeDirection: 1 }, SIM.stepSeconds, world)).toEqual({
      session,
      events: [],
    });
    const lap = beginImmunityLap(session, world);
    expect(lap.session.rules.lethalLight).toBe(false);
    expect(lap.session.clock).toEqual(session.clock);
    // R in the lap returns to lapStart at the window start and stays immune.
    const restarted = stepSession(lap.session, { ...STILL, restart: true }, SIM.stepSeconds, lap.world).session;
    expect({ x: restarted.player.x, y: restarted.player.y }).toEqual(level.ending.lapStart);
    expect(restarted.clock.step).toBe(0);
    expect(restarted.rules.lethalLight).toBe(false);
  });

  it('derives the resume hour from the last clock target of the solution, never from the save', () => {
    expect(
      endingResumeHour({ solution: [{ advanceTo: 8 }, { walkTo: [1, 2] }, { rewindTo: 7.5 }, { walkTo: [3, 4] }] }),
    ).toBe(7.5);
    expect(endingResumeHour({ solution: [{ walkTo: [1, 2] }] })).toBeNull();
    expect(endingResumeHour({})).toBeNull();
    expect(endingResumeHour(undefined)).toBeNull();
    const save = cleared();
    expect(JSON.stringify(save)).not.toMatch(/clock|hour|step/i);
  });
});
