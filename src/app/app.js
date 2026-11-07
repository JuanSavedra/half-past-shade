import * as THREE from 'three';
import { CLOCK, FLOW, VIEW, SIM, HINTS, CRT, ENDING, INTERACT_PROMPT } from '../config.js';
import { resetAccumulator } from './fixed-step.js';
import { frameSteps } from './pause.js';
import { createSceneManager, LevelLoadError } from './scene-manager.js';
import { disposeObject3D } from './dispose.js';
import { createKeyboard } from '../input/keyboard.js';
import { applyBindingOverrides } from '../input/bindings.js';
import { formatBindingText } from '../input/binding-labels.js';
import { inputPrefsFromSettings } from './settings.js';
import { createGamepadSource } from '../input/gamepad.js';
import { createActionMemory, clearActionLatch, resolveActions } from '../input/actions.js';
import { cameraRelativeMovement, createPlayer } from '../player/movement.js';
import { levelRegistry } from '../level/registry.js';
import { assertValidLevel, formatLevelErrors, validateLevel } from '../level/validate.js';
import { compileLevel } from '../level/compile.js';
import { previousStageIds } from '../game/campaign.js';
import * as progress from '../game/progress.js';
import { createSession, stepSession } from '../game/session.js';
import { beginImmunityLap, createLapWorld } from '../game/ending.js';
import { stageRuleOverrides } from '../game/rules.js';
import { EVENT, hasEvent } from '../game/events.js';
import { createHintState, stepHints, revealNextHint, getHintView } from '../game/hints.js';
import { createRewindPrompt, stepRewindPrompt, REWIND_CARD_FLAG } from '../game/rewind-prompt.js';
import { clockHour } from '../time/clock.js';
import { buildLevelView } from '../world/scene-builder.js';
import { createDaylight } from '../world/daylight.js';
import { createNightSky } from '../world/night-sky.js';
import { mapSessionEvents } from '../audio/dispatch.js';
import { createCreatureModel } from '../player/model.js';
import { createSplashEffects } from '../fx/splashes.js';
import { createCrumbleEffects } from '../fx/crumble.js';
import { createPostprocess } from '../fx/postprocess.js';
import { parseCrtOverride, resolveCrtEnabled } from '../fx/crt-settings.js';
import { resolveShadowStyle } from '../shadow/style.js';
import { createTimeVignette, resolveTimeFeedback } from '../fx/time-vignette.js';
import { createInteractPrompt, resolveInteractPrompt } from '../fx/interact-prompt.js';
import { createHud } from '../ui/hud.js';
import { createCurtain } from '../ui/curtain.js';
import { createAnnouncer } from '../ui/announcer.js';
import { stageCard, stageCardText } from '../ui/stage-card.js';
import { resolveStageCopy } from '../ui/stage-copy.js';
import { COPY } from '../ui/copy.js';
import { createStageLifecycle } from './stage-lifecycle.js';
import { createDebugOverlay } from '../debug/overlay.js';
import { formatDevHour, parseDevParams, resolveDevHour } from '../dev/params.js';
import { fastForwardSession, isPositionClear } from '../dev/carry-over.js';

/**
 * Development-only start overrides for loadLevel.
 * @typedef {{ hour?: number, rawHour?: string, position?: import('../types.js').Point2 }} DevStart
 * @typedef {object} HintsPort
 * @property {() => {view:import('../game/hints.js').HintView, texts:readonly string[]}} get
 * @property {() => void} revealNext
 * @property {() => void} requestOpen
 * @property {() => boolean} consumeOpenRequest
 * @property {() => boolean} isNoticeEnabled
 */

/**
 * @typedef {{ deltaSeconds: number, raw: import('../input/actions.js').RawInputState,
 *   running: boolean, pausePressed: boolean, gamepadDisconnected: boolean }} AppFrame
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
  const messages = [];
  function showMessage(text, tag = 'p') {
    const message = document.createElement(tag);
    message.className = 'render-error';
    message.textContent = text;
    document.body.append(message);
    messages.push(message);
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
  } catch (error) {
    showMessage(COPY.noWebGL);
    throw error;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;

  if (import.meta.env.DEV) {
    try {
      for (const id of levelRegistry.allIds) assertValidLevel(levelRegistry.getLevel(id));
    } catch (error) {
      showMessage(error instanceof Error ? error.message : String(error), 'pre');
      console.error(error);
      renderer.dispose();
      throw error;
    }
  }

  const postprocess = createPostprocess(renderer);
  const crtOverride = import.meta.env.DEV ? parseCrtOverride(window.location.search) : null;
  let qualityAllowsCrt = true;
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
  const interactPrompt = createInteractPrompt(canvas);
  const timeVignette = createTimeVignette(canvas);
  const promptPoint = new THREE.Vector3();
  let canvasRect = canvas.getBoundingClientRect();
  let promptLabel = '',
    promptBindings = null,
    promptDevice = null;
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
  hud.setPauseBindings(bindings);
  let prefs = inputPrefsFromSettings(settingsService.get());
  let actionMemory = createActionMemory();
  const unsubscribeSettings = settingsService.subscribe((settings, changed) => {
    if (changed.includes('crt') || changed.includes('highContrast')) applySettings(settings);
    if (changed.includes('crt')) precompile();
    if (changed.includes('bindings')) {
      bindings = applyBindingOverrides(settings.bindings);
      keyboard.setBindings(bindings);
      gamepad.clear();
      hud.setPauseBindings(bindings);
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
    if (devParams.unlockAll) console.info('[dev] ?unlockAll=1 has no effect yet: no castle map');
  }
  const managerRegistry = import.meta.env.DEV
    ? {
        has: (/** @type {string} */ id) => levelRegistry.has(id),
        getEntry: (/** @type {string} */ id) => levelRegistry.getEntry(id),
        getLevel: (/** @type {string} */ id) => levelOverrides.get(id) ?? levelRegistry.getLevel(id),
      }
    : levelRegistry;

  // An attempt belongs to a loaded stage, independently of world resets and saved progress.
  function createStageHints(levelId) {
    let state = createHintState();
    let openRequested = false;
    const texts = resolveStageCopy(levelId).hints;
    const rules = { offerAfterDeaths: HINTS.offerAfterDeaths, available: texts.length };
    const formatHint = (text) =>
      formatBindingText(text, bindings, COPY.bindings, { allSlots: true, separator: COPY.pause.keyJoin });
    // The HUD reads the view every frame; hint texts are formatted again only when the bindings change.
    let formattedFor = null,
      formatted = [];
    const formattedTexts = () => {
      if (formattedFor !== bindings) {
        formatted = texts.map(formatHint);
        formattedFor = bindings;
      }
      return formatted;
    };
    /** @type {HintsPort} */
    const port = {
      get: () => ({ view: getHintView(state, rules), texts: formattedTexts() }),
      revealNext() {
        state = revealNextHint(state, rules);
      },
      requestOpen() {
        openRequested = true;
      },
      consumeOpenRequest() {
        const requested = openRequested;
        openRequested = false;
        return requested;
      },
      isNoticeEnabled: () => settingsService.get().hintNotice !== false,
    };
    return {
      port,
      step(events) {
        state = stepHints(state, events);
      },
    };
  }
  let stageHints = null;
  let rewindPrompt = null;
  const sceneManager = createSceneManager({
    registry: managerRegistry,
    previousStageIds: (levelId) => previousStageIds(levelRegistry.order, levelId),
    validateLevel,
    compileLevel,
    buildView(stage) {
      stageHints = null;
      const attempt = createStageHints(stage.levelId);
      const view = buildLevelView(stage, {
        reducedMotion,
        scene,
        camera,
        hud,
        hintsPort: attempt.port,
        requestPause: () => lifecycle.dispatch({ type: 'pause' }),
        announce: announcer.say,
        getControls: () => ({ bindings, shiftMode: prefs.shiftMode }),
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
    timeVignette.reset();
    interactPrompt.reset();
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio));
    renderer.setSize(width, height);
    canvasRect = canvas.getBoundingClientRect();
    postprocess.setSize(width, height, renderer.getPixelRatio());
    current()?.view.cameraRig.resize(width, height);
  }

  function onWheel(event) {
    event.preventDefault();
    current()?.view.cameraRig.wheel(event.deltaY);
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
      const advanced = fastForwardSession(base, world, target);
      if (advanced.ok) next = advanced.session;
      else
        console.warn(
          `[level-hmr] ${levelId}: start is not safe up to ${formatDevHour(target)}; starting at window.min`,
        );
    }
    const position = devStart.position;
    const positionKept = position !== undefined && isPositionClear(position, world, clockHour(next.clock, world.time));
    // createPlayer clears transient flags left by the fast-forward, such as timeMode.
    return { session: { ...next, player: createPlayer(positionKept ? position : next.player) }, positionKept };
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
    timeVignette.reset();
    interactPrompt.reset();
    promptBindings = null;
    let start = devStart;
    if (import.meta.env.DEV && !start && pendingDevHour?.levelId === levelId) start = { rawHour: pendingDevHour.raw };
    const stage = sceneManager.load(levelId);
    activeWorld = stage.world;
    hud.setEndingMode(null);
    session = createSession(stage.world, { ruleOverrides: stageRuleOverrides(options) });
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
    stage.view.update({ session, deltaSeconds: 0, instant: true, shadowStyle, exit: activeWorld.exit });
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
    curtain,
    loadLevel: (stageId, options) => loadLevel(stageId, undefined, options),
    ports: {
      screenChanged(state) {
        if (
          ['fatal', 'paused', 'title', 'levelSelect', 'options', 'reunion', 'immunityLap', 'credits'].includes(
            state.screen,
          )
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
      resetFrameTiming,
      flushSettings: settingsService.flush,
      unloadStage: unloadLevel,
      playReunion(stageId) {
        const stage = current();
        if (stage?.levelId !== stageId || !stage.view.ending) {
          if (import.meta.env.DEV) console.warn(`[flow] stage "${stageId}" declares no ending`);
          return;
        }
        stage.view.ending.startReunion(session.player);
        splashEffects.reset();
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

  const FEEDBACK_SCREENS = ['victory', 'reunion'];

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

  function frame(time) {
    const rawSeconds = previousTime === undefined ? 0 : (time - previousTime) / 1000;
    previousTime = time;
    const renderSeconds = Math.min(rawSeconds, VIEW.maxFrameDelta);
    // Flow timers, then the stage loader, which swaps stages only behind the closed curtain.
    lifecycle.beginFrame(renderSeconds);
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
    const gamepadDisconnected = stepping && pad.disconnected;
    const frameRunning = stepping && !pausePressed && !gamepadDisconnected;
    if (bindings.debug.some((binding) => binding.device === 'keyboard' && raw.keys.pressed.has(binding.code)))
      debug?.toggle();
    if (stage === null || session === undefined) {
      audio?.update();
      // No stage yet (first load pending) or the last build failed: render the persistent objects only.
      curtain.update(renderSeconds);
      notifyFrame({
        deltaSeconds: renderSeconds,
        raw,
        running: false,
        pausePressed: false,
        gamepadDisconnected: false,
      });
      postprocess.render(scene, camera);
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
    const presentationSeconds = frameRunning && lifecycle.stepping ? renderSeconds : 0;
    const reunionProgress =
      lifecycle.state.screen === 'reunion'
        ? THREE.MathUtils.clamp(lifecycle.state.elapsed / FLOW.reunionSeconds, 0, 1)
        : null;
    elapsedSeconds += presentationSeconds;
    daylight.update(lighting);
    stage.view.update({
      session,
      deltaSeconds: presentationSeconds,
      instant: resetThisFrame,
      shadowStyle,
      reunionProgress,
      exit: activeWorld.exit,
      feedbackSeconds: frameRunning || FEEDBACK_SCREENS.includes(lifecycle.state.screen) ? renderSeconds : 0,
    });
    nightSky.update(lighting, camera, daylight.skyColor);
    creature.root.visible = alive;
    const lapActive = activeWorld !== stage.world;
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
      squash: reducedMotion ? 0 : Math.sin(meetingProgress * Math.PI) * ENDING.reunion.squash,
    });
    creature.update(state, elapsedSeconds, presentationSeconds);
    splashEffects.update(state, presentationSeconds, alive);
    crumbleEffects.update(deathElapsed);
    hud.update({ session, hour, advancingTime, events: frameEvents, hints: stageHints.port.get().view, rewindPrompt });
    debug?.update({ session, stage: current(), exit: activeWorld.exit, events: frameEvents });
    if (frameRunning && lifecycle.stepping) {
      timeVignette.update({
        ...resolveTimeFeedback(session, timeDirection, frameEvents),
        deltaSeconds: renderSeconds,
        instant: resetThisFrame,
      });
      const target = resolveInteractPrompt(session, timeDirection, frameEvents);
      let visible = false,
        left = 0,
        top = 0;
      if (target) {
        promptPoint.set(target.x, target.h + INTERACT_PROMPT.headOffset, target.y).project(camera);
        left = canvasRect.left + ((promptPoint.x + 1) * canvasRect.width) / 2;
        top = canvasRect.top + ((1 - promptPoint.y) * canvasRect.height) / 2 + INTERACT_PROMPT.screenOffsetY;
        visible =
          promptPoint.z >= -1 &&
          promptPoint.z <= 1 &&
          left >= canvasRect.left &&
          left <= canvasRect.right &&
          top >= canvasRect.top &&
          top <= canvasRect.bottom;
      }
      if (promptBindings !== bindings || promptDevice !== inputDevice) {
        promptLabel = formatBindingText(COPY.interactPrompt, bindings, COPY.bindings, { device: inputDevice });
        promptBindings = bindings;
        promptDevice = inputDevice;
      }
      interactPrompt.update({ visible, label: promptLabel, left, top });
    } else {
      timeVignette.reset();
      interactPrompt.reset();
    }
    audio?.update();
    curtain.update(renderSeconds);
    notifyFrame({ deltaSeconds: renderSeconds, raw, running: stepping, pausePressed, gamepadDisconnected });
    postprocess.render(scene, camera);
    stageEntered = false;
    simulationChanged = false;
    lifecycle.afterRender();
  }

  /**
   * Development only: applies a saved level JSON file without reloading the page. Invalid edits
   * are reported and leave the current stage and session untouched.
   * @param {{ file: string, text: string }} update
   */
  function applyLevelJson({ file, text }) {
    let json;
    try {
      json = JSON.parse(text);
    } catch (error) {
      console.error(`[level-hmr] ${file}: invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    const base = file.slice(file.lastIndexOf('/') + 1);
    const expectedId = /^\d{2}-([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/.exec(base)?.[1] ?? base.replace(/\.json$/, '');
    const id = json && typeof json === 'object' ? json.id : undefined;
    if (id !== expectedId) {
      console.error(`[level-hmr] ${file}: "id" must be "${expectedId}" (got "${id}")`);
      return;
    }
    if (!levelRegistry.has(id)) {
      console.warn(`[level-hmr] ${file}: ${id} is not in the registry; reload the page`);
      return;
    }
    const { ok, errors } = validateLevel(json);
    if (!ok) {
      console.error(formatLevelErrors(id, errors));
      return;
    }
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
      }
    : null;

  return {
    /** @param {string | null} [directStageId] Explicit development preview, applied only after activation. */
    start(directStageId = null) {
      window.addEventListener('resize', resize);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('blur', resetFrameTiming);
      window.addEventListener('focus', resetFrameTiming);
      document.addEventListener('visibilitychange', resetFrameTiming);
      if (devTools) globalThis.__halfPastShade = devTools;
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
    /** Runtime quality cap; keeps the saved player preference intact. */
    setQualityAllowsCrt(allowed) {
      qualityAllowsCrt = allowed !== false;
      applySettings(settingsService.get());
      precompile();
    },
    get currentLevelId() {
      return current()?.levelId ?? null;
    },
    getHintsPort: () => stageHints?.port ?? null,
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
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', resetFrameTiming);
      window.removeEventListener('focus', resetFrameTiming);
      document.removeEventListener('visibilitychange', resetFrameTiming);
      if (devTools && globalThis.__halfPastShade === devTools) delete globalThis.__halfPastShade;
      lifecycle.dispose();
      frameListeners.clear();
      curtain.dispose();
      announcer.dispose();
      sceneManager.unload();
      keyboard.dispose();
      gamepad.dispose();
      hud.dispose();
      debug?.dispose();
      daylight.dispose();
      nightSky.dispose();
      timeVignette.dispose();
      interactPrompt.dispose();
      for (const root of [creature.root, splashEffects.root, crumbleEffects.root]) disposeObject3D(root);
      for (const message of messages) message.remove();
      postprocess.dispose();
      renderer.dispose();
    },
  };
}
