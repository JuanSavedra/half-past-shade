// @ts-check
// App screen flow: the single owner of which screen is active. Pure: no DOM, renderer, storage, or system clock.
// An impure controller dispatches events, rebuilds the read-only FlowContext on every dispatch, and runs the
// returned effects in order. Death is not a screen: the session's died/reset events never reach this module.
import { FLOW } from '../config.js';
import { firstStageId, nextStageId } from '../game/campaign.js';
import { isSlotIndex } from '../save/schema.js';
import { FATAL_REASONS } from './fatal.js';

/**
 * @import { AnnounceKey, CoverTarget, EndingResume, FlowContext, FlowEffect, FlowEvent, FlowResult, FlowScreen,
 *   FlowState, StorySet } from '../types.js'
 */

/** @type {readonly FlowScreen[]} */
export const SCREENS = Object.freeze([
  'boot',
  'fatal',
  'title',
  'profiles',
  'profileCreate',
  'levelSelect',
  'playing',
  'paused',
  'options',
  'departing',
  'victory',
  'storyPages',
  'transition',
  'reunion',
  'summitDeparture',
  'immunityLap',
  'credits',
]);

/** Screens whose timers keep running and that ignore `pause`. @type {readonly FlowScreen[]} */
export const TIMED_SCREENS = Object.freeze(['transition', 'reunion', 'departing', 'summitDeparture']);

/** Screens whose state advances with `tick`; every other screen returns the same state for it. @type {readonly FlowScreen[]} */
export const TICKING_SCREENS = Object.freeze([...TIMED_SCREENS, 'immunityLap']);

/** Entering these screens clears returnTo, resumeTo, and confirm. @type {readonly FlowScreen[]} */
const CLEARING_SCREENS = Object.freeze(['transition', 'title', 'credits']);

/** Screens reachable from the pause menu that keep the paused lap's elapsed time. @type {readonly FlowScreen[]} */
const PAUSE_NEIGHBORS = Object.freeze(['immunityLap', 'options']);

/** @returns {FlowState} */
export function createFlowState() {
  return {
    screen: 'boot',
    returnTo: null,
    resumeTo: null,
    stageId: null,
    stageReady: false,
    elapsed: 0,
    storyPage: 0,
    storySet: null,
    afterLoad: null,
    cover: null,
    confirm: null,
    profileSlot: null,
    boot: { ready: false, activated: false, directStageId: null },
    fatalReason: null,
  };
}

/**
 * @param {StorySet | null | undefined} storySet
 * @returns {number} Pages in that illustrated set; anything but the opening and the ending is the Chapter 1 interlude.
 */
export function storyPageCount(storySet) {
  if (storySet === 'opening') return FLOW.openingPages.pages;
  return storySet === 'ending' ? FLOW.endingPages.pages : FLOW.chapterInterlude.pages;
}

/**
 * @param {FlowState} state
 * @returns {boolean} True only while playing or in the immunity lap: the loop steps the session only then.
 */
export function isSimulationRunning(state) {
  return state.screen === 'playing' || state.screen === 'immunityLap';
}

/**
 * @param {FlowScreen} screen
 * @returns {boolean}
 */
export function isTimedScreen(screen) {
  return TIMED_SCREENS.includes(screen);
}

/**
 * @param {FlowScreen} screen
 * @returns {boolean} True when a `tick` can change the state, so the controller may skip it elsewhere.
 */
export function screenTicks(screen) {
  return TICKING_SCREENS.includes(screen);
}

/**
 * @param {FlowState} state
 * @returns {boolean} True when a `tick` can change this state: a ticking screen or a covered handoff in progress.
 */
export function stateTicks(state) {
  return state.cover !== null || screenTicks(state.screen);
}

/**
 * Effects grouped by kind; `finish` emits them in the fixed order profile, persist, stage, simulation, announce,
 * so progress is always saved before any stage change.
 * @typedef {object} EffectPlan
 * @property {FlowEffect[]} [profile] createProfile, selectProfile, deleteProfile, recordCompletion,
 *   markCampaignComplete, markReunionSeen, markChapterInterludeSeen, markFinalPagesSeen.
 * @property {boolean} [persist] Adds persistSave.
 * @property {FlowEffect[]} [stage] startStage, restartStage, playReunion, showHint (unloadStage is automatic).
 * @property {AnnounceKey} [announce]
 */

/**
 * @param {FlowState} state
 * @returns {FlowResult} The same state reference and no effects.
 */
function unhandled(state) {
  return { state, effects: [] };
}

/**
 * Builds the next state from a patch, applying the screen-change rules, and orders the effects.
 * @param {FlowState} prev
 * @param {Partial<FlowState>} patch
 * @param {EffectPlan} [plan]
 * @returns {FlowResult}
 */
function finish(prev, patch, plan = {}) {
  /** @type {FlowState} */
  const next = { ...prev, boot: { ...prev.boot }, ...patch };
  if (next.screen !== 'profileCreate') next.profileSlot = null;
  if (next.screen !== 'storyPages') next.storySet = null;
  if (next.screen !== 'transition') next.afterLoad = null;
  if (next.screen !== prev.screen && !('cover' in patch)) next.cover = null;
  /** @type {FlowEffect[]} */
  const stageEffects = [];
  if (next.screen !== prev.screen) {
    if (!('elapsed' in patch) && !keepsElapsed(prev.screen, next.screen)) next.elapsed = 0;
    if (CLEARING_SCREENS.includes(next.screen)) {
      next.returnTo = null;
      next.resumeTo = null;
      next.confirm = null;
    }
    if (next.screen === 'title' && next.stageId !== null) {
      stageEffects.push({ type: 'unloadStage' });
      next.stageId = null;
      next.stageReady = false;
    }
  }
  /** @type {FlowEffect[]} */
  const effects = [...(plan.profile ?? [])];
  if (plan.persist) effects.push({ type: 'persistSave' });
  effects.push(...stageEffects, ...(plan.stage ?? []));
  if (isSimulationRunning(prev) !== isSimulationRunning(next)) {
    effects.push({ type: 'clearInput' }, { type: 'resetFrameTiming' });
  }
  if (plan.announce) effects.push({ type: 'announce', key: plan.announce });
  return { state: next, effects };
}

/**
 * The paused immunity lap keeps its elapsed time through the pause menu and its submenus.
 * @param {FlowScreen} from
 * @param {FlowScreen} to
 * @returns {boolean}
 */
function keepsElapsed(from, to) {
  return (from === 'paused' && PAUSE_NEIGHBORS.includes(to)) || (to === 'paused' && PAUSE_NEIGHBORS.includes(from));
}

/**
 * @param {FlowState} state
 * @param {AnnounceKey} key
 * @returns {FlowResult} The same state reference with one announcement.
 */
function announceOnly(state, key) {
  return { state, effects: [{ type: 'announce', key }] };
}

/**
 * @param {FlowState} state
 * @param {string} stageId
 * @param {EffectPlan} [plan]
 * @param {FlowState['afterLoad']} [afterLoad] A resumed ending: the completed final stage is loaded at its reunion
 *   point and the curtain opens on the reunion or the ending pages instead of gameplay.
 * @returns {FlowResult} Enters the transition curtain and requests the stage load.
 */
function startTransition(state, stageId, plan = {}, afterLoad = null) {
  /** @type {FlowEffect} */
  const load =
    afterLoad === null
      ? { type: 'startStage', stageId, immune: false }
      : { type: 'startStage', stageId, immune: false, ending: true };
  return finish(
    state,
    { screen: 'transition', stageId, stageReady: false, elapsed: 0, afterLoad },
    { ...plan, stage: [load] },
  );
}

/**
 * Starts a covered handoff: the curtain closes over the current screen, which stays mounted and ignores input, and
 * only once it covers the screen does the flow mount the target. Save effects run now.
 * @param {FlowState} state
 * @param {CoverTarget} to
 * @param {EffectPlan} [plan]
 * @returns {FlowResult}
 */
function coverTo(state, to, plan = {}) {
  return finish(state, { cover: { elapsed: 0, started: false, to } }, plan);
}

/**
 * @param {FlowState} state
 * @param {StorySet} storySet
 * @param {EffectPlan} [plan]
 * @returns {FlowResult} The first page of that set, mounted behind the closed curtain.
 */
function coverToPages(state, storySet, plan = {}) {
  return coverTo(state, { kind: 'pages', storySet }, plan);
}

/**
 * The covered handoff in progress: only ticks count. The first tick is the frame that starts drawing the closing
 * curtain, so its seconds (time spent before the cover began) never count; the target is entered on a later tick
 * that reaches the curtain's closing time. With an instant curtain, that is the second tick: the closed curtain is
 * drawn for at least one frame and never in the event that started the cover.
 * @param {FlowState} state
 * @param {FlowEvent} event
 * @param {FlowContext} ctx
 * @returns {FlowResult}
 */
function onCover(state, event, ctx) {
  const cover = /** @type {NonNullable<FlowState['cover']>} */ (state.cover);
  if (event.type !== 'tick') return unhandled(state);
  if (!cover.started) return finish(state, { cover: { ...cover, started: true } });
  const elapsed = cover.elapsed + tickSeconds(event.seconds);
  const seconds = Math.max(0, ctx.coverSeconds ?? FLOW.curtainCloseSeconds);
  if (elapsed < seconds) {
    return elapsed === cover.elapsed ? unhandled(state) : finish(state, { cover: { ...cover, elapsed } });
  }
  /** @type {FlowState} */
  const from = { ...state, cover: null, storyPage: 0 };
  switch (cover.to.kind) {
    case 'pages':
      return finish(from, { screen: 'storyPages', storySet: cover.to.storySet, storyPage: 0, cover: null });
    case 'stage':
      return startTransition(from, cover.to.stageId);
    case 'lap':
      return startImmunityLap(from, []);
    case 'reunion':
      return startReunion(from, /** @type {string} */ (from.stageId));
    case 'summitDeparture':
      return finish(from, { screen: 'summitDeparture', elapsed: 0 });
    case 'credits':
      return finish(from, { screen: 'credits' });
    default:
      return finish(from, { screen: 'title', cover: null });
  }
}

/**
 * Resumes a pending first ending without replaying the final stage: the reunion again when it was never fully watched,
 * otherwise the ending pages from page one.
 * @param {FlowState} state
 * @param {FlowContext} ctx
 * @param {Exclude<EndingResume, null>} resume
 * @param {EffectPlan} [plan]
 * @returns {FlowResult}
 */
function resumeEnding(state, ctx, resume, plan = {}) {
  return startTransition(state, ctx.finalStageId, plan, resume === 'reunion' ? 'reunion' : 'endingPages');
}

/**
 * @param {FlowContext} ctx
 * @returns {boolean} The final stage has a level file, so a pending ending can be resumed.
 */
function canResumeEnding(ctx) {
  return ctx.order.includes(ctx.finalStageId);
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isId(value) {
  return typeof value === 'string' && value.length > 0;
}

/**
 * @param {unknown} seconds
 * @returns {number} Non-finite or negative values count as 0.
 */
function tickSeconds(seconds) {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

/**
 * Pure reducer. Never mutates `state` or `ctx`. An event the current screen does not handle returns the same state
 * reference and an empty effects array, so late events are harmless and the controller can skip renders with ===.
 * @param {FlowState} state
 * @param {FlowEvent} event
 * @param {FlowContext} ctx
 * @returns {FlowResult}
 */
export function reduce(state, event, ctx) {
  if (state.screen === 'fatal' || !event || typeof event !== 'object') return unhandled(state);
  if (event.type === 'fatal') {
    if (!FATAL_REASONS.includes(event.reason)) return unhandled(state);
    return {
      state: { ...state, boot: { ...state.boot }, screen: 'fatal', fatalReason: event.reason, cover: null },
      effects: [],
    };
  }
  // While the curtain closes over a handoff, the covered screen stays mounted but takes no input.
  if (state.cover !== null) return onCover(state, event, ctx);
  const handler = HANDLERS[state.screen];
  return handler ? handler(state, event, ctx) : unhandled(state);
}

/** @typedef {(state: FlowState, event: FlowEvent, ctx: FlowContext) => FlowResult} ScreenHandler */

/** @type {ScreenHandler} */
function onBoot(state, event) {
  if (event.type === 'booted') {
    if (state.boot.ready) return unhandled(state);
    if (event.webgl !== true) return finish(state, { screen: 'fatal', fatalReason: 'webgl' });
    const directStageId = isId(event.directStageId) ? event.directStageId : null;
    return completeBoot(state, { ...state.boot, ready: true, directStageId });
  }
  if (event.type === 'activate') {
    if (state.boot.activated) return unhandled(state);
    return completeBoot(state, { ...state.boot, activated: true });
  }
  return unhandled(state);
}

/**
 * @param {FlowState} state
 * @param {FlowState['boot']} boot
 * @returns {FlowResult}
 */
function completeBoot(state, boot) {
  if (!boot.ready || !boot.activated) return finish(state, { boot });
  // The development-only preview shortcut skips the unlock check by design.
  if (boot.directStageId !== null) return startTransition({ ...state, boot }, boot.directStageId);
  return finish(state, { boot, screen: 'title' });
}

/**
 * @param {FlowContext} ctx
 * @returns {FlowScreen} The profile slots when profiles exist, otherwise profile creation.
 */
function profileEntry(ctx) {
  return ctx.profileCount > 0 ? 'profiles' : 'profileCreate';
}

/** @type {ScreenHandler} */
function onTitle(state, event, ctx) {
  switch (event.type) {
    case 'play':
      return finish(state, { screen: profileEntry(ctx) });
    case 'profiles':
      return finish(state, { screen: 'profiles' });
    case 'levels':
      if (ctx.activeProfileId === null) return finish(state, { screen: profileEntry(ctx) });
      if (ctx.endingResume && canResumeEnding(ctx)) return resumeEnding(state, ctx, ctx.endingResume);
      if (ctx.interludePending === true) return coverToPages(state, 'chapterInterlude');
      if (ctx.openingPending === true) return coverToPages(state, 'opening');
      return finish(state, { screen: 'levelSelect', returnTo: 'title' });
    case 'options':
      return finish(state, { screen: 'options', returnTo: 'title' });
    case 'credits':
      return finish(state, { screen: 'credits' });
    default:
      return unhandled(state);
  }
}

/** @type {ScreenHandler} */
function onProfiles(state, event, ctx) {
  if (state.confirm !== null) {
    // The confirmation dialog is modal: only its answers and back are handled.
    switch (event.type) {
      case 'confirmYes': {
        const { profileId } = state.confirm;
        return finish(state, { confirm: null }, { profile: [{ type: 'deleteProfile', profileId }], persist: true });
      }
      case 'confirmNo':
      case 'back':
        return finish(state, { confirm: null });
      default:
        return unhandled(state);
    }
  }
  switch (event.type) {
    case 'selectProfile': {
      if (!isId(event.profileId)) return unhandled(state);
      /** @type {EffectPlan} */
      const plan = { profile: [{ type: 'selectProfile', profileId: event.profileId }], persist: true };
      // An interrupted first ending resumes before the map, without replaying the final stage.
      const ending = ctx.endingResumeFor?.(event.profileId) ?? null;
      if (ending !== null && canResumeEnding(ctx)) return resumeEnding(state, ctx, ending, plan);
      // An interrupted first viewing of the chapter pages or of the opening story resumes before the map, from
      // page one.
      if (ctx.isInterludePendingFor?.(event.profileId) === true) return coverToPages(state, 'chapterInterlude', plan);
      if (ctx.isOpeningPendingFor?.(event.profileId) === true) return coverToPages(state, 'opening', plan);
      return finish(state, { screen: 'levelSelect', returnTo: 'title' }, plan);
    }
    case 'newProfile':
      if (ctx.profileCount >= ctx.maxProfiles) return announceOnly(state, 'profilesFull');
      if (
        event.slotIndex !== undefined &&
        (!isSlotIndex(event.slotIndex) || ctx.isProfileSlotEmpty?.(event.slotIndex) === false)
      )
        return unhandled(state);
      return finish(state, { screen: 'profileCreate', profileSlot: event.slotIndex ?? null });
    case 'deleteProfile':
      if (!isId(event.profileId)) return unhandled(state);
      return finish(state, { confirm: { kind: 'deleteProfile', profileId: event.profileId } });
    case 'back':
      return finish(state, { screen: 'title' });
    default:
      return unhandled(state);
  }
}

/** @type {ScreenHandler} */
function onProfileCreate(state, event, ctx) {
  if (event.type === 'back') return finish(state, { screen: ctx.profileCount > 0 ? 'profiles' : 'title' });
  if (event.type !== 'submitName' || typeof event.name !== 'string') return unhandled(state);
  if (ctx.profileCount >= ctx.maxProfiles) return announceOnly(state, 'profilesFull');
  if (!ctx.isValidName(event.name)) return announceOnly(state, 'invalidName');
  if (state.profileSlot !== null && ctx.isProfileSlotEmpty?.(state.profileSlot) === false) return unhandled(state);
  const first = firstStageId(ctx.order);
  if (first === null) return unhandled(state);
  // A new profile meets the opening story, behind the curtain, before the first stage loads; the name is passed on
  // unchanged for the save layer to normalize.
  const effect =
    state.profileSlot === null
      ? { type: /** @type {const} */ ('createProfile'), name: event.name }
      : { type: /** @type {const} */ ('createProfile'), name: event.name, slotIndex: state.profileSlot };
  return coverToPages(state, 'opening', { profile: [effect], persist: true });
}

/** @type {ScreenHandler} */
function onLevelSelect(state, event, ctx) {
  if (event.type === 'back') return finish(state, { screen: 'title' });
  if (event.type !== 'chooseStage' || !isId(event.stageId)) return unhandled(state);
  if (!ctx.isUnlocked(event.stageId)) return announceOnly(state, 'locked');
  return startTransition(state, event.stageId);
}

/** @type {ScreenHandler} */
function onPlaying(state, event, ctx) {
  if (event.type === 'hint' && state.stageId !== null)
    return finish(
      state,
      { screen: 'paused', resumeTo: 'playing' },
      {
        stage: [{ type: 'showHint', stageId: state.stageId }],
        announce: 'paused',
      },
    );
  if (event.type === 'pause') return finish(state, { screen: 'paused', resumeTo: 'playing' }, { announce: 'paused' });
  if (event.type !== 'stageCompleted' || !isId(event.stageId) || event.stageId !== state.stageId) {
    return unhandled(state);
  }
  const { stageId } = event;
  /** @type {FlowEffect[]} */
  const profile = [{ type: 'recordCompletion', stageId }];
  // The final stage also records the campaign flags here, before the victory card and any part of the ending.
  if (stageId === ctx.finalStageId) profile.push({ type: 'markCampaignComplete' });
  const hasProfile = ctx.activeProfileId !== null;
  return finish(
    state,
    { screen: (ctx.portalExitSeconds ?? 0) > 0 ? 'departing' : 'victory' },
    { profile: hasProfile ? profile : [], persist: hasProfile, announce: 'stageCleared' },
  );
}

/** @type {ScreenHandler} */
function onDeparting(state, event, ctx) {
  if (event.type !== 'tick') return unhandled(state);
  const elapsed = state.elapsed + tickSeconds(event.seconds);
  if (elapsed + 1e-9 >= (ctx.portalExitSeconds ?? 0)) return finish(state, { screen: 'victory' });
  return elapsed === state.elapsed ? unhandled(state) : finish(state, { elapsed });
}

/** @type {ScreenHandler} */
function onPaused(state, event) {
  const resumeTo = state.resumeTo ?? 'playing';
  switch (event.type) {
    case 'resume':
    case 'back':
    case 'pause':
      return finish(state, { screen: resumeTo });
    case 'restart':
      // Same path as R; a restart from the immunity lap keeps immunity because session resets keep rule overrides.
      return finish(state, { screen: resumeTo }, { stage: [{ type: 'restartStage' }] });
    case 'options':
      return finish(state, { screen: 'options', returnTo: 'paused' });
    case 'quit':
      // Progress is saved per stage, so quitting to the title never asks for confirmation.
      return finish(state, { screen: 'title' });
    default:
      return unhandled(state);
  }
}

/** @type {ScreenHandler} */
function onOptions(state, event) {
  if (event.type !== 'back') return unhandled(state);
  // Settings are per device, not per profile, so the save is written with or without an active profile.
  return finish(state, { screen: state.returnTo ?? 'title' }, { persist: true });
}

/**
 * Leaves the victory card: the next available stage, or the castle map (title without a profile) when none follows.
 * @param {FlowState} state
 * @param {FlowContext} ctx
 * @param {Partial<FlowState>} [patch]
 * @returns {FlowResult}
 */
function advanceFromVictory(state, ctx, patch = {}) {
  const from = { ...state, ...patch };
  const next = from.stageId === null ? null : nextStageId(ctx.order, from.stageId);
  if (next !== null) return startTransition(from, next);
  if (ctx.activeProfileId !== null) return finish(from, { screen: 'levelSelect', returnTo: 'title' });
  return finish(from, { screen: 'title' });
}

/** @type {ScreenHandler} */
function onVictory(state, event, ctx) {
  if (event.type !== 'confirm') return unhandled(state);
  if (state.stageId === FLOW.chapterInterlude.stageId) return coverToPages(state, 'chapterInterlude');
  // The dedicated summit replaces the completed puzzle only after the curtain covers its saved victory card.
  if (state.stageId !== null && state.stageId === ctx.finalStageId) return coverTo(state, { kind: 'reunion' });
  return advanceFromVictory(state, ctx);
}

/**
 * @param {FlowState} state
 * @param {string} stageId
 * @returns {FlowResult}
 */
function startReunion(state, stageId) {
  return finish(state, { screen: 'reunion', elapsed: 0 }, { stage: [{ type: 'playReunion', stageId }] });
}

/**
 * Illustrated pages turn one per confirmation; no timer or skip turns them. Only the last confirmation marks a set
 * seen; leaving earlier keeps its first viewing pending. Every way out closes the curtain over the page first. The
 * opening leads to the first stage's normal load, the Chapter 1 interlude never touches the ending flags, and the
 * ending pages lead to the pair's shared jump from the dedicated summit.
 * @type {ScreenHandler}
 */
function onStoryPages(state, event, ctx) {
  if (event.type === 'back') return coverTo(state, { kind: 'title' });
  if (event.type === 'previousPage') {
    return state.storyPage > 0 ? finish(state, { storyPage: state.storyPage - 1 }) : unhandled(state);
  }
  if (event.type !== 'confirm') return unhandled(state);
  if (state.storyPage < storyPageCount(state.storySet) - 1) return finish(state, { storyPage: state.storyPage + 1 });
  const hasProfile = ctx.activeProfileId !== null;
  if (state.storySet === 'ending') {
    if (state.stageId === null) return unhandled(state);
    return coverTo(
      state,
      { kind: 'summitDeparture' },
      hasProfile ? { profile: [{ type: 'markFinalPagesSeen' }], persist: true } : {},
    );
  }
  if (state.storySet === 'opening') {
    const first = firstStageId(ctx.order);
    /** @type {EffectPlan} */
    const opening = hasProfile ? { profile: [{ type: 'markOpeningSeen' }], persist: true } : {};
    return coverTo(state, first === null ? { kind: 'title' } : { kind: 'stage', stageId: first }, opening);
  }
  /** @type {EffectPlan} */
  const plan = hasProfile ? { profile: [{ type: 'markChapterInterludeSeen' }], persist: true } : {};
  const next = nextStageId(ctx.order, FLOW.chapterInterlude.stageId);
  return coverTo(state, next === null ? { kind: 'title' } : { kind: 'stage', stageId: next }, plan);
}

/** @type {ScreenHandler} */
function onTransition(state, event) {
  if (event.type === 'tick') {
    const elapsed = state.elapsed + tickSeconds(event.seconds);
    if (elapsed >= FLOW.transitionSeconds && state.stageReady) return enterLoadedStage(state);
    return elapsed === state.elapsed ? unhandled(state) : finish(state, { elapsed });
  }
  if (!('stageId' in event) || event.stageId !== state.stageId) return unhandled(state);
  if (event.type === 'stageFailed') return finish(state, { screen: 'fatal', fatalReason: 'stageLoad' });
  if (event.type !== 'stageReady' || state.stageReady) return unhandled(state);
  if (state.elapsed >= FLOW.transitionSeconds) return enterLoadedStage(state, { stageReady: true });
  return finish(state, { stageReady: true });
}

/**
 * Leaves the curtain for gameplay, or, for a resumed ending, for the reunion or the first ending page.
 * @param {FlowState} state
 * @param {Partial<FlowState>} [patch]
 * @returns {FlowResult}
 */
function enterLoadedStage(state, patch = {}) {
  const stageId = /** @type {string} */ (state.stageId);
  if (state.afterLoad === 'reunion') return startReunion({ ...state, ...patch }, stageId);
  // The loader's curtain still covers the screen, so the first page mounts behind it.
  if (state.afterLoad === 'endingPages') return toEndingPages({ ...state, ...patch });
  return finish(state, { ...patch, screen: 'playing' });
}

/**
 * @param {FlowState} state
 * @returns {FlowResult} The first illustrated ending page, over the frozen completed scene.
 */
function toEndingPages(state) {
  return finish(state, { screen: 'storyPages', storySet: 'ending', storyPage: 0 });
}

/**
 * @param {FlowState} state
 * @param {FlowEffect[]} profile
 * @returns {FlowResult} Resumes the completed scene in place without light death.
 */
function startImmunityLap(state, profile) {
  const stageId = /** @type {string} */ (state.stageId);
  return finish(
    state,
    { screen: 'immunityLap', elapsed: 0, storyPage: 0 },
    { profile, persist: profile.length > 0, stage: [{ type: 'beginImmunityLap', stageId }] },
  );
}

/** @type {ScreenHandler} */
function onReunion(state, event, ctx) {
  if (state.stageId === null) return unhandled(state);
  // Skipping an already watched reunion still leads to the ending pages, never straight to the lap.
  if (event.type === 'skip') return ctx.canSkipReunion === true ? coverToPages(state, 'ending') : unhandled(state);
  if (event.type !== 'tick') return unhandled(state);
  const elapsed = state.elapsed + tickSeconds(event.seconds);
  if (elapsed >= FLOW.reunionSeconds) {
    return coverToPages(
      { ...state, elapsed },
      'ending',
      ctx.activeProfileId !== null ? { profile: [{ type: 'markReunionSeen' }], persist: true } : {},
    );
  }
  return elapsed === state.elapsed ? unhandled(state) : finish(state, { elapsed });
}

/** @type {ScreenHandler} */
function onSummitDeparture(state, event, ctx) {
  if (event.type !== 'tick') return unhandled(state);
  const elapsed = state.elapsed + tickSeconds(event.seconds);
  if (elapsed >= (ctx.summitDepartureSeconds ?? FLOW.summitDepartureSeconds)) {
    return coverTo({ ...state, elapsed }, { kind: 'credits' });
  }
  return elapsed === state.elapsed ? unhandled(state) : finish(state, { elapsed });
}

/** @type {ScreenHandler} */
function onImmunityLap(state, event) {
  switch (event.type) {
    case 'hint':
      if (state.stageId === null) return unhandled(state);
      return finish(
        state,
        { screen: 'paused', resumeTo: 'immunityLap' },
        {
          stage: [{ type: 'showHint', stageId: state.stageId }],
          announce: 'paused',
        },
      );
    case 'pause':
      return finish(state, { screen: 'paused', resumeTo: 'immunityLap' }, { announce: 'paused' });
    case 'tick': {
      const elapsed = state.elapsed + tickSeconds(event.seconds);
      if (elapsed >= FLOW.immunityLapSeconds) return finish(state, { screen: 'credits' });
      return elapsed === state.elapsed ? unhandled(state) : finish(state, { elapsed });
    }
    case 'stageCompleted':
      if (event.stageId !== state.stageId) return unhandled(state);
      return finish(state, { screen: 'credits' });
    case 'stageFailed':
      if (event.stageId !== state.stageId) return unhandled(state);
      return finish(state, { screen: 'fatal', fatalReason: 'stageLoad' });
    default:
      return unhandled(state);
  }
}

/** @type {ScreenHandler} */
function onCredits(state, event) {
  if (event.type !== 'confirm' && event.type !== 'back') return unhandled(state);
  return finish(state, { screen: 'title' });
}

/** @type {Partial<Record<FlowScreen, ScreenHandler>>} */
const HANDLERS = {
  boot: onBoot,
  title: onTitle,
  profiles: onProfiles,
  profileCreate: onProfileCreate,
  levelSelect: onLevelSelect,
  playing: onPlaying,
  departing: onDeparting,
  paused: onPaused,
  options: onOptions,
  victory: onVictory,
  storyPages: onStoryPages,
  transition: onTransition,
  reunion: onReunion,
  summitDeparture: onSummitDeparture,
  immunityLap: onImmunityLap,
  credits: onCredits,
};
