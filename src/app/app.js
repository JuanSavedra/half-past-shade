import * as THREE from 'three';
import { VIEW, ISLANDS, SIM } from '../config.js';
import { advance, resetAccumulator } from './fixed-step.js';
import { createSceneManager, LevelLoadError } from './scene-manager.js';
import { disposeObject3D } from './dispose.js';
import { createKeyboard } from '../input/keyboard.js';
import { createBindings, DEFAULT_INPUT_PREFS } from '../input/bindings.js';
import { createActionMemory, clearActionLatch, resolveActions } from '../input/actions.js';
import { cameraRelativeMovement } from '../player/movement.js';
import { levelRegistry } from '../level/registry.js';
import { assertValidLevel, validateLevel } from '../level/validate.js';
import { compileLevel } from '../level/compile.js';
import { previousStageIds, nextStageId } from '../game/campaign.js';
import { createSession, stepSession } from '../game/session.js';
import { EVENT, hasEvent } from '../game/events.js';
import { clockHour } from '../time/clock.js';
import { buildLevelView } from '../world/scene-builder.js';
import { createDaylight } from '../world/daylight.js';
import { createCreatureModel } from '../player/model.js';
import { createSplashEffects } from '../fx/splashes.js';
import { createCrumbleEffects } from '../fx/crumble.js';
import { createHud } from '../ui/hud.js';
import { createStageTransition } from '../ui/transition.js';
import { COPY } from '../ui/copy.js';
import { createDebugOverlay } from '../debug/overlay.js';

/**
 * Application shell: renderer, persistent scene objects, input, the fixed-step loop, and the
 * current flag ascent. Stages are loaded and disposed through the scene manager.
 * @param {HTMLCanvasElement} canvas
 */
export function createApp(canvas) {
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

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xd9bcaa, 72, 140);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 250);
  const daylight = createDaylight(scene, renderer);
  const creature = createCreatureModel();
  const splashEffects = createSplashEffects();
  const crumbleEffects = createCrumbleEffects();
  scene.add(creature.root, splashEffects.root, crumbleEffects.root);
  const hud = createHud(canvas);
  const transition = createStageTransition();
  /** @type {string | null} */
  let pendingLevelId = null;
  const debug = import.meta.env.DEV
    ? createDebugOverlay(scene, {
        stages: levelRegistry.allIds.map((id) => levelRegistry.getLevel(id)),
        onSelectStage(levelId) {
          pendingLevelId = levelId;
        },
      })
    : null;
  const bindings = createBindings();
  const prefs = DEFAULT_INPUT_PREFS;
  let actionMemory = createActionMemory();
  const keyboard = createKeyboard(bindings);

  const sceneManager = createSceneManager({
    registry: levelRegistry,
    previousStageIds: (levelId) => previousStageIds(levelRegistry.order, levelId),
    validateLevel,
    compileLevel,
    buildView: (stage) => buildLevelView(stage, { scene, camera, hud }),
  });

  let session;
  let previousTime;
  let elapsedSeconds = 0;
  let transitionElapsed = 0;
  let accumulator = resetAccumulator();
  // Simulation edge actions wait here until a fixed step consumes them once.
  // interact has no session consumer until lamps exist.
  const pendingEdges = { restart: false, interact: false };

  function clearPendingEdges() {
    pendingEdges.restart = false;
    pendingEdges.interact = false;
  }

  // Clears fixed-step timing so the next frame runs zero steps.
  // A future pause menu calls this on pause and resume.
  function resetFrameTiming() {
    accumulator = resetAccumulator();
    previousTime = undefined;
  }

  const viewportSize = () => [Math.max(window.innerWidth, 1), Math.max(window.innerHeight, 1)];
  const current = () => sceneManager.current;
  const hourOf = () => clockHour(session.clock, current().world.time);

  function resize() {
    const [width, height] = viewportSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio));
    renderer.setSize(width, height);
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
   * Loads a stage with a fresh session at its window start and clears input, effects, and any
   * pending ascent.
   * @param {string} levelId
   * @throws {LevelLoadError} when the level is unknown or invalid; the current stage stays loaded.
   */
  function loadLevel(levelId) {
    const stage = sceneManager.load(levelId);
    session = createSession(stage.world);
    accumulator = resetAccumulator();
    clearPendingEdges();
    pendingLevelId = null;
    transitionElapsed = 0;
    keyboard.clear();
    actionMemory = clearActionLatch(actionMemory);
    transition.hide();
    stage.view.cameraRig.resize(...viewportSize());
    resetPresentation(session.player);
    daylight.update(session.sun);
    stage.view.update({ session, deltaSeconds: 0, instant: true });
    hud.update({ session, hour: hourOf(), advancingTime: false, events: [] });
    debug?.setStage(levelId);
  }

  function logLoadError(error) {
    if (error instanceof LevelLoadError)
      console.error(`Level "${error.levelId}" failed to load (${error.reason})`, error.details);
    else console.error(error);
  }

  /** Logs a failed runtime load; returns true when no stage is left and the loop has stopped. */
  function handleRuntimeLoadError(error) {
    logLoadError(error);
    if (current()) return false;
    renderer.setAnimationLoop(null);
    showMessage(COPY.levelLoadFailed);
    return true;
  }

  function frame(time) {
    const rawSeconds = previousTime === undefined ? 0 : (time - previousTime) / 1000;
    previousTime = time;
    const renderSeconds = Math.min(rawSeconds, VIEW.maxFrameDelta);
    elapsedSeconds += renderSeconds;
    /** @type {import('../types.js').SessionEvent[]} */
    let frameEvents = [];
    let stageEntered = false;
    if (pendingLevelId !== null) {
      const requested = pendingLevelId;
      pendingLevelId = null;
      try {
        loadLevel(requested);
        stageEntered = true;
      } catch (error) {
        if (handleRuntimeLoadError(error)) return;
      }
      canvas.focus({ preventScroll: true });
    }
    const actions = resolveActions(keyboard.snapshot(), bindings, prefs, actionMemory);
    actionMemory = actions.memory;
    if (actions.debug) debug?.toggle();
    // actions.pause has no consumer until the pause menu exists.
    pendingEdges.restart ||= actions.restart;
    pendingEdges.interact ||= actions.interact;
    let steps = 0;
    if (!stageEntered)
      ({ steps, acc: accumulator } = advance(accumulator, rawSeconds, SIM.stepSeconds, SIM.maxSubsteps));
    const timeMode = actions.timeDirection !== 0;
    const movement = { ...cameraRelativeMovement(actions.move, current().view.cameraRig.yaw), timeMode };
    for (let i = 0; i < steps; i += 1) {
      const input = { movement, timeDirection: actions.timeDirection, restart: i === 0 && pendingEdges.restart };
      const result = stepSession(session, input, SIM.stepSeconds, current().world);
      session = result.session;
      frameEvents.push(...result.events);
      if (i === 0) clearPendingEdges();
    }
    const nextStage = nextStageId(levelRegistry.order, current().levelId);
    if (session.phase === 'complete' && nextStage) {
      transitionElapsed += steps * SIM.stepSeconds;
      transition.show(COPY.stages[nextStage]?.name ?? nextStage);
      if (transitionElapsed >= ISLANDS.transitionSeconds) {
        try {
          loadLevel(nextStage);
          stageEntered = true;
          frameEvents = [];
        } catch (error) {
          transitionElapsed = 0;
          if (handleRuntimeLoadError(error)) return;
        }
      }
    } else {
      transitionElapsed = 0;
      transition.hide();
    }
    const resetThisFrame = stageEntered || hasEvent(frameEvents, EVENT.reset);
    if (resetThisFrame || hasEvent(frameEvents, EVENT.died)) actionMemory = clearActionLatch(actionMemory);

    const { player: state, sun, shadows, phase, deathElapsed } = session;
    for (const event of frameEvents) {
      if (event.type === EVENT.died) {
        splashEffects.reset();
        crumbleEffects.start(state);
      } else if (event.type === EVENT.reset) {
        resetPresentation(state);
      }
    }
    const alive = phase !== 'dying';
    const advancingTime = phase === 'alive' && timeMode && !resetThisFrame;
    const hour = hourOf();
    daylight.update(sun);
    current().view.update({ session, deltaSeconds: renderSeconds, instant: resetThisFrame });
    creature.root.visible = alive;
    creature.update(state, elapsedSeconds, renderSeconds);
    splashEffects.update(state, renderSeconds, alive);
    crumbleEffects.update(deathElapsed);
    hud.update({ session, hour, advancingTime, events: frameEvents });
    debug?.update(state, hour, sun, shadows, phase);
    renderer.render(scene, camera);
  }

  function failStart(error) {
    renderer.setAnimationLoop(null);
    showMessage(COPY.levelLoadFailed);
    throw error;
  }

  const devTools = import.meta.env.DEV
    ? {
        loadLevel,
        levelIds: () => [...levelRegistry.allIds],
        memory: () => ({ ...renderer.info.memory }),
      }
    : null;

  return {
    /** @param {string} levelId */
    start(levelId) {
      window.addEventListener('resize', resize);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      window.addEventListener('blur', resetFrameTiming);
      window.addEventListener('focus', resetFrameTiming);
      document.addEventListener('visibilitychange', resetFrameTiming);
      if (devTools) globalThis.__halfPastShade = devTools;
      try {
        loadLevel(levelId);
      } catch (error) {
        if (!(error instanceof LevelLoadError) || levelId === levelRegistry.defaultLevelId) failStart(error);
        logLoadError(error);
        try {
          loadLevel(levelRegistry.defaultLevelId);
        } catch (fallbackError) {
          failStart(fallbackError);
        }
      }
      resize();
      renderer.setAnimationLoop(frame);
    },
    loadLevel,
    dispose() {
      renderer.setAnimationLoop(null);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', resetFrameTiming);
      window.removeEventListener('focus', resetFrameTiming);
      document.removeEventListener('visibilitychange', resetFrameTiming);
      if (devTools && globalThis.__halfPastShade === devTools) delete globalThis.__halfPastShade;
      sceneManager.unload();
      keyboard.dispose();
      hud.dispose();
      transition.dispose();
      debug?.dispose();
      daylight.dispose();
      for (const root of [creature.root, splashEffects.root, crumbleEffects.root]) disposeObject3D(root);
      for (const message of messages) message.remove();
      renderer.dispose();
    },
  };
}
