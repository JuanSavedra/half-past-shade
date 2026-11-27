import * as THREE from 'three';
import { CLOCK, FLOW, QUALITY, VIEW, SIM, CRT, ENDING, SHADOW_PORTAL } from '../config.js';
import { applyPortalPose } from '../fx/shadow-portals.js';
import { resetAccumulator } from './fixed-step.js';
import { frameSteps } from './pause.js';
import { createQualityState, holdQuality, parseQualityMode, sampleFrame } from './quality.js';
import { createSceneManager, LevelLoadError } from './scene-manager.js';
import { disposeObject3D } from './dispose.js';
import { createKeyboard } from '../input/keyboard.js';
import { applyBindingOverrides } from '../input/bindings.js';
import { inputPrefsFromSettings } from './settings.js';
import { createStageHints } from './stage-hints.js';
import { createGamepadSource } from '../input/gamepad.js';
import { createActionMemory, clearActionLatch, resolveActions } from '../input/actions.js';
import { cameraRelativeMovement, createPlayer } from '../player/movement.js';
import { levelRegistry } from '../level/registry.js';
import { assertValidLevel, validateLevel } from '../level/validate.js';
import { compileLevel } from '../level/compile.js';
import { previousStageIds } from '../game/campaign.js';
import * as progress from '../game/progress.js';
import { createSession, stepSession } from '../game/session.js';
import { beginImmunityLap, createEndingSession, createLapWorld } from '../game/ending.js';
import { stageRuleOverrides } from '../game/rules.js';
import { EVENT, hasEvent } from '../game/events.js';
import { createRewindPrompt, stepRewindPrompt, REWIND_CARD_FLAG } from '../game/rewind-prompt.js';
import { clockHour } from '../time/clock.js';
import { buildLevelView } from '../world/scene-builder.js';
import { createDaylight } from '../world/daylight.js';
import { createNightSky } from '../world/night-sky.js';
import { mapSessionEvents } from '../audio/dispatch.js';
import { mapFootsteps } from '../audio/footsteps.js';
import { clockAudioDirection } from '../audio/clock.js';
import { ambienceForLighting } from '../audio/ambience.js';
import { createCreatureModel } from '../player/model.js';
import { createSplashEffects } from '../fx/splashes.js';
import { createCrumbleEffects } from '../fx/crumble.js';
import { createPostprocess } from '../fx/postprocess.js';
import { parseCrtOverride, resolveCrtEnabled } from '../fx/crt-settings.js';
import { resolveShadowStyle } from '../shadow/style.js';
import { createGameplayFeedback } from '../fx/gameplay-feedback.js';
import { createHud } from '../ui/hud.js';
import { createCurtain } from '../ui/curtain.js';
import { createAnnouncer } from '../ui/announcer.js';
import { stageCard, stageCardText } from '../ui/stage-card.js';
import { COPY } from '../ui/copy.js';
import { createStageLifecycle } from './stage-lifecycle.js';
import {
  createGraphicsRecovery,
  isGraphicsReady,
  pauseEventForContextLoss,
  reduceGraphicsRecovery,
} from './graphics-recovery.js';
import { fatalCopyKey } from './fatal.js';
import { createGraphicsNotice } from '../ui/graphics-notice.js';
import { mountFatal } from '../ui/screens/fatal.js';
import { createDebugOverlay } from '../debug/overlay.js';
import { attachLightImmunityShortcut } from '../debug/temporary/light-immunity.js';
import { createPerfProbe } from '../debug/perf-probe.js';
import { formatDevHour, parseDevParams, resolveDevHour } from '../dev/params.js';
import { fastForwardSession, isPositionClear } from '../dev/carry-over.js';
import { parseLevelUpdate } from '../dev/level-update.js';

/**
 * Development-only start overrides for loadLevel.
 * @typedef {{ hour?: number, rawHour?: string, position?: import('../types.js').Point2 }} DevStart
 */

/**
 * @typedef {{ deltaSeconds: number, raw: import('../input/actions.js').RawInputState,
 *   running: boolean, pausePressed: boolean, hintPressed: boolean, gamepadDisconnected: boolean }} AppFrame
 */

/**
 * Application shell: renderer, persistent scene objects, input, the fixed-step loop, and the stage lifecycle
 * (completion → victory card → curtain → next stage) driven by the screen flow. Stages are loaded and disposed
 * through the scene manager, always behind the closed curtain.
 * @param {HTMLCanvasElement} canvas
 * @param {{ saveStore: import('../types.js').SaveStore, settingsService: import('./settings.js').SettingsService,
 *   hasScreenView?: (screen: import('../types.js').FlowScreen) => boolean,
 *   audio?: ReturnType<typeof import('../audio/engine.js').createAudioEngine> }} options The save store created and loaded by the
 *   bootstrap; stage completions are recorded in its active profile.
 */
export function createApp(canvas, { saveStore, settingsService, hasScreenView, audio }) {
  /** @type {HTMLElement[]} */
  const messages = [];

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  } catch (error) {
    // The flow and the screen host never start without a renderer, so the fatal screen is mounted directly.
    canvas.inert = true;
    mountFatal(document.querySelector('#ui-root') ?? document.body, { message: COPY[fatalCopyKey('webgl')] });
    throw error;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  // Automatic quality (or ?quality=high|low) and the ?perf console probe; neither ever touches the simulation.
  let quality = createQualityState(
    parseQualityMode(window.location.search),
    Math.min(window.devicePixelRatio, VIEW.maxPixelRatio),
  );
  const perfProbe = createPerfProbe(renderer, { search: window.location.search });

  if (import.meta.env.DEV) {
    try {
      for (const id of levelRegistry.allIds) assertValidLevel(levelRegistry.getLevel(id));
    } catch (error) {
      const message = document.createElement('pre');
      message.className = 'dev-error';
      message.textContent = error instanceof Error ? error.message : String(error);
      document.body.append(message);
      messages.push(message);
      console.error(error);
      renderer.dispose();
      throw error;
    }
  }

  const postprocess = createPostprocess(renderer);
  const crtOverride = import.meta.env.DEV ? parseCrtOverride(window.location.search) : null;
  let qualityAllowsCrt = quality.allowsCrt;
  let shadowStyle = resolveShadowStyle(false);
  /** @param {import('../types.js').Settings} settings */
  function applySettings(settings) {
    shadowStyle = resolveShadowStyle(settings.highContrast);
    postprocess.setEnabled(
      resolveCrtEnabled({
        setting: settings.crt,
        buildDefault: CRT.enabledByDefault,
        override: crtOverride,
        qualityAllowsCrt,
      }),
    );
  }
  applySettings(settingsService.get());
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9bcaa, 72, 140);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 250);
  const daylight = createDaylight(scene, renderer);
  const nightSky = createNightSky(scene);
  const creature = createCreatureModel();
  const splashEffects = createSplashEffects();
  const crumbleEffects = createCrumbleEffects();
  const feedback = createGameplayFeedback(canvas, camera);
  scene.add(creature.root, splashEffects.root, crumbleEffects.root);
  // Three.js compiles a material on its first visible frame, which stalls mid-play on hidden layers (moonlight,
  // lamp pools, high-contrast outlines, the night sky). Compiling the whole scene up front, hidden objects
  // included, moves that cost behind the curtain.
  function precompile() {
    try {
      postprocess.compile(scene, camera);
    } catch (error) {
      console.error(error);
    }
  }
  const hud = createHud(canvas);
  const curtain = createCurtain();
  const announcer = createAnnouncer();
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const debug = import.meta.env.DEV
    ? createDebugOverlay(scene, {
        stages: levelRegistry.allIds.map((id) => levelRegistry.getLevel(id)),
        onSelectStage(levelId) {
          // Starts the flow over at that stage: fresh state behind the curtain, any pending stage change replaced.
          lifecycle.boot(levelId);
        },
      })
    : null;
  let bindings = applyBindingOverrides(settingsService.get().bindings);
  hud.setBindings(bindings);
  let prefs = inputPrefsFromSettings(settingsService.get());
  let actionMemory = createActionMemory();
  const unsubscribeSettings = settingsService.subscribe((settings, changed) => {
    if (changed.includes('crt') || changed.includes('highContrast')) applySettings(settings);
    if (changed.includes('crt')) precompile();
    if (changed.includes('bindings')) {
      bindings = applyBindingOverrides(settings.bindings);
      keyboard.setBindings(bindings);
      gamepad.clear();
      hud.setBindings(bindings);
      actionMemory = clearActionLatch(actionMemory);
    }
    if (changed.includes('shiftMode')) {
      prefs = inputPrefsFromSettings(settings);
      actionMemory = clearActionLatch(actionMemory);
    }
  });
  const keyboard = createKeyboard(bindings);
  const gamepad = createGamepadSource();

  // Development only: live-edited level JSON, keyed by id, used by every later load of that id.
  /** @type {Map<string, import('../types.js').Level>} */
  const levelOverrides = new Map();
  const devParams = import.meta.env.DEV ? parseDevParams(window.location.search) : null;
  /** @type {{ levelId: string, raw: string } | null} */
  let pendingDevHour = null;
  if (import.meta.env.DEV && devParams) {
    if (devParams.unlockAll) console.info('[dev] ?unlockAll=1 has no effect yet');
  }
  const managerRegistry = import.meta.env.DEV
    ? {
        has: (/** @type {string} */ id) => levelRegistry.has(id),
        getEntry: (/** @type {string} */ id) => levelRegistry.getEntry(id),
        getLevel: (/** @type {string} */ id) => levelOverrides.get(id) ?? levelRegistry.getLevel(id),
      }
    : levelRegistry;

  const hintDeps = {
    getBindings: () => bindings,
    isNoticeEnabled: () => settingsService.get().hintNotice !== false,
  };
  let stageHints = null;
  let rewindPrompt = null;
  // True while a lost graphics context rebuilds the current view: the stage attempt (and its hints) carries over.
  let rebuildingView = false;
  const sceneManager = createSceneManager({
    registry: managerRegistry,
    previousStageIds: (levelId) => previousStageIds(levelRegistry.order, levelId),
    validateLevel,
    compileLevel,
    buildView(stage) {
      const kept = rebuildingView ? stageHints : null;
      stageHints = null;
      // An attempt belongs to a loaded stage, independently of world resets and saved progress.
      const attempt = kept ?? createStageHints(stage.levelId, hintDeps);
      const view = buildLevelView(stage, {
        reducedMotion,
        scene,
        camera,
        hud,
        hintsPort: attempt.port,
        requestHint() {
          lifecycle.dispatch({ type: 'hint' });
        },
        announce: announcer.say,
        getControls: () => ({ bindings, shiftMode: prefs.shiftMode, inputDevice }),
        onControlsChange: (listener) =>
          settingsService.subscribe((_settings, changed) => {
            if (changed.includes('bindings') || changed.includes('shiftMode')) listener();
          }),
      });
      stageHints = attempt;
      return view;
    },
  });

  let session;
  /** @type {import('../types.js').World | null} */
  let activeWorld = null;
  let inputDevice = 'keyboard';
  let previousTime;
  let elapsedSeconds = 0;
  let accumulator = resetAccumulator();
  let simulationRunning = false;
  let simulationChanged = false;
  /** @type {Set<(frame: AppFrame) => void>} */
  const frameListeners = new Set();
  // True from a stage load until the end of that frame: the arrival frame runs no fixed steps.
  let stageEntered = false;

  // Clears fixed-step timing so the next frame runs zero steps.
  // Pause and resume both discard carried frame time.
  function resetFrameTiming() {
    accumulator = resetAccumulator();
    previousTime = undefined;
  }

  function clearInput() {
    audio?.setClock(0);
    feedback.reset();
    keyboard.clear();
    gamepad.clear();
    actionMemory = clearActionLatch(actionMemory);
  }

  function setSimulationRunning(running) {
    if (simulationRunning === running) return;
    simulationRunning = running;
    if (!running) lifecycle.clearEdges();
    simulationChanged = true;
    clearInput();
    resetFrameTiming();
  }

  function focusGame() {
    window.focus();
    canvas.focus({ preventScroll: true });
  }

  const viewportSize = () => [Math.max(window.innerWidth, 1), Math.max(window.innerHeight, 1)];
  const current = () => sceneManager.current;
  const hourOf = () => clockHour(session.clock, activeWorld.time);

  function resize() {
    const [width, height] = viewportSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio, quality.pixelRatioCap));
    renderer.setSize(width, height);
    feedback.measure();
    postprocess.setSize(width, height, renderer.getPixelRatio());
    current()?.view.cameraRig.resize(width, height);
    quality = holdQuality(quality, QUALITY.warmupSeconds);
  }

  /**
   * Feeds the raw frame time to the quality controller. A pixel ratio downgrade resizes the drawing buffer; the last
   * step turns the optional CRT filter off without changing the player's saved option.
   * @param {number} frameMs
   */
  function sampleQuality(frameMs) {
    const next = sampleFrame(quality, frameMs);
    if (next === quality) return;
    const resized = next.pixelRatioCap !== quality.pixelRatioCap;
    const crtChanged = next.allowsCrt !== quality.allowsCrt;
    quality = next;
    if (resized) resize();
    if (crtChanged) setQualityAllowsCrt(quality.allowsCrt);
  }

  function onVisibilityChange() {
    resetFrameTiming();
    if (document.visibilityState === 'visible') quality = holdQuality(quality, QUALITY.warmupSeconds);
  }

  /** @param {import('../types.js').PlayerState} state */
  function resetPresentation(state) {
    splashEffects.reset();
    crumbleEffects.reset();
    creature.reset(state);
    elapsedSeconds = 0;
    current().view.cameraRig.snap(state);
  }

  /**
   * Development only: moves a fresh session to the requested hour and position.
   * @param {string} levelId
   * @param {import('../types.js').World} world
   * @param {import('../types.js').Session} base
   * @param {DevStart} devStart
   * @returns {{ session: import('../types.js').Session, positionKept: boolean }}
   */
  function applyDevStart(levelId, world, base, devStart) {
    const { min, max } = world.time ?? CLOCK.defaultWindow;
    let requested = devStart.hour;
    if (devStart.rawHour !== undefined) {
      const resolved = resolveDevHour(devStart.rawHour, { min, max });
      if (resolved.warning) console.warn(`[dev] ${resolved.warning}`);
      requested = resolved.hour ?? undefined;
    }
    const target = Math.min(Math.max(requested ?? min, min), max);
    let next = base;
    if (target > min) {
      const advanced = fastForwardSession({ ...base, phase: 'alive' }, world, target);
      if (advanced.ok) next = advanced.session;
      else
        console.warn(
          `[level-hmr] ${levelId}: start is not safe up to ${formatDevHour(target)}; starting at window.min`,
        );
    }
    const position = devStart.position;
    const positionKept = position !== undefined && isPositionClear(position, world, clockHour(next.clock, world.time));
    // createPlayer clears transient flags left by the fast-forward, such as timeMode.
    return {
      session: {
        ...next,
        phase: base.phase,
        spawnElapsed: base.spawnElapsed,
        player: createPlayer(positionKept ? position : next.player),
      },
      positionKept,
    };
  }

  /**
   * Loads a stage with a fresh session at its window start and clears input, effects, and pending
   * simulation edges. Development builds may start at another hour or position. Only `options.immune`
   * loads the stage without light death; every other load, including campaign advances, is lethal.
   * @param {string} levelId
   * @param {DevStart} [devStart]
   * @param {import('../types.js').StageLoadOptions} [options]
   * @returns {{ positionKept: boolean }}
   * @throws {LevelLoadError} when the level is unknown or invalid; the current stage stays loaded.
   */
  function loadLevel(levelId, devStart, options) {
    feedback.reset();
    feedback.invalidateLabel();
    let start = devStart;
    if (import.meta.env.DEV && !start && pendingDevHour?.levelId === levelId) start = { rawHour: pendingDevHour.raw };
    const stage = sceneManager.load(levelId);
    activeWorld = stage.world;
    hud.setEndingMode(null);
    // A resumed first ending starts from the final stage's completed session at its reunion point.
    session =
      options?.ending === true && stage.world.ending
        ? createEndingSession(stage.world)
        : createSession(stage.world, {
            ruleOverrides: stageRuleOverrides(options),
            spawnSeconds: reducedMotion ? 0 : SHADOW_PORTAL.spawnSeconds,
            spawnDelaySeconds: reducedMotion ? 0 : FLOW.curtainOpenSeconds,
          });
    rewindPrompt = createRewindPrompt(stage.level, {
      seen: progress.getFlag(progress.getActiveProfile(saveStore.get()), REWIND_CARD_FLAG),
    });
    let positionKept = false;
    if (import.meta.env.DEV && start) {
      pendingDevHour = null;
      ({ session, positionKept } = applyDevStart(levelId, stage.world, session, start));
    }
    accumulator = resetAccumulator();
    lifecycle.clearEdges();
    stageEntered = true;
    keyboard.clear();
    actionMemory = clearActionLatch(actionMemory);
    stage.view.cameraRig.resize(...viewportSize());
    resetPresentation(session.player);
    daylight.update(session.lighting);
    stage.view.update({
      session,
      deltaSeconds: 0,
      instant: true,
      shadowStyle,
      exit: activeWorld.exit,
      ending: options?.ending === true,
      reunionProgress: options?.ending ? 0 : null,
    });
    nightSky.update(session.lighting, camera, daylight.skyColor);
    precompile();
    hud.update({
      session,
      hour: hourOf(),
      advancingTime: false,
      events: [],
      hints: stageHints.port.get().view,
      rewindPrompt,
    });
    debug?.setStage(levelId);
    quality = holdQuality(quality, QUALITY.warmupSeconds);
    return { positionKept };
  }

  function logLoadError(error) {
    if (error instanceof LevelLoadError)
      console.error(`Level "${error.levelId}" failed to load (${error.reason})`, error.details);
    else console.error(error);
  }

  function unloadLevel() {
    activeWorld = null;
    hud.setEndingMode(null);
    sceneManager.unload();
    nightSky.clear();
    stageHints = null;
    rewindPrompt = null;
    session = undefined;
    creature.root.visible = false;
    splashEffects.reset();
    crumbleEffects.reset();
    elapsedSeconds = 0;
    lifecycle.clearEdges();
    clearInput();
    resetFrameTiming();
  }

  /** The title shows the first island frozen at its window start, as at boot. */
  function showTitleBackdrop() {
    unloadLevel();
    try {
      loadLevel(levelRegistry.defaultLevelId);
    } catch (error) {
      logLoadError(error);
      lifecycle.dispatch({ type: 'fatal', reason: 'stageLoad' });
    }
  }

  /** Runtime quality cap; keeps the saved player preference intact. @param {boolean} allowed */
  function setQualityAllowsCrt(allowed) {
    if (qualityAllowsCrt === (allowed !== false)) return;
    qualityAllowsCrt = allowed !== false;
    applySettings(settingsService.get());
    precompile();
  }

  /** @returns {import('../debug/readout.js').DebugSaveInfo} */
  function debugSaveInfo() {
    const save = saveStore.get();
    return {
      status: saveStore.status,
      persistent: saveStore.persistent,
      dirty: saveStore.dirty,
      version: save?.version ?? null,
      activeSlot: save?.activeSlot ?? null,
    };
  }

  /** @param {string} stageId */
  function cardOf(stageId) {
    return stageCard(stageId, levelRegistry.getEntry(stageId)?.number ?? null);
  }

  const lifecycle = createStageLifecycle({
    store: saveStore,
    order: levelRegistry.order,
    finalStageId: levelRegistry.plannedOrder[levelRegistry.plannedOrder.length - 1],
    closeSeconds: reducedMotion ? 0 : FLOW.curtainCloseSeconds,
    reducedMotion,
    hasView: hasScreenView,
    portalExitSeconds: reducedMotion ? 0 : SHADOW_PORTAL.exitSeconds,
    curtain,
    loadLevel: (stageId, options) => loadLevel(stageId, undefined, options),
    ports: {
      screenChanged(state) {
        if (
          [
            'fatal',
            'paused',
            'title',
            'levelSelect',
            'options',
            'storyPages',
            'reunion',
            'summitDeparture',
            'immunityLap',
            'credits',
          ].includes(state.screen)
        )
          curtain.hideCard();
      },
      stageEntering: (stageId) => curtain.showCard(cardOf(stageId)),
      stageShown: (stageId) => announcer.say(stageCardText(cardOf(stageId))),
      announce(key) {
        if (key === 'stageCleared') announcer.say(COPY.victory.announce);
        else if (COPY.announce[key]) announcer.say(COPY.announce[key]);
      },
      clearInput,
      showHint() {
        stageHints?.port.requestOpen();
      },
      resetFrameTiming,
      flushSettings: settingsService.flush,
      unloadStage: showTitleBackdrop,
      playReunion(stageId) {
        const stage = current();
        if (stage?.levelId !== stageId || !stage.view.ending) {
          if (import.meta.env.DEV) console.warn(`[flow] stage "${stageId}" declares no ending`);
          return;
        }
        stage.view.ending.startReunion(session.player);
        splashEffects.reset();
        clearInput();
        resetFrameTiming();
        announcer.say(COPY.ending.reunionLive);
      },
      beginImmunityLap(stageId) {
        const stage = current();
        if (stage?.levelId !== stageId || !stage.world.ending) {
          if (import.meta.env.DEV) console.warn(`[flow] stage "${stageId}" has no ending; loading an immune session`);
          return false;
        }
        ({ session, world: activeWorld } = beginImmunityLap(session, stage.world));
        stage.view.ending.startLap();
        hud.setEndingMode('lap');
        return true;
      },
      commitFailed: (result) => console.warn('[save] completion not persisted', result.ok ? '' : result.reason),
      loadFailed(error, stageId) {
        console.error(`[flow] stage "${stageId}" failed to load`);
        logLoadError(error);
      },
    },
  });

  // Lost WebGL context: the simulation, flow timers, stage loader, and drawing stay frozen until the browser restores
  // the context; then the stage view is rebuilt over the same session. Too long or too many losses go fatal.
  let recovery = createGraphicsRecovery();
  const graphicsNotice = createGraphicsNotice(document.body, COPY.graphicsRestoring);

  /** @param {import('./graphics-recovery.js').GraphicsRecoveryEvent} event */
  function applyRecovery(event) {
    const result = reduceGraphicsRecovery(recovery, event);
    recovery = result.state;
    for (const effect of result.effects) {
      if (effect.type === 'suspend') {
        clearInput();
        resetFrameTiming();
        graphicsNotice.show();
        const pause = pauseEventForContextLoss(lifecycle.state);
        if (pause) lifecycle.dispatch(pause);
      } else if (effect.type === 'rebuild') {
        try {
          rebuildStageView();
        } catch (error) {
          console.error(error);
          applyRecovery({ type: 'rebuildFailed' });
        }
      } else if (effect.type === 'fail') {
        // Stop the loop before the flow reacts, so no frame draws or steps under the fatal screen.
        renderer.setAnimationLoop(null);
        clearInput();
        graphicsNotice.hide();
        lifecycle.dispatch({ type: 'fatal', reason: effect.reason });
      }
    }
  }

  /** Rebuilds the stage view for a restored context; persistent objects are uploaded again by three.js. */
  function rebuildStageView() {
    const stage = current();
    if (stage && session) {
      rebuildingView = true;
      try {
        sceneManager.rebuildView();
      } finally {
        rebuildingView = false;
      }
      const { view } = stage;
      view.cameraRig.resize(...viewportSize());
      view.cameraRig.snap(session.player);
      // The ending presentation lives in the view: restart it where the flow is.
      const lapActive = activeWorld !== stage.world;
      const endingPages = lifecycle.state.screen === 'storyPages' && lifecycle.state.storySet === 'ending';
      const summitDeparture = lifecycle.state.screen === 'summitDeparture';
      if (view.ending && (lapActive || lifecycle.state.screen === 'reunion' || endingPages || summitDeparture)) {
        view.ending.startReunion(session.player);
        if (lapActive) view.ending.startLap();
      }
      daylight.update(session.lighting);
      // Restoring the context resets the renderer's clear color even when the cached lighting has not changed.
      renderer.setClearColor(daylight.skyColor);
      view.update({
        session,
        deltaSeconds: 0,
        instant: true,
        shadowStyle,
        exit: activeWorld.exit,
        ending: !lapActive && (lifecycle.state.screen === 'reunion' || endingPages || summitDeparture),
        reunionProgress:
          endingPages || summitDeparture ? 1 : Math.min(1, lifecycle.state.elapsed / FLOW.reunionSeconds),
        summitProgress: summitDeparture ? Math.min(1, lifecycle.state.elapsed / FLOW.summitDepartureSeconds) : null,
      });
      nightSky.update(session.lighting, camera, daylight.skyColor);
    }
    resize();
    precompile();
    resetFrameTiming();
    clearInput();
    graphicsNotice.hide();
  }

  /** @param {Event} event */
  function onContextLost(event) {
    // Required for the browser to try restoring the context.
    event.preventDefault();
    applyRecovery({ type: 'lost' });
  }

  function onContextRestored() {
    applyRecovery({ type: 'restored' });
  }

  const FEEDBACK_SCREENS = ['departing', 'victory', 'reunion'];

  /** @param {AppFrame} frame */
  function notifyFrame(frame) {
    for (const listener of [...frameListeners]) {
      try {
        listener(frame);
      } catch (error) {
        console.error(error);
      }
    }
  }

  // True while an opaque menu image covers the canvas: the frame still runs, but nothing is drawn.
  let sceneHidden = false;

  function frame(time) {
    const rawSeconds = previousTime === undefined ? 0 : (time - previousTime) / 1000;
    previousTime = time;
    if (!isGraphicsReady(recovery)) {
      // Only visible frames count toward the restore timeout; nothing reads input, steps, ticks, or draws.
      applyRecovery({ type: 'tick', seconds: rawSeconds });
      return;
    }
    frameBody(rawSeconds);
    perfProbe?.frame(rawSeconds * 1000, quality, current()?.levelId ?? '-');
  }

  /** @param {number} rawSeconds Time since the previous frame, before the render cap. */
  function frameBody(rawSeconds) {
    const renderSeconds = Math.min(rawSeconds, VIEW.maxFrameDelta);
    // Flow timers, then the stage loader, which swaps stages only behind the closed curtain.
    lifecycle.beginFrame(document.hidden ? 0 : renderSeconds);
    const stage = current();
    // Menu input remains available after Title unloads the active stage.
    const keys = keyboard.snapshot();
    const pad = gamepad.snapshot();
    const raw = { ...keys, gamepad: pad.state, focusLost: keys.focusLost || pad.disconnected };
    if (keys.keys.pressed.size) inputDevice = 'keyboard';
    else if (pad.state?.pressedButtons.size || pad.state?.pressedAxes.size) inputDevice = 'gamepad';
    const stepping = simulationRunning && lifecycle.stepping && stage !== null && session !== undefined;
    const actions = stepping ? resolveActions(raw, bindings, prefs, actionMemory) : null;
    if (actions) actionMemory = actions.memory;
    const pausePressed = Boolean(actions?.pause);
    const hintPressed = Boolean(actions?.hint);
    const gamepadDisconnected = stepping && pad.disconnected;
    const frameRunning = stepping && !pausePressed && !hintPressed && !gamepadDisconnected;
    // Only frames of a running stage say anything about the game's cost (not the curtain, menus, or pause).
    if (frameRunning && !stageEntered) sampleQuality(rawSeconds * 1000);
    if (bindings.debug.some((binding) => binding.device === 'keyboard' && raw.keys.pressed.has(binding.code)))
      debug?.toggle();
    if (stage === null || session === undefined) {
      audio?.setAmbience('ambienceMorning');
      audio?.update();
      // No stage yet (first load pending) or the last build failed: render the persistent objects only.
      notifyFrame({
        deltaSeconds: renderSeconds,
        raw,
        running: false,
        pausePressed: false,
        hintPressed: false,
        gamepadDisconnected: false,
      });
      if (!sceneHidden) postprocess.render(scene, camera);
      lifecycle.afterRender();
      return;
    }
    // Restart and interact presses wait in the lifecycle until a fixed step consumes them once: only the first
    // substep of a frame receives them, so one press never toggles a lamp twice on a slow frame. Presses made
    // while the stage does not step (victory card, curtain) are dropped.
    if (frameRunning && actions) lifecycle.latch(actions);
    const plan = frameSteps(
      frameRunning && !stageEntered && !simulationChanged,
      accumulator,
      rawSeconds,
      SIM.stepSeconds,
      SIM.maxSubsteps,
    );
    const steps = plan.steps;
    accumulator = plan.acc;
    const timeDirection = actions?.timeDirection ?? 0;
    const timeMode = timeDirection !== 0;
    const movement = {
      ...cameraRelativeMovement(actions?.move ?? { x: 0, y: 0 }, stage.view.cameraRig.yaw),
      timeMode,
    };
    /** @type {import('../types.js').SessionEvent[]} */
    const frameEvents = [];
    let rewindCardShown = false;
    const previousDistance = session.player.distance;
    for (let i = 0; i < steps; i += 1) {
      const edges = i === 0 ? lifecycle.takeEdges() : { restart: false, interact: false };
      const input = { movement, timeDirection, ...edges };
      const result = stepSession(session, input, SIM.stepSeconds, activeWorld);
      const prompt = stepRewindPrompt(rewindPrompt, session, result.session, result.events);
      rewindPrompt = prompt.state;
      rewindCardShown ||= prompt.shown;
      session = result.session;
      frameEvents.push(...result.events);
    }
    // Storage writes are synchronous: keep them out of the fixed-step loop, still in the frame the card appears.
    if (rewindCardShown) {
      saveStore.update((save, now) => progress.setFlag(save, REWIND_CARD_FLAG, true, now));
      saveStore.commitIfDirty();
    }
    stageHints.step(frameEvents);
    audio?.handle(mapSessionEvents(frameEvents));
    // Same frame as the event and before rendering, so the completion is saved before any victory animation.
    lifecycle.stageEvents(frameEvents, stage.levelId);
    const resetThisFrame = stageEntered || hasEvent(frameEvents, EVENT.reset);
    if (resetThisFrame || hasEvent(frameEvents, EVENT.died)) actionMemory = clearActionLatch(actionMemory);

    const { player: state, lighting, phase, deathElapsed } = session;
    // The title image depicts daytime; paused/active stages retain their actual sun state.
    audio?.setAmbience(sceneHidden ? 'ambienceMorning' : ambienceForLighting(lighting));
    for (const event of frameEvents) {
      if (event.type === EVENT.died) {
        splashEffects.reset();
        crumbleEffects.start(state);
      } else if (event.type === EVENT.reset) {
        resetPresentation(state);
      }
    }
    const alive = phase !== 'dying';
    const advancingTime = frameRunning && phase === 'alive' && timeMode && !resetThisFrame;
    const hour = hourOf();
    audio?.setClock(
      clockAudioDirection(
        timeDirection,
        hour,
        activeWorld.time ?? CLOCK.defaultWindow,
        frameRunning &&
          lifecycle.stepping &&
          phase === 'alive' &&
          !resetThisFrame &&
          !hasEvent(frameEvents, EVENT.died),
      ),
    );
    const presentationSeconds = frameRunning && lifecycle.stepping ? renderSeconds : 0;
    const endingPages = lifecycle.state.screen === 'storyPages' && lifecycle.state.storySet === 'ending';
    const summitDeparture = lifecycle.state.screen === 'summitDeparture';
    const summitProgress = summitDeparture
      ? THREE.MathUtils.clamp(lifecycle.state.elapsed / FLOW.summitDepartureSeconds, 0, 1)
      : null;
    const reunionProgress =
      lifecycle.state.screen === 'reunion'
        ? THREE.MathUtils.clamp(lifecycle.state.elapsed / FLOW.reunionSeconds, 0, 1)
        : endingPages || summitDeparture
          ? 1
          : null;
    const returning =
      reunionProgress === null || endingPages || summitDeparture
        ? null
        : Math.min(1, lifecycle.state.elapsed / SHADOW_PORTAL.spawnSeconds);
    const departure =
      phase === 'complete' && reunionProgress === null
        ? lifecycle.state.screen === 'departing'
          ? Math.min(1, lifecycle.state.elapsed / SHADOW_PORTAL.exitSeconds)
          : 1
        : null;
    elapsedSeconds += presentationSeconds;
    daylight.update(lighting);
    stage.view.update({
      session,
      deltaSeconds: presentationSeconds,
      instant: resetThisFrame,
      shadowStyle,
      reunionProgress,
      summitProgress,
      departure,
      returning,
      ending: reunionProgress !== null,
      exit: activeWorld.exit,
      feedbackSeconds:
        !document.hidden && (frameRunning || FEEDBACK_SCREENS.includes(lifecycle.state.screen)) ? renderSeconds : 0,
    });
    nightSky.update(lighting, camera, daylight.skyColor);
    creature.root.visible = alive;
    const lapActive = activeWorld !== stage.world;
    const summitPose = summitDeparture ? stage.view.ending?.departurePose(state, summitProgress) : null;
    const meetingProgress =
      reunionProgress === null
        ? 0
        : THREE.MathUtils.clamp(
            (reunionProgress - ENDING.reunion.descentEnd) / (ENDING.reunion.meetingEnd - ENDING.reunion.descentEnd),
            0,
            1,
          );
    creature.setEndingPose({
      warmth: lapActive ? 1 : meetingProgress,
      squash: reducedMotion ? 0 : (summitPose?.squash ?? Math.sin(meetingProgress * Math.PI) * ENDING.reunion.squash),
      airborne: summitPose?.airborne ?? false,
    });
    creature.update(
      summitPose?.player ?? state,
      summitDeparture ? lifecycle.state.elapsed : elapsedSeconds,
      summitDeparture && !reducedMotion && !document.hidden ? renderSeconds : presentationSeconds,
    );
    applyPortalPose(creature.root, {
      player: state,
      spawning: phase === 'spawning',
      spawnProgress: session.spawnSeconds > 0 ? session.spawnElapsed / session.spawnSeconds : 1,
      departure,
      returning,
      exit: activeWorld.exit,
      reducedMotion,
    });
    if (summitPose) creature.root.position.y = summitPose.height;
    audio?.handle(
      mapFootsteps(
        previousDistance,
        state,
        frameRunning &&
          lifecycle.stepping &&
          phase === 'alive' &&
          !resetThisFrame &&
          !hasEvent(frameEvents, EVENT.died),
      ),
    );
    splashEffects.root.visible = !summitDeparture;
    splashEffects.update(state, presentationSeconds, alive);
    crumbleEffects.update(deathElapsed);
    hud.update({ session, hour, advancingTime, events: frameEvents, hints: stageHints.port.get().view, rewindPrompt });
    debug?.update({ session, stage: current(), exit: activeWorld.exit, events: frameEvents, save: debugSaveInfo() });
    if (frameRunning && lifecycle.stepping)
      feedback.update({
        session,
        timeDirection,
        events: frameEvents,
        deltaSeconds: renderSeconds,
        instant: resetThisFrame,
        bindings,
        inputDevice,
      });
    else feedback.reset();
    audio?.update();
    notifyFrame({
      deltaSeconds: renderSeconds,
      raw,
      running: stepping,
      pausePressed,
      hintPressed,
      gamepadDisconnected,
    });
    if (!sceneHidden) postprocess.render(scene, camera);
    stageEntered = false;
    simulationChanged = false;
    lifecycle.afterRender();
  }

  /**
   * Development only: applies a saved level JSON file without reloading the page. Invalid edits
   * are reported and leave the current stage and session untouched.
   * @param {{ file: string, text: string }} update
   */
  function applyLevelJson(update) {
    const parsed = parseLevelUpdate(update, (levelId) => levelRegistry.has(levelId));
    if (!parsed.ok) {
      if (parsed.severity === 'warn') console.warn(parsed.message);
      else console.error(parsed.message);
      return;
    }
    const { id, level: json } = parsed;
    const previousOverride = levelOverrides.get(id);
    const restoreOverride = () => {
      if (previousOverride) levelOverrides.set(id, previousOverride);
      else levelOverrides.delete(id);
    };
    levelOverrides.set(id, json);
    if (id !== current()?.levelId) {
      console.info(`[level-hmr] ${id} updated (not loaded)`);
      return;
    }
    // A rebuilt reunion must start from a completed session again, rather than finish over a fresh alive one.
    if (lifecycle.state.screen === 'reunion') {
      lifecycle.boot(id);
      return;
    }
    const wasLap = activeWorld !== current().world;
    const carry =
      session.phase === 'alive'
        ? { hour: hourOf(), position: { x: session.player.x, y: session.player.y } }
        : undefined;
    // A live reload keeps the current stage load's immunity.
    const carryRules = { immune: session.ruleOverrides?.lethalLight === false };
    let positionKept;
    try {
      ({ positionKept } = loadLevel(id, carry, carryRules));
    } catch (error) {
      restoreOverride();
      if (error instanceof LevelLoadError) {
        console.error(`[level-hmr] ${id}: ${error.reason}`, error.details);
        return;
      }
      console.error(`[level-hmr] ${id}: rebuild failed`, error);
      // Compilation failures keep the current stage; only a failed view build leaves none.
      if (current()) return;
      try {
        loadLevel(id, carry, carryRules);
      } catch (retryError) {
        console.error(retryError);
        lifecycle.dispatch({ type: 'fatal', reason: 'stageLoad' });
      }
      return;
    }
    const kept = !carry || positionKept ? '' : ', position reset to start';
    if (wasLap) {
      const stage = current();
      if (!stage.world.ending) {
        lifecycle.boot(id);
        return;
      }
      activeWorld = createLapWorld(stage.world);
      if (!positionKept) session = { ...session, player: createPlayer(activeWorld.start) };
      stage.view.ending.startReunion(session.player);
      stage.view.ending.startLap();
      hud.setEndingMode('lap');
    }
    console.info(`[level-hmr] ${id} reloaded at ${formatDevHour(hourOf())}${kept}`);
  }

  let removeLightImmunityShortcut = () => {};
  const devTools = import.meta.env.DEV
    ? {
        // Enters a stage through the flow and the curtain, like the F1 stage buttons.
        loadLevel: (/** @type {string} */ id) => lifecycle.boot(id),
        levelIds: () => [...levelRegistry.allIds],
        memory: () => ({ ...renderer.info.memory }),
        state: () => ({
          flow: lifecycle.state,
          stageId: current()?.levelId ?? null,
          hour: session ? hourOf() : null,
          phase: session?.phase,
          deathElapsed: session?.deathElapsed,
          player: session ? { x: session.player.x, y: session.player.y } : null,
        }),
        // Manual save checks, e.g. save.store.update((s, now) => save.progress.createProfile(s, 0, '', now)).
        save: { store: saveStore, progress },
        // Simulated context loss and restore for the recovery path.
        loseContext: () => renderer.forceContextLoss(),
        restoreContext: () => renderer.forceContextRestore(),
      }
    : null;

  return {
    /** @param {string | null} [directStageId] Explicit development preview, applied only after activation. */
    start(directStageId = null) {
      window.addEventListener('resize', resize);
      window.addEventListener('blur', resetFrameTiming);
      window.addEventListener('focus', resetFrameTiming);
      document.addEventListener('visibilitychange', onVisibilityChange);
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);
      if (devTools) globalThis.__halfPastShade = devTools;
      if (import.meta.env.DEV) {
        removeLightImmunityShortcut = attachLightImmunityShortcut({
          target: window,
          getGame: () =>
            isGraphicsReady(recovery) &&
            !document.hidden &&
            lifecycle.state.screen === 'playing' &&
            session &&
            activeWorld
              ? { session, world: activeWorld }
              : null,
          onChange(next) {
            session = next;
          },
          log: (message) => console.info(message),
        });
      }
      resize();
      // The first island is a frozen backdrop until the click-to-play gesture and the title's Play action.
      try {
        loadLevel(levelRegistry.defaultLevelId);
        if (import.meta.env.DEV && devParams?.hour && directStageId)
          pendingDevHour = { levelId: directStageId, raw: devParams.hour };
        lifecycle.prepare(directStageId);
        curtain.open({ instant: true });
        curtain.hideCard();
      } catch (error) {
        logLoadError(error);
        lifecycle.dispatch({ type: 'fatal', reason: 'stageLoad' });
      }
      renderer.setAnimationLoop(frame);
    },
    loadLevel,
    applySettings,
    setQualityAllowsCrt,
    /** Skips drawing while something opaque covers the whole canvas. @param {boolean} hidden */
    setSceneHidden(hidden) {
      sceneHidden = hidden;
    },
    get currentLevelId() {
      return current()?.levelId ?? null;
    },
    getHintsPort: () => stageHints?.port ?? null,
    refreshCopy() {
      hud.refreshCopy();
      feedback.invalidateLabel();
      graphicsNotice.setText(COPY.graphicsRestoring);
    },
    flow: lifecycle,
    getBindings: () => bindings,
    onBindingsChange(listener) {
      return settingsService.subscribe((_settings, changed) => {
        if (changed.includes('bindings')) listener(bindings);
      });
    },
    get bindings() {
      return bindings;
    },
    get inputDevice() {
      return inputDevice;
    },
    hud,
    announcer,
    setSimulationRunning,
    clearInput,
    resetFrameTiming,
    unloadLevel,
    focusGame,
    onFrame(listener) {
      frameListeners.add(listener);
      return () => {
        frameListeners.delete(listener);
      };
    },
    save: saveStore,
    dev: import.meta.env.DEV ? { applyLevelJson } : undefined,
    dispose() {
      unsubscribeSettings();
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', resize);
      window.removeEventListener('blur', resetFrameTiming);
      window.removeEventListener('focus', resetFrameTiming);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      graphicsNotice.dispose();
      if (devTools && globalThis.__halfPastShade === devTools) delete globalThis.__halfPastShade;
      removeLightImmunityShortcut();
      lifecycle.dispose();
      frameListeners.clear();
      curtain.dispose();
      announcer.dispose();
      sceneManager.unload();
      keyboard.dispose();
      gamepad.dispose();
      hud.dispose();
      debug?.dispose();
      perfProbe?.dispose();
      daylight.dispose();
      nightSky.dispose();
      feedback.dispose();
      for (const root of [creature.root, splashEffects.root, crumbleEffects.root]) disposeObject3D(root);
      for (const message of messages) message.remove();
      postprocess.dispose();
      renderer.dispose();
    },
  };
}
