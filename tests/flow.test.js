import { describe, expect, it } from 'vitest';
import { FLOW } from '../src/config.js';
import {
  SCREENS,
  TIMED_SCREENS,
  createFlowState,
  isSimulationRunning,
  isTimedScreen,
  reduce,
  screenTicks,
} from '../src/app/flow.js';

const ORDER = Object.freeze(['first', 'second', 'third', 'summit']);
const SIM_EDGES = [{ type: 'clearInput' }, { type: 'resetFrameTiming' }];
/** A covered handoff: the frame that starts drawing the closing curtain, then the frame after it finished closing. */
const COVERED = [
  { type: 'tick', seconds: 0 },
  { type: 'tick', seconds: FLOW.curtainCloseSeconds },
];

function makeCtx(overrides = {}) {
  return {
    order: ORDER,
    finalStageId: 'summit',
    isUnlocked: (id) => ['first', 'second'].includes(id),
    activeProfileId: 'p1',
    profileCount: 1,
    maxProfiles: 3,
    isValidName: (name) => name.length <= 16,
    canSkipReunion: false,
    ...overrides,
  };
}

function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

/** Reduces with a deeply frozen input state, so any mutation throws. */
function step(state, event, ctx = makeCtx()) {
  return reduce(deepFreeze(state), event, ctx);
}

/** Applies events in order and returns the final result. */
function run(state, events, ctx = makeCtx()) {
  let result = { state, effects: [] };
  for (const event of events) result = step(result.state, event, ctx);
  return result;
}

const toTitle = (ctx = makeCtx()) =>
  run(createFlowState(), [{ type: 'booted', webgl: true }, { type: 'activate' }], ctx).state;

function toPlaying(stageId = 'first', ctx = makeCtx({ isUnlocked: () => true })) {
  return run(
    toTitle(ctx),
    [
      { type: 'levels' },
      { type: 'chooseStage', stageId },
      { type: 'stageReady', stageId },
      { type: 'tick', seconds: FLOW.transitionSeconds },
    ],
    ctx,
  ).state;
}

const toVictory = (stageId = 'first', ctx = makeCtx()) =>
  step(toPlaying(stageId), { type: 'stageCompleted', stageId }, ctx).state;
const toFinalVictory = (ctx = makeCtx()) =>
  step(toPlaying('summit'), { type: 'stageCompleted', stageId: 'summit' }, ctx).state;
const toReunion = (ctx = makeCtx()) => run(toFinalVictory(ctx), [{ type: 'confirm' }, ...COVERED], ctx).state;
const toEndingPages = (ctx = makeCtx()) =>
  run(toReunion(ctx), [{ type: 'tick', seconds: FLOW.reunionSeconds }, ...COVERED], ctx).state;
const toLap = (ctx = makeCtx()) =>
  run(
    toEndingPages(ctx),
    [...Array.from({ length: FLOW.endingPages.pages }, () => ({ type: 'confirm' })), ...COVERED],
    ctx,
  ).state;

describe('shadow portal departure', () => {
  it('saves immediately, freezes simulation, rejects early input, then waits indefinitely at victory', () => {
    const ctx = makeCtx({ portalExitSeconds: 1.1 });
    const completed = step(toPlaying(), { type: 'stageCompleted', stageId: 'first' }, ctx);
    expect(completed.state.screen).toBe('departing');
    expect(isSimulationRunning(completed.state)).toBe(false);
    expect(completed.effects).toEqual([
      { type: 'recordCompletion', stageId: 'first' },
      { type: 'persistSave' },
      ...SIM_EDGES,
      { type: 'announce', key: 'stageCleared' },
    ]);
    const halfway = step(completed.state, { type: 'tick', seconds: 0.55 }, ctx).state;
    for (const type of ['confirm', 'pause', 'restart', 'skip', 'back', 'stageCompleted']) {
      expect(step(halfway, { type, stageId: 'first' }, ctx).state).toBe(halfway);
    }
    expect(step(halfway, { type: 'tick', seconds: 0 }, ctx).state).toBe(halfway);
    const victory = step(halfway, { type: 'tick', seconds: 0.55 }, ctx);
    expect(victory.state.screen).toBe('victory');
    expect(victory.effects).toEqual([]);
    expect(step(victory.state, { type: 'tick', seconds: 1000 }, ctx).state).toBe(victory.state);
    expect(step(victory.state, { type: 'confirm' }, ctx).state.screen).toBe('transition');
  });

  it('finishes the final portal before the saved victory and the single reunion, including no-profile play', () => {
    for (const activeProfileId of ['p1', null]) {
      const ctx = makeCtx({ portalExitSeconds: 1.1, activeProfileId });
      const result = step(toPlaying('summit'), { type: 'stageCompleted', stageId: 'summit' }, ctx);
      expect(result.state.screen).toBe('departing');
      expect(result.effects.some((e) => e.type === 'markCampaignComplete')).toBe(activeProfileId !== null);
      const victory = step(result.state, { type: 'tick', seconds: 1.1 }, ctx).state;
      expect(victory.screen).toBe('victory');
      expect(run(victory, [{ type: 'confirm' }, ...COVERED], ctx).effects).toEqual([
        { type: 'playReunion', stageId: 'summit' },
      ]);
    }
  });
});

describe('app flow: boot and title', () => {
  it('keeps the chosen empty slot through creation and rejects an occupied or invalid slot', () => {
    const ctx = makeCtx({ isProfileSlotEmpty: (slot) => slot === 2 });
    const profiles = step(toTitle(ctx), { type: 'profiles' }, ctx).state;
    const creation = step(profiles, { type: 'newProfile', slotIndex: 2 }, ctx).state;
    expect(creation).toMatchObject({ screen: 'profileCreate', profileSlot: 2 });
    const submitted = step(creation, { type: 'submitName', name: '' }, ctx);
    expect(submitted.state).toMatchObject({ screen: 'profileCreate', cover: { to: { kind: 'pages' } } });
    expect(submitted.effects).toEqual([{ type: 'createProfile', slotIndex: 2, name: '' }, { type: 'persistSave' }]);
    expect(run(submitted.state, COVERED, ctx).state).toMatchObject({ screen: 'storyPages', profileSlot: null });
    for (const slotIndex of [0, -1, 3, 1.5, '2', null]) {
      expect(step(profiles, { type: 'newProfile', slotIndex }, ctx).state).toBe(profiles);
    }
    expect(step(creation, { type: 'submitName', name: '' }, makeCtx({ isProfileSlotEmpty: () => false }))).toEqual({
      state: creation,
      effects: [],
    });
    const back = step(creation, { type: 'back' }, ctx).state;
    expect(back.profileSlot).toBe(null);
    expect(step(back, { type: 'newProfile' }, ctx).state.profileSlot).toBe(null);
  });

  it('starts in boot with simulation stopped', () => {
    const state = createFlowState();
    expect(state.screen).toBe('boot');
    expect(state.boot).toEqual({ ready: false, activated: false, directStageId: null });
    expect(isSimulationRunning(state)).toBe(false);
  });

  it('goes to fatal when booted without WebGL and ignores every later event', () => {
    const { state, effects } = step(createFlowState(), { type: 'booted', webgl: false });
    expect(state.screen).toBe('fatal');
    expect(state.fatalReason).toBe('webgl');
    expect(effects).toEqual([]);
    for (const event of [{ type: 'activate' }, { type: 'booted', webgl: true }, { type: 'tick', seconds: 1 }]) {
      const after = step(state, event);
      expect(after.state).toBe(state);
      expect(after.effects).toEqual([]);
    }
  });

  it('waits for both booted and activate before showing the title, in either order', () => {
    for (const events of [
      [{ type: 'booted', webgl: true }, { type: 'activate' }],
      [{ type: 'activate' }, { type: 'booted', webgl: true }],
    ]) {
      const first = step(createFlowState(), events[0]);
      expect(first.state.screen).toBe('boot');
      const repeated = step(first.state, events[0]);
      expect(repeated.state).toBe(first.state);
      const second = step(first.state, events[1]);
      expect(second.state.screen).toBe('title');
      expect(second.state.boot).toEqual({ ready: true, activated: true, directStageId: null });
      expect(second.effects).toEqual([]);
    }
  });

  it('launches a direct stage through the transition without an unlock check', () => {
    const ctx = makeCtx({ isUnlocked: () => false, activeProfileId: null, profileCount: 0 });
    const { state, effects } = run(
      createFlowState(),
      [{ type: 'booted', webgl: true, directStageId: 'third' }, { type: 'activate' }],
      ctx,
    );
    expect(state.screen).toBe('transition');
    expect(state.stageId).toBe('third');
    expect(state.stageReady).toBe(false);
    expect(effects).toEqual([{ type: 'startStage', stageId: 'third', immune: false }]);
  });

  it('sends play to the profile slots when profiles exist and to profile creation when none exist', () => {
    expect(step(toTitle(), { type: 'play' }).state.screen).toBe('profiles');
    const empty = makeCtx({ activeProfileId: null, profileCount: 0 });
    expect(step(toTitle(empty), { type: 'play' }, empty).state.screen).toBe('profileCreate');
  });

  it('opens the castle map from the title only with an active profile', () => {
    const opened = step(toTitle(), { type: 'levels' });
    expect(opened.state.screen).toBe('levelSelect');
    expect(opened.state.returnTo).toBe('title');
    const noActive = makeCtx({ activeProfileId: null, profileCount: 2 });
    expect(step(toTitle(noActive), { type: 'levels' }, noActive).state.screen).toBe('profiles');
    const none = makeCtx({ activeProfileId: null, profileCount: 0 });
    expect(step(toTitle(none), { type: 'levels' }, none).state.screen).toBe('profileCreate');
  });

  it('opens options and credits from the title with the title as return target', () => {
    const options = step(toTitle(), { type: 'options' });
    expect(options.state).toMatchObject({ screen: 'options', returnTo: 'title' });
    expect(step(options.state, { type: 'back' }).state.screen).toBe('title');
    const credits = step(toTitle(), { type: 'credits' });
    expect(credits.state.screen).toBe('credits');
    const back = step(credits.state, { type: 'back' });
    expect(back.state.screen).toBe('title');
    expect(back.effects).toEqual([]);
    const title = toTitle();
    for (const type of ['back', 'pause']) expect(step(title, { type }).state).toBe(title);
  });
});

describe('app flow: profiles', () => {
  const profiles = () => step(toTitle(), { type: 'play' }).state;

  it('selecting a profile opens the castle map and persists the save', () => {
    const { state, effects } = step(profiles(), { type: 'selectProfile', profileId: 'p2' });
    expect(state).toMatchObject({ screen: 'levelSelect', returnTo: 'title' });
    expect(effects).toEqual([{ type: 'selectProfile', profileId: 'p2' }, { type: 'persistSave' }]);
  });

  it('refuses a new profile when all slots are used', () => {
    const full = makeCtx({ profileCount: 3 });
    const state = profiles();
    const result = step(state, { type: 'newProfile' }, full);
    expect(result.state).toBe(state);
    expect(result.effects).toEqual([{ type: 'announce', key: 'profilesFull' }]);
    expect(step(state, { type: 'newProfile' }).state.screen).toBe('profileCreate');
  });

  it('asks for confirmation before deleting a profile and deletes only on yes', () => {
    const asked = step(profiles(), { type: 'deleteProfile', profileId: 'p1' });
    expect(asked.state.screen).toBe('profiles');
    expect(asked.state.confirm).toEqual({ kind: 'deleteProfile', profileId: 'p1' });
    expect(asked.effects).toEqual([]);
    const blocked = step(asked.state, { type: 'selectProfile', profileId: 'p1' });
    expect(blocked.state).toBe(asked.state);
    const yes = step(asked.state, { type: 'confirmYes' });
    expect(yes.state.screen).toBe('profiles');
    expect(yes.state.confirm).toBeNull();
    expect(yes.effects).toEqual([{ type: 'deleteProfile', profileId: 'p1' }, { type: 'persistSave' }]);
    const idle = profiles();
    expect(step(idle, { type: 'confirmYes' }).state).toBe(idle);
  });

  it('cancels the delete confirmation with no or back', () => {
    const asked = step(profiles(), { type: 'deleteProfile', profileId: 'p1' }).state;
    for (const type of ['confirmNo', 'back']) {
      const { state, effects } = step(asked, { type });
      expect(state.screen).toBe('profiles');
      expect(state.confirm).toBeNull();
      expect(effects).toEqual([]);
    }
    expect(step(profiles(), { type: 'back' }).state.screen).toBe('title');
  });

  it('creates a valid profile, persists it, and covers the screen for the opening story', () => {
    const ctx = makeCtx({ activeProfileId: null, profileCount: 0 });
    const create = step(toTitle(ctx), { type: 'play' }, ctx).state;
    for (const name of ['Ink', '']) {
      const { state, effects } = step(create, { type: 'submitName', name }, ctx);
      expect(state).toMatchObject({ screen: 'profileCreate', cover: { elapsed: 0, to: { kind: 'pages' } } });
      expect(effects).toEqual([{ type: 'createProfile', name }, { type: 'persistSave' }]);
    }
  });

  it('keeps profile creation open and announces an invalid name', () => {
    const create = step(profiles(), { type: 'newProfile' }).state;
    const invalid = step(create, { type: 'submitName', name: 'x'.repeat(17) });
    expect(invalid.state).toBe(create);
    expect(invalid.effects).toEqual([{ type: 'announce', key: 'invalidName' }]);
    const full = step(create, { type: 'submitName', name: 'Ink' }, makeCtx({ profileCount: 3 }));
    expect(full.state).toBe(create);
    expect(full.effects).toEqual([{ type: 'announce', key: 'profilesFull' }]);
  });

  it('returns from profile creation to the slots or the title depending on profile count', () => {
    const create = step(profiles(), { type: 'newProfile' }).state;
    expect(step(create, { type: 'back' }).state.screen).toBe('profiles');
    const none = makeCtx({ activeProfileId: null, profileCount: 0 });
    expect(step(create, { type: 'back' }, none).state.screen).toBe('title');
  });
});

describe('app flow: castle map, play, and pause', () => {
  const map = () => step(toTitle(), { type: 'levels' }).state;
  const paused = () => step(toPlaying(), { type: 'pause' }).state;

  it('starts an unlocked stage through the transition', () => {
    const { state, effects } = step(map(), { type: 'chooseStage', stageId: 'second' });
    expect(state).toMatchObject({ screen: 'transition', stageId: 'second', stageReady: false, returnTo: null });
    expect(effects).toEqual([{ type: 'startStage', stageId: 'second', immune: false }]);
  });

  it('announces and stays when choosing a locked or unknown stage', () => {
    const state = map();
    for (const stageId of ['third', 'nowhere']) {
      const result = step(state, { type: 'chooseStage', stageId });
      expect(result.state).toBe(state);
      expect(result.effects).toEqual([{ type: 'announce', key: 'locked' }]);
    }
  });

  it('returns from the castle map to the title', () => {
    expect(step(map(), { type: 'back' }).state.screen).toBe('title');
  });

  it('ignores castle map requests while paused during play or the immunity lap', () => {
    for (const state of [paused(), step(toLap(), { type: 'pause' }).state]) {
      expect(step(state, { type: 'levels' })).toEqual({ state, effects: [] });
      expect(step(state, { type: 'levels' }).state).toBe(state);
    }
  });

  it('pauses only from playing and the immunity lap', () => {
    const fromPlaying = step(toPlaying(), { type: 'pause' });
    expect(fromPlaying.state).toMatchObject({ screen: 'paused', resumeTo: 'playing' });
    const fromLap = step(toLap(), { type: 'pause' });
    expect(fromLap.state).toMatchObject({ screen: 'paused', resumeTo: 'immunityLap' });
    for (const state of [toTitle(), map(), step(toTitle(), { type: 'credits' }).state]) {
      expect(step(state, { type: 'pause' }).state).toBe(state);
    }
  });

  it('clears input and resets frame timing when entering or leaving the simulation', () => {
    const transition = step(map(), { type: 'chooseStage', stageId: 'first' }).state;
    const ready = step(transition, { type: 'stageReady', stageId: 'first' }).state;
    const entered = step(ready, { type: 'tick', seconds: FLOW.transitionSeconds });
    expect(entered.state.screen).toBe('playing');
    expect(entered.effects).toEqual(SIM_EDGES);
    expect(step(entered.state, { type: 'pause' }).effects).toEqual([...SIM_EDGES, { type: 'announce', key: 'paused' }]);
    const quit = step(paused(), { type: 'quit' });
    expect(quit.effects).not.toContainEqual({ type: 'clearInput' });
  });

  it('resumes the paused screen with resume, back or pause', () => {
    for (const type of ['resume', 'back', 'pause']) {
      const { state, effects } = step(paused(), { type });
      expect(state.screen).toBe('playing');
      expect(effects).toEqual(SIM_EDGES);
    }
  });

  it('restarts the stage from the pause menu and resumes play', () => {
    const { state, effects } = step(paused(), { type: 'restart' });
    expect(state).toMatchObject({ screen: 'playing', stageId: 'first' });
    expect(effects).toEqual([{ type: 'restartStage' }, ...SIM_EDGES]);
    const lap = step(step(toLap(), { type: 'pause' }).state, { type: 'restart' });
    expect(lap.state.screen).toBe('immunityLap');
    expect(lap.effects).toEqual([{ type: 'restartStage' }, ...SIM_EDGES]);
  });

  it('opens options from pause and returns to pause', () => {
    const opened = step(paused(), { type: 'options' });
    expect(opened.state).toMatchObject({ screen: 'options', returnTo: 'paused', resumeTo: 'playing' });
    expect(opened.effects).toEqual([]);
    expect(step(opened.state, { type: 'back' }).state).toMatchObject({ screen: 'paused', resumeTo: 'playing' });
  });

  it('pauses gameplay and requests the hint card before the paused screen mounts', () => {
    const state = toPlaying();
    const result = step(state, { type: 'hint' });
    expect(result.state).toMatchObject({ screen: 'paused', stageId: 'first', resumeTo: 'playing' });
    expect(result.effects).toEqual([
      { type: 'showHint', stageId: 'first' },
      ...SIM_EDGES,
      { type: 'announce', key: 'paused' },
    ]);
    expect(step(result.state, { type: 'hint' })).toEqual({ state: result.state, effects: [] });
  });

  it('keeps the immunity lap timer when opening hints and resuming', () => {
    const lap = { ...toLap(), elapsed: 12 };
    const opened = step(lap, { type: 'hint' });
    expect(opened.state).toMatchObject({ screen: 'paused', resumeTo: 'immunityLap', elapsed: 12 });
    expect(opened.effects[0]).toEqual({ type: 'showHint', stageId: 'summit' });
    expect(step(opened.state, { type: 'resume' }).state).toMatchObject({ screen: 'immunityLap', elapsed: 12 });
  });

  it('quits from pause to the title and unloads the stage', () => {
    const { state, effects } = step(paused(), { type: 'quit' });
    expect(state).toMatchObject({ screen: 'title', stageId: null, stageReady: false, resumeTo: null });
    expect(effects).toEqual([{ type: 'unloadStage' }]);
  });

  it('quits to the title without asking for confirmation', () => {
    const { state } = step(paused(), { type: 'quit' });
    expect(state.confirm).toBeNull();
    expect(FLOW).not.toHaveProperty('confirmQuitToTitle');
    const asked = paused();
    for (const type of ['confirmYes', 'confirmNo']) expect(step(asked, { type }).state).toBe(asked);
  });

  it('persists the save when leaving options', () => {
    for (const ctx of [makeCtx(), makeCtx({ activeProfileId: null, profileCount: 0 })]) {
      const fromTitle = step(step(toTitle(ctx), { type: 'options' }, ctx).state, { type: 'back' }, ctx);
      expect(fromTitle.state.screen).toBe('title');
      expect(fromTitle.effects).toEqual([{ type: 'persistSave' }]);
    }
    const fromPause = step(step(paused(), { type: 'options' }).state, { type: 'back' });
    expect(fromPause.state.screen).toBe('paused');
    expect(fromPause.effects).toEqual([{ type: 'persistSave' }]);
  });

  it('ignores restart while playing because R goes to the session', () => {
    const state = toPlaying();
    const result = step(state, { type: 'restart' });
    expect(result.state).toBe(state);
    expect(result.effects).toEqual([]);
  });
});

describe('app flow: victory, transition, and progress', () => {
  it('records completion and persists before any stage change on stage completed', () => {
    const { state, effects } = step(toPlaying(), { type: 'stageCompleted', stageId: 'first' });
    expect(state).toMatchObject({ screen: 'victory', stageId: 'first', elapsed: 0 });
    expect(effects).toEqual([
      { type: 'recordCompletion', stageId: 'first' },
      { type: 'persistSave' },
      ...SIM_EDGES,
      { type: 'announce', key: 'stageCleared' },
    ]);
  });

  it('skips completion effects when no profile is active', () => {
    const ctx = makeCtx({ activeProfileId: null, profileCount: 0 });
    const victory = step(toPlaying(), { type: 'stageCompleted', stageId: 'first' }, ctx);
    expect(victory.effects).toEqual([...SIM_EDGES, { type: 'announce', key: 'stageCleared' }]);
    const final = step(toPlaying('summit'), { type: 'stageCompleted', stageId: 'summit' }, ctx);
    expect(final.state.screen).toBe('victory');
    expect(final.effects).toEqual([...SIM_EDGES, { type: 'announce', key: 'stageCleared' }]);
    const reunion = run(final.state, [{ type: 'confirm' }, ...COVERED], ctx);
    expect(reunion.state.screen).toBe('reunion');
    expect(reunion.effects).toEqual([{ type: 'playReunion', stageId: 'summit' }]);
    const pages = run(reunion.state, [{ type: 'tick', seconds: FLOW.reunionSeconds }, ...COVERED], ctx);
    expect(pages.state).toMatchObject({ screen: 'storyPages', storySet: 'ending' });
    expect(pages.effects).toEqual([]);
    const lap = run(
      pages.state,
      [...Array.from({ length: FLOW.endingPages.pages }, () => ({ type: 'confirm' })), ...COVERED],
      ctx,
    );
    expect(lap.state.screen).toBe('immunityLap');
    expect(lap.effects).toEqual([{ type: 'beginImmunityLap', stageId: 'summit' }, ...SIM_EDGES]);
  });

  it('ignores a stage completed event for another stage', () => {
    const state = toPlaying();
    for (const event of [{ type: 'stageCompleted', stageId: 'second' }, { type: 'stageCompleted' }]) {
      const result = step(state, event);
      expect(result.state).toBe(state);
      expect(result.effects).toEqual([]);
    }
  });

  it('waits indefinitely for confirmation after victory', () => {
    const victory = toVictory();
    for (const event of [{ type: 'tick', seconds: 3600 }, { type: 'skip' }, { type: 'back' }]) {
      expect(step(victory, event)).toEqual({ state: victory, effects: [] });
      expect(step(victory, event).state).toBe(victory);
    }
  });

  it('continues from victory on confirmation', () => {
    const { state, effects } = step(toVictory(), { type: 'confirm' });
    expect(state).toMatchObject({ screen: 'transition', stageId: 'second' });
    expect(effects).toEqual([{ type: 'startStage', stageId: 'second', immune: false }]);
  });

  it('goes to the castle map after the last available stage when later stages are pending', () => {
    const pending = makeCtx({ order: ['first', 'second'] });
    const victory = step(toPlaying('second'), { type: 'stageCompleted', stageId: 'second' }, pending).state;
    const map = step(victory, { type: 'confirm' }, pending);
    expect(map.state).toMatchObject({ screen: 'levelSelect', returnTo: 'title', stageId: 'second' });
    expect(map.effects).toEqual([]);
    const noProfile = makeCtx({ order: ['first', 'second'], activeProfileId: null, profileCount: 0 });
    const title = step(victory, { type: 'confirm' }, noProfile);
    expect(title.state).toMatchObject({ screen: 'title', stageId: null });
    expect(title.effects).toEqual([{ type: 'unloadStage' }]);
  });

  it('waits for both the curtain time and stage ready before playing', () => {
    const transition = step(toVictory(), { type: 'confirm' }).state;
    const curtain = step(transition, { type: 'tick', seconds: FLOW.transitionSeconds * 2 });
    expect(curtain.state).toMatchObject({ screen: 'transition', stageReady: false });
    const late = step(curtain.state, { type: 'stageReady', stageId: 'second' });
    expect(late.state.screen).toBe('playing');
    expect(late.effects).toEqual(SIM_EDGES);

    const early = step(transition, { type: 'stageReady', stageId: 'second' });
    expect(early.state).toMatchObject({ screen: 'transition', stageReady: true });
    const half = step(early.state, { type: 'tick', seconds: FLOW.transitionSeconds / 2 });
    expect(half.state.screen).toBe('transition');
    const done = step(half.state, { type: 'tick', seconds: FLOW.transitionSeconds / 2 });
    expect(done.state).toMatchObject({ screen: 'playing', stageId: 'second', elapsed: 0 });
    expect(done.effects).toEqual(SIM_EDGES);
  });

  it('ignores a stage ready event for another stage', () => {
    const transition = step(toVictory(), { type: 'confirm' }).state;
    for (const event of [
      { type: 'stageReady', stageId: 'first' },
      { type: 'stageFailed', stageId: 'first' },
    ]) {
      expect(step(transition, event).state).toBe(transition);
    }
  });

  it('goes to fatal when the transition or immunity lap stage fails to load', () => {
    const transition = step(toVictory(), { type: 'confirm' }).state;
    const failed = step(transition, { type: 'stageFailed', stageId: 'second' });
    expect(failed.state).toMatchObject({ screen: 'fatal', fatalReason: 'stageLoad' });
    expect(failed.effects).toEqual([]);
    const lapFailed = step(toLap(), { type: 'stageFailed', stageId: 'summit' });
    expect(lapFailed.state).toMatchObject({ screen: 'fatal', fatalReason: 'stageLoad' });
    expect(lapFailed.effects).toEqual(SIM_EDGES);
    expect(isSimulationRunning(lapFailed.state)).toBe(false);
  });
});

describe('app flow: timed screens and ending', () => {
  it('timed screens ignore pause', () => {
    const transition = step(toVictory(), { type: 'confirm' }).state;
    for (const state of [toVictory(), transition, toReunion()]) {
      expect(isTimedScreen(state.screen)).toBe(state.screen !== 'victory');
      const result = step(state, { type: 'pause' });
      expect(result.state).toBe(state);
      expect(result.effects).toEqual([]);
    }
  });

  it('tick does not change non timed screens and returns the same state', () => {
    const paused = step(toPlaying(), { type: 'pause' }).state;
    for (const state of [
      createFlowState(),
      toTitle(),
      toPlaying(),
      paused,
      step(toTitle(), { type: 'levels' }).state,
    ]) {
      const result = step(state, { type: 'tick', seconds: 5 });
      expect(result.state).toBe(state);
      expect(result.effects).toEqual([]);
    }
  });

  it('ignores tick on every screen the controller skips ticking', () => {
    // The lifecycle dispatches tick only where screenTicks is true, so every other screen must not depend on it.
    for (const screen of SCREENS.filter((candidate) => !screenTicks(candidate))) {
      for (const stageId of [null, 'first-shade']) {
        const state = { ...createFlowState(), screen, stageId, resumeTo: screen === 'paused' ? 'immunityLap' : null };
        const result = step(state, { type: 'tick', seconds: 100 });
        expect(result.state).toBe(state);
        expect(result.effects).toEqual([]);
      }
    }
    for (const screen of ['transition', 'reunion', 'immunityLap']) expect(screenTicks(screen)).toBe(true);
  });

  it('treats a negative or invalid tick as zero seconds', () => {
    const victory = toVictory();
    for (const seconds of [-1, Number.NaN, Infinity, -Infinity, undefined]) {
      const result = step(victory, { type: 'tick', seconds });
      expect(result.state).toBe(victory);
      expect(result.effects).toEqual([]);
    }
  });

  it('saves the final stage and the campaign flags, then waits on the frozen victory card before the reunion', () => {
    const { state, effects } = step(toPlaying('summit'), { type: 'stageCompleted', stageId: 'summit' });
    expect(state).toMatchObject({ screen: 'victory', stageId: 'summit', elapsed: 0 });
    expect(effects).toEqual([
      { type: 'recordCompletion', stageId: 'summit' },
      { type: 'markCampaignComplete' },
      { type: 'persistSave' },
      ...SIM_EDGES,
      { type: 'announce', key: 'stageCleared' },
    ]);
    expect(isSimulationRunning(state)).toBe(false);
    for (const event of [{ type: 'tick', seconds: 1e6 }, { type: 'skip' }, { type: 'back' }, { type: 'pause' }]) {
      expect(step(state, event).state).toBe(state);
    }
    const reunion = run(state, [{ type: 'confirm' }, ...COVERED]);
    expect(reunion.state).toMatchObject({ screen: 'reunion', stageId: 'summit', elapsed: 0 });
    expect(reunion.effects).toEqual([{ type: 'playReunion', stageId: 'summit' }]);
  });

  it('shows the ending pages after the reunion time and starts the immune lap only from the last page', () => {
    const ctx = makeCtx({ activeProfileId: null, profileCount: 0 });
    const almost = step(toReunion(ctx), { type: 'tick', seconds: FLOW.reunionSeconds - 0.01 }, ctx);
    expect(almost.state.screen).toBe('reunion');
    const covering = step(almost.state, { type: 'tick', seconds: 0.01 }, ctx);
    expect(covering.state).toMatchObject({ screen: 'reunion', cover: { to: { kind: 'pages', storySet: 'ending' } } });
    expect(covering.effects).toEqual([]);
    const pages = run(covering.state, COVERED, ctx);
    expect(pages.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: 0, stageId: 'summit' });
    expect(pages.effects).toEqual([]);
    expect(isSimulationRunning(pages.state)).toBe(false);
    let state = pages.state;
    for (let page = 1; page < FLOW.endingPages.pages; page++) {
      const turned = step(state, { type: 'confirm' }, ctx);
      expect(turned.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: page });
      expect(turned.effects).toEqual([]);
      state = turned.state;
    }
    const last = step(state, { type: 'confirm' }, ctx);
    expect(last.state).toMatchObject({ screen: 'storyPages', cover: { to: { kind: 'lap' } } });
    expect(last.effects).toEqual([]);
    expect(isSimulationRunning(last.state)).toBe(false);
    const lap = run(last.state, COVERED, ctx);
    expect(lap.state).toMatchObject({ screen: 'immunityLap', stageId: 'summit', elapsed: 0, storySet: null });
    expect(lap.effects).toEqual([{ type: 'beginImmunityLap', stageId: 'summit' }, ...SIM_EDGES]);
    expect(isSimulationRunning(lap.state)).toBe(true);
  });

  it('ignores reunion skip until the reunion was seen once, and a skip still shows the pages', () => {
    const reunion = toReunion();
    const refused = step(reunion, { type: 'skip' });
    expect(refused.state).toBe(reunion);
    expect(refused.effects).toEqual([]);
    const allowed = run(reunion, [{ type: 'skip' }, ...COVERED], makeCtx({ canSkipReunion: true }));
    expect(allowed.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: 0 });
    expect(allowed.effects).toEqual([]);
    expect(FLOW).not.toHaveProperty('reunionSkippable');
  });

  it('marks the reunion as seen only when it ends without skipping', () => {
    const ended = step(toReunion(), { type: 'tick', seconds: FLOW.reunionSeconds });
    expect(ended.effects).toEqual([{ type: 'markReunionSeen' }, { type: 'persistSave' }]);
    const skipped = step(toReunion(), { type: 'skip' }, makeCtx({ canSkipReunion: true }));
    expect(skipped.effects).not.toContainEqual({ type: 'markReunionSeen' });
  });

  it('keeps the immunity lap timer frozen while paused', () => {
    const lap = step(toLap(), { type: 'tick', seconds: 30 }).state;
    const paused = step(lap, { type: 'pause' }).state;
    expect(paused.elapsed).toBe(30);
    expect(step(paused, { type: 'tick', seconds: 100 }).state).toBe(paused);
    const visited = run(paused, [{ type: 'options' }, { type: 'back' }]).state;
    expect(visited).toMatchObject({ screen: 'paused', resumeTo: 'immunityLap', elapsed: 30 });
    const resumed = step(visited, { type: 'resume' }).state;
    expect(resumed).toMatchObject({ screen: 'immunityLap', elapsed: 30 });
    const end = step(resumed, { type: 'tick', seconds: FLOW.immunityLapSeconds - 30 });
    expect(end.state.screen).toBe('credits');
  });

  it('ends the immunity lap on completion or timeout and shows credits', () => {
    const completed = step(toLap(), { type: 'stageCompleted', stageId: 'summit' });
    expect(completed.state).toMatchObject({ screen: 'credits', stageId: 'summit', elapsed: 0 });
    expect(completed.effects).toEqual(SIM_EDGES);
    const timedOut = step(toLap(), { type: 'tick', seconds: FLOW.immunityLapSeconds });
    expect(timedOut.state.screen).toBe('credits');
    expect(timedOut.effects).toEqual(SIM_EDGES);
    const other = toLap();
    expect(step(other, { type: 'stageCompleted', stageId: 'first' }).state).toBe(other);
  });

  it('returns from credits to the title and unloads the stage after the ending', () => {
    const credits = step(toLap(), { type: 'stageCompleted', stageId: 'summit' }).state;
    for (const type of ['confirm', 'back']) {
      const { state, effects } = step(credits, { type });
      expect(state).toMatchObject({ screen: 'title', stageId: null });
      expect(effects).toEqual([{ type: 'unloadStage' }]);
    }
  });
});

describe('app flow: general rules', () => {
  it('never mutates the input state', () => {
    // step() deep-freezes every input, so any mutation throws in strict mode; also compare snapshots.
    const states = [createFlowState(), toTitle(), toPlaying(), toVictory(), toReunion(), toLap()];
    const events = [
      { type: 'tick', seconds: 100 },
      { type: 'pause' },
      { type: 'confirm' },
      { type: 'skip' },
      { type: 'stageCompleted', stageId: 'summit' },
      { type: 'quit' },
    ];
    for (const state of states) {
      const snapshot = structuredClone(state);
      for (const event of events) step(state, event);
      expect(state).toEqual(snapshot);
    }
  });

  it('returns the same state and no effects for unknown events', () => {
    for (const state of [createFlowState(), toTitle(), toPlaying(), toVictory(), toLap()]) {
      for (const event of [{ type: 'unknown' }, { type: 'chooseStage' }, { type: 'selectProfile' }, null]) {
        const result = step(state, event);
        expect(result.state).toBe(state);
        expect(result.effects).toEqual([]);
      }
    }
  });

  it('simulation runs only while playing or in the immunity lap', () => {
    expect(SCREENS).toHaveLength(16);
    expect(TIMED_SCREENS).toEqual(['transition', 'reunion', 'departing']);
    for (const screen of SCREENS) {
      expect(isSimulationRunning({ ...createFlowState(), screen })).toBe(
        screen === 'playing' || screen === 'immunityLap',
      );
    }
  });

  it('fatal event from any screen stops the flow', () => {
    const transition = step(toVictory(), { type: 'confirm' }).state;
    for (const state of [createFlowState(), toTitle(), toPlaying(), toVictory(), transition, toReunion(), toLap()]) {
      const { state: fatal, effects } = step(state, { type: 'fatal', reason: 'contextLost' });
      expect(fatal).toMatchObject({ screen: 'fatal', fatalReason: 'contextLost', stageId: state.stageId });
      expect(effects).toEqual([]);
      expect(isSimulationRunning(fatal)).toBe(false);
      expect(step(fatal, { type: 'fatal', reason: 'webgl' }).state).toBe(fatal);
    }
    const title = toTitle();
    expect(step(title, { type: 'fatal', reason: 'other' }).state).toBe(title);
  });
});
