// @ts-check
// Stage lifecycle controller: connects the screen flow (flow.js), the save (save-effects.js), and the curtain-covered
// stage loader (stage-loader.js). Pure apart from the injected store, loader callback, and presentation ports; the
// app calls it once per frame and keeps the renderer, the session, and the views.
//
// Menu screens with a registered view suspend the stage. Hosts that register no view for a held screen (such as
// tests) keep a fallback: the loaded stage stays on screen and keeps stepping (so a completed stage stays frozen),
// the flow's timer is held, and unloadStage is deferred.
import { createFlowState, isSimulationRunning, reduce, stateTicks } from './flow.js';
import { applySaveEffect, profileFlowContext } from './save-effects.js';
import { createStageLoader } from './stage-loader.js';
import { isCampaignStage } from '../game/campaign.js';
import { setLastStage } from '../game/progress.js';
import { createAppController } from './controller.js';
import { createEffectRunner } from './effects.js';

/**
 * @import { AnnounceKey, FlowEffect, FlowEvent, FlowScreen, FlowState, SaveCommitResult, SaveStore,
 *   SessionEvent, StageLoadOptions } from '../types.js'
 * @import { LoaderFlowEvent } from './stage-loader.js'
 */

/** Menu screens that use the fallback above when the host registers no view for them. @type {readonly FlowScreen[]} */
export const HELD_SCREENS = Object.freeze(['title', 'profiles', 'profileCreate', 'levelSelect', 'paused', 'options']);

/** Flow effects that change the save document. */
const SAVE_EFFECTS = new Set([
  'createProfile',
  'selectProfile',
  'deleteProfile',
  'markChapterInterludeSeen',
  'markFinalPagesSeen',
  'markOpeningSeen',
  'recordCompletion',
  'markCampaignComplete',
  'markReunionSeen',
]);

/**
 * @typedef {{ close(options?: { instant?: boolean, card?: boolean }): void,
 *   open(options?: { instant?: boolean }): void }} LifecycleCurtain
 * @typedef {object} LifecyclePorts Presentation callbacks; every one is optional.
 * @property {(state: FlowState) => void} [screenChanged] After every change of screen, including boot.
 * @property {(stageId: string) => void} [stageEntering] A stage load was requested (set the curtain card).
 * @property {(stageId: string) => void} [stageShown] The curtain opened on a stage entered through a transition.
 * @property {(key: AnnounceKey) => void} [announce]
 * @property {() => void} [clearInput]
 * @property {() => void} [resetFrameTiming]
 * @property {() => void} [unloadStage]
 * @property {() => void} [flushSettings] Merge pending settings before committing the current save.
 * @property {(stageId: string) => void} [playReunion]
 * @property {(stageId: string) => boolean | void} [beginImmunityLap] False requests the compatibility immune load.
 * @property {(stageId: string) => void} [showHint]
 * @property {(result: SaveCommitResult) => void} [commitFailed] A write failed for a reason other than not-persistent.
 * @property {(error: unknown, stageId: string) => void} [loadFailed]
 * @typedef {object} StageLifecycleDeps
 * @property {Pick<SaveStore, 'get' | 'update' | 'commitIfDirty'>} store
 * @property {readonly string[]} order Available campaign order (levelRegistry.order).
 * @property {string} finalStageId Last planned campaign stage.
 * @property {(stageId: string, options: StageLoadOptions) => void} loadLevel Builds a stage; may throw.
 * @property {LifecycleCurtain} curtain
 * @property {number} closeSeconds Curtain closing time (0 with reduced motion).
 * @property {boolean} [reducedMotion] Instant curtain cuts.
 * @property {number} [portalExitSeconds] Frozen portal departure before showing victory.
 * @property {LifecyclePorts} [ports]
 * @property {(screen: FlowScreen) => boolean} [hasView] Implemented menu screens suspend the background simulation.
 * @typedef {{ restart: boolean, interact: boolean }} SimulationEdges
 */

/**
 * @param {StageLifecycleDeps} deps
 */
export function createStageLifecycle(deps) {
  const { store, order, finalStageId, curtain, reducedMotion = false } = deps;
  const ports = deps.ports ?? {};
  /** @type {Set<(state: FlowState, previous: FlowState) => void>} */
  const listeners = new Set();
  /** @type {SimulationEdges} */
  let edges = { restart: false, interact: false };

  const loader = createStageLoader({
    curtain,
    closeSeconds: deps.closeSeconds,
    instant: reducedMotion,
    dispatch: (/** @type {LoaderFlowEvent} */ event) => dispatch(event),
    onError: (error, stageId) => ports.loadFailed?.(error, stageId),
    loadLevel(stageId, options) {
      deps.loadLevel(stageId, options);
      // A press made before the stage existed never reaches it.
      clearEdges();
    },
  });

  function clearEdges() {
    edges = { restart: false, interact: false };
  }

  /** @param {FlowScreen} screen */
  function isHeld(screen) {
    return HELD_SCREENS.includes(screen) && !deps.hasView?.(screen);
  }

  /** @param {FlowEffect} effect */
  function runEffect(effect) {
    if (SAVE_EFFECTS.has(effect.type)) {
      store.update((save, now) => applySaveEffect(save, effect, now));
      return;
    }
    switch (effect.type) {
      case 'persistSave': {
        ports.flushSettings?.();
        const result = store.commitIfDirty();
        if (!result.ok && result.reason !== 'not-persistent') ports.commitFailed?.(result);
        return;
      }
      case 'startStage':
        ports.stageEntering?.(effect.stageId);
        loader.request(
          effect.stageId,
          effect.ending ? { immune: effect.immune, ending: true } : { immune: effect.immune },
        );
        return;
      case 'restartStage':
        edges.restart = true;
        return;
      case 'unloadStage':
        // A held screen without a view keeps the loaded stage (see the fallback above).
        if (!isHeld(controller.getState().screen)) ports.unloadStage?.();
        return;
      case 'playReunion':
        ports.playReunion?.(effect.stageId);
        return;
      case 'beginImmunityLap':
        if (!ports.beginImmunityLap || ports.beginImmunityLap(effect.stageId) === false) {
          ports.stageEntering?.(effect.stageId);
          loader.request(effect.stageId, { immune: true });
        }
        return;
      case 'showHint':
        ports.showHint?.(effect.stageId);
        return;
      case 'clearInput':
        ports.clearInput?.();
        return;
      case 'resetFrameTiming':
        ports.resetFrameTiming?.();
        return;
      case 'announce':
        ports.announce?.(effect.key);
        return;
      default:
        return;
    }
  }

  /**
   * Reduces one event and runs its effects in order (save changes and commits always come before stage loads).
   * @param {FlowEvent} event
   * @returns {FlowState}
   */
  function dispatch(event) {
    controller.dispatch(event);
    return controller.getState();
  }

  /** @param {FlowState} next @param {FlowState} prev @param {FlowEvent} event */
  function afterDispatch(next, prev, event) {
    // A press waiting for a fixed step must never survive a pause or another exit from gameplay.
    if (isSimulationRunning(prev) && !isSimulationRunning(next)) clearEdges();
    if (event.type === 'stageReady' && next.stageReady && !prev.stageReady && isCampaignStage(order, event.stageId)) {
      // The castle map cursor follows the campaign stage just entered; the next commit writes it.
      store.update((save, now) => setLastStage(save, event.stageId, now));
    }
    // A stage started outside the transition screen (the immunity lap) opens the curtain as soon as it is drawn.
    if (event.type === 'stageReady' && next.screen === 'immunityLap' && event.stageId === next.stageId) {
      curtain.open({ instant: reducedMotion });
    }
    // A covered handoff (story pages in or out, the lap after the ending pages) closes the curtain without a stage
    // card over the screen it leaves, and opens it on the new screen unless a stage load keeps it closed.
    if (prev.cover === null && next.cover !== null) curtain.close({ instant: reducedMotion, card: false });
    if (
      prev.cover !== null &&
      next.cover === null &&
      next.screen !== 'transition' &&
      next.screen !== 'fatal' &&
      !loader.busy
    ) {
      curtain.open({ instant: reducedMotion });
    }
    if (next.screen !== prev.screen) {
      if (prev.screen === 'transition' && next.screen !== 'fatal') {
        // Gameplay, or a resumed ending's reunion or first page, over the stage that was just drawn.
        curtain.open({ instant: reducedMotion });
        if (next.screen === 'playing' && next.stageId !== null) ports.stageShown?.(next.stageId);
      } else if (next.screen === 'fatal') {
        curtain.open({ instant: true });
      }
      ports.screenChanged?.(next);
    }
    if (next !== prev) for (const listener of [...listeners]) listener(next, prev);
  }

  const runner = createEffectRunner();
  for (const type of [
    ...SAVE_EFFECTS,
    'persistSave',
    'startStage',
    'restartStage',
    'unloadStage',
    'playReunion',
    'beginImmunityLap',
    'showHint',
    'clearInput',
    'resetFrameTiming',
    'announce',
  ])
    runner.register(type, runEffect);

  function makeController() {
    return createAppController({
      initialState: createFlowState(),
      reduce,
      runner,
      afterDispatch,
      getContext: () => ({
        order,
        finalStageId,
        coverSeconds: deps.closeSeconds,
        portalExitSeconds: deps.portalExitSeconds ?? 0,
        summitDepartureSeconds: reducedMotion ? 0 : undefined,
        ...profileFlowContext(store.get(), order),
      }),
    });
  }
  let controller = makeController();

  function resetFlow() {
    const previous = controller.getState();
    controller.dispose();
    controller = makeController();
    clearEdges();
    const next = controller.getState();
    if (previous.screen !== next.screen) ports.screenChanged?.(next);
    for (const listener of [...listeners]) listener(next, previous);
  }

  /** @returns {boolean} True when the loaded stage's session should step this frame. */
  function stepsStage() {
    const state = controller.getState();
    return isSimulationRunning(state) || isHeld(state.screen);
  }

  return {
    get state() {
      return controller.getState();
    },
    /** True while the loaded stage's session steps: playing, the immunity lap, or a held screen. */
    get stepping() {
      return stepsStage();
    },
    /** True while a stage load is covering the screen or waiting for its first rendered frame. */
    get loading() {
      return loader.busy;
    },
    dispatch,
    /** @param {(state: FlowState, previous: FlowState) => void} listener After ordered effects, including saves. */
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** @param {string | null} [directStageId] Prepares the click-to-play gate without activating it. */
    prepare(directStageId = null) {
      resetFlow();
      dispatch({ type: 'booted', webgl: true, directStageId });
    },
    /**
     * Starts the flow over and enters stageId through the direct-stage shortcut for development stage switches.
     * Normal Play follows the profile screens through dispatch.
     * @param {string} stageId
     */
    boot(stageId) {
      resetFlow();
      dispatch({ type: 'booted', webgl: true, directStageId: stageId });
      dispatch({ type: 'activate' });
    },
    /**
     * Frame start: advances the flow's timers (held on screens without a view) and the stage loader, which may
     * replace the loaded stage.
     * @param {number} seconds Real frame seconds.
     */
    beginFrame(seconds) {
      // Other screens return the same state for a tick; skipping it avoids rebuilding the flow context every frame.
      if (stateTicks(controller.getState())) dispatch({ type: 'tick', seconds });
      loader.update(seconds);
    },
    /**
     * Latches fresh simulation edges until a fixed step consumes them. Presses made while the session does not
     * step (victory, curtain) are dropped.
     * @param {{ restart: boolean, interact: boolean }} actions
     */
    latch(actions) {
      if (!stepsStage()) return;
      edges = { restart: edges.restart || actions.restart, interact: edges.interact || actions.interact };
    },
    /** @returns {SimulationEdges} The latched edges, cleared for the next step. */
    takeEdges() {
      const taken = edges;
      clearEdges();
      return taken;
    },
    clearEdges,
    /**
     * Sends a stage's session events of this frame to the flow; the flow decides whether a completion counts.
     * @param {readonly SessionEvent[]} events
     * @param {string} stageId The stage that produced them.
     */
    stageEvents(events, stageId) {
      if (events.some((event) => event.type === 'completed')) dispatch({ type: 'stageCompleted', stageId });
    },
    /** Frame end, after rendering: reports a stage that has now been drawn once. */
    afterRender() {
      loader.afterRender();
    },
    dispose() {
      loader.dispose();
      controller.dispose();
      listeners.clear();
    },
  };
}
