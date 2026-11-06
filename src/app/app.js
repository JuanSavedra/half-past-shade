import * as THREE from 'three';
import { CLOCK, VIEW, ISLANDS, SIM } from '../config.js';
import { advance, resetAccumulator } from './fixed-step.js';
import { createSceneManager, LevelLoadError } from './scene-manager.js';
import { disposeObject3D } from './dispose.js';
import { createKeyboard } from '../input/keyboard.js';
import { createBindings, DEFAULT_INPUT_PREFS } from '../input/bindings.js';
import { createActionMemory, clearActionLatch, resolveActions } from '../input/actions.js';
import { cameraRelativeMovement, createPlayer } from '../player/movement.js';
import { levelRegistry } from '../level/registry.js';
import { assertValidLevel, formatLevelErrors, validateLevel } from '../level/validate.js';
import { compileLevel } from '../level/compile.js';
import { previousStageIds, nextStageId } from '../game/campaign.js';
import * as progress from '../game/progress.js';
import { createSession, stepSession } from '../game/session.js';
import { stageRuleOverrides } from '../game/rules.js';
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
import { formatDevHour, parseDevParams, resolveDevHour } from '../dev/params.js';
import { fastForwardSession, isPositionClear } from '../dev/carry-over.js';

/**
 * Development-only start overrides for loadLevel.
 * @typedef {{ hour?: number, rawHour?: string, position?: import('../types.js').Point2 }} DevStart
 */

/**
 * Application shell: renderer, persistent scene objects, input, the fixed-step loop, and the
 * current flag ascent. Stages are loaded and disposed through the scene manager.
 * @param {HTMLCanvasElement} canvas
 * @param {{ saveStore?: import('../types.js').SaveStore | null }} [options] The save store created and loaded by
 *   the bootstrap. Nothing reads it yet; the screens that use profiles and progress are still pending.
 */
export function createApp(canvas, { saveStore = null } = {}) {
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

  const sceneManager = createSceneManager({
    registry: managerRegistry,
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
  // Simulation edge actions wait here until a fixed step consumes them once: only the first substep of a frame
  // receives them, so one press never toggles a lamp twice on a slow frame.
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
   * Loads a stage with a fresh session at its window start and clears input, effects, and any
   * pending ascent. Development builds may start at another hour or position. Only `options.immune`
   * loads the stage without light death; every other load, including flag ascents, is lethal.
   * @param {string} levelId
   * @param {DevStart} [devStart]
   * @param {import('../types.js').StageLoadOptions} [options]
   * @returns {{ positionKept: boolean }}
   * @throws {LevelLoadError} when the level is unknown or invalid; the current stage stays loaded.
   */
  function loadLevel(levelId, devStart, options) {
    let start = devStart;
    if (import.meta.env.DEV && !start && pendingDevHour?.levelId === levelId) start = { rawHour: pendingDevHour.raw };
    const stage = sceneManager.load(levelId);
    session = createSession(stage.world, { ruleOverrides: stageRuleOverrides(options) });
    let positionKept = false;
    if (import.meta.env.DEV && start) {
      pendingDevHour = null;
      ({ session, positionKept } = applyDevStart(levelId, stage.world, session, start));
    }
    accumulator = resetAccumulator();
    clearPendingEdges();
    pendingLevelId = null;
    transitionElapsed = 0;
    keyboard.clear();
    actionMemory = clearActionLatch(actionMemory);
    transition.hide();
    stage.view.cameraRig.resize(...viewportSize());
    resetPresentation(session.player);
    daylight.update(session.lighting);
    stage.view.update({ session, deltaSeconds: 0, instant: true });
    hud.update({ session, hour: hourOf(), advancingTime: false, events: [] });
    debug?.setStage(levelId);
    return { positionKept };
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
      const input = {
        movement,
        timeDirection: actions.timeDirection,
        restart: i === 0 && pendingEdges.restart,
        interact: i === 0 && pendingEdges.interact,
      };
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

    const { player: state, lighting, field, phase, deathElapsed } = session;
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
    daylight.update(lighting);
    current().view.update({ session, deltaSeconds: renderSeconds, instant: resetThisFrame });
    creature.root.visible = alive;
    creature.update(state, elapsedSeconds, renderSeconds);
    splashEffects.update(state, renderSeconds, alive);
    crumbleEffects.update(deathElapsed);
    hud.update({ session, hour, advancingTime, events: frameEvents });
    debug?.update(state, hour, lighting, field, phase, session);
    renderer.render(scene, camera);
  }

  function failStart(error) {
    renderer.setAnimationLoop(null);
    showMessage(COPY.levelLoadFailed);
    throw error;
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
        renderer.setAnimationLoop(null);
        showMessage(COPY.levelLoadFailed);
      }
      return;
    }
    const kept = !carry || positionKept ? '' : ', position reset to start';
    console.info(`[level-hmr] ${id} reloaded at ${formatDevHour(hourOf())}${kept}`);
  }

  const devTools = import.meta.env.DEV
    ? {
        loadLevel,
        levelIds: () => [...levelRegistry.allIds],
        memory: () => ({ ...renderer.info.memory }),
        // Manual save checks, e.g. save.store.update((s, now) => save.progress.createProfile(s, 0, '', now)).
        save: { store: saveStore, progress },
      }
    : null;

  return {
    /** @param {string} levelId */
    start(levelId) {
      if (import.meta.env.DEV && devParams?.hour) pendingDevHour = { levelId, raw: devParams.hour };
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
      if (import.meta.env.DEV) pendingDevHour = null;
      resize();
      renderer.setAnimationLoop(frame);
    },
    loadLevel,
    save: saveStore,
    dev: import.meta.env.DEV ? { applyLevelJson } : undefined,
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
