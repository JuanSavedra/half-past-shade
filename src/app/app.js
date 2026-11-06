import * as THREE from 'three';
import { CLOCK, FLOW, QUALITY, VIEW, SIM } from '../config.js';
import { advance, resetAccumulator } from './fixed-step.js';
import { createQualityState, holdQuality, parseQualityMode, sampleFrame } from './quality.js';
import { createSceneManager, LevelLoadError } from './scene-manager.js';
import { disposeObject3D } from './dispose.js';
import { createKeyboard } from '../input/keyboard.js';
import { createBindings, DEFAULT_INPUT_PREFS } from '../input/bindings.js';
import { createActionMemory, clearActionLatch, resolveActions } from '../input/actions.js';
import { cameraRelativeMovement, createPlayer } from '../player/movement.js';
import { levelRegistry } from '../level/registry.js';
import { assertValidLevel, formatLevelErrors, validateLevel } from '../level/validate.js';
import { compileLevel } from '../level/compile.js';
import { previousStageIds } from '../game/campaign.js';
import * as progress from '../game/progress.js';
import { createSession, stepSession } from '../game/session.js';
import { stageRuleOverrides } from '../game/rules.js';
import { EVENT, hasEvent } from '../game/events.js';
import { clockHour } from '../time/clock.js';
import { buildLevelView } from '../world/scene-builder.js';
import { createDaylight } from '../world/daylight.js';
import { createNightSky } from '../world/night-sky.js';
import { createCreatureModel } from '../player/model.js';
import { createSplashEffects } from '../fx/splashes.js';
import { createCrumbleEffects } from '../fx/crumble.js';
import { createHud } from '../ui/hud.js';
import { createCurtain } from '../ui/curtain.js';
import { createAnnouncer } from '../ui/announcer.js';
import { stageCard, stageCardText, stageName } from '../ui/stage-card.js';
import { mountVictory } from '../ui/screens/victory.js';
import { mountFatal } from '../ui/screens/fatal.js';
import { COPY } from '../ui/copy.js';
import { createStageLifecycle } from './stage-lifecycle.js';
import { createDebugOverlay } from '../debug/overlay.js';
import { createPerfProbe } from '../debug/perf-probe.js';
import { formatDevHour, parseDevParams, resolveDevHour } from '../dev/params.js';
import { fastForwardSession, isPositionClear } from '../dev/carry-over.js';

/**
 * Development-only start overrides for loadLevel.
 * @typedef {{ hour?: number, rawHour?: string, position?: import('../types.js').Point2 }} DevStart
 */

/**
 * Application shell: renderer, persistent scene objects, input, the fixed-step loop, and the stage lifecycle
 * (completion → victory card → curtain → next stage) driven by the screen flow. Stages are loaded and disposed
 * through the scene manager, always behind the closed curtain.
 * @param {HTMLCanvasElement} canvas
 * @param {{ saveStore: import('../types.js').SaveStore }} options The save store created and loaded by the
 *   bootstrap; stage completions are recorded in its active profile.
 */
export function createApp(canvas, { saveStore }) {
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
  const nightSky = createNightSky(scene);
  const creature = createCreatureModel();
  const splashEffects = createSplashEffects();
  const crumbleEffects = createCrumbleEffects();
  scene.add(creature.root, splashEffects.root, crumbleEffects.root);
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
  let accumulator = resetAccumulator();
  // True from a stage load until the end of that frame: the arrival frame runs no fixed steps.
  let stageEntered = false;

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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio, quality.pixelRatioCap));
    renderer.setSize(width, height);
    current()?.view.cameraRig.resize(width, height);
    quality = holdQuality(quality, QUALITY.warmupSeconds);
  }

  /**
   * Feeds the raw frame time to the quality controller. A pixel ratio downgrade resizes the drawing buffer; the
   * CRT permission (allowsCrt) has no consumer until the CRT filter exists.
   * @param {number} frameMs
   */
  function sampleQuality(frameMs) {
    const next = sampleFrame(quality, frameMs);
    if (next === quality) return;
    const resized = next.pixelRatioCap !== quality.pixelRatioCap;
    quality = next;
    if (resized) resize();
  }

  function onVisibilityChange() {
    resetFrameTiming();
    if (document.visibilityState === 'visible') quality = holdQuality(quality, QUALITY.warmupSeconds);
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
    lifecycle.clearEdges();
    stageEntered = true;
    keyboard.clear();
    actionMemory = clearActionLatch(actionMemory);
    stage.view.cameraRig.resize(...viewportSize());
    resetPresentation(session.player);
    daylight.update(session.lighting);
    nightSky.update(session.lighting, camera, daylight.skyColor);
    stage.view.update({ session, deltaSeconds: 0, instant: true });
    hud.update({ session, hour: hourOf(), advancingTime: false, events: [] });
    debug?.setStage(levelId);
    quality = holdQuality(quality, QUALITY.warmupSeconds);
    return { positionKept };
  }

  function logLoadError(error) {
    if (error instanceof LevelLoadError)
      console.error(`Level "${error.levelId}" failed to load (${error.reason})`, error.details);
    else console.error(error);
  }

  // Screen views without the menu screen host: the victory card and the fatal error message.
  /** @type {{ screen: string, view: { unmount(): void } } | null} */
  let screenView = null;

  /** @param {import('../types.js').FlowState} state */
  function syncScreenView(state) {
    if (screenView?.screen === state.screen) return;
    screenView?.view.unmount();
    screenView = null;
    if (state.screen === 'victory' && state.stageId !== null) {
      const props = { persistent: saveStore.persistent, stageCopy: { name: stageName(state.stageId) } };
      screenView = {
        screen: 'victory',
        view: mountVictory(document.body, props, (event) => lifecycle.dispatch(event)),
      };
    } else if (state.screen === 'fatal') {
      curtain.hideCard();
      screenView = { screen: 'fatal', view: mountFatal(document.body, { message: COPY.levelLoadFailed }) };
    } else {
      canvas.focus({ preventScroll: true });
    }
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
    curtain,
    loadLevel: (stageId, options) => loadLevel(stageId, undefined, options),
    ports: {
      screenChanged: syncScreenView,
      stageEntering: (stageId) => curtain.showCard(cardOf(stageId)),
      stageShown: (stageId) => announcer.say(stageCardText(cardOf(stageId))),
      announce(key) {
        if (key === 'stageCleared') announcer.say(COPY.victory.announce);
      },
      clearInput() {
        keyboard.clear();
        actionMemory = clearActionLatch(actionMemory);
      },
      resetFrameTiming,
      unloadStage: () => sceneManager.unload(),
      playReunion(stageId) {
        if (import.meta.env.DEV) console.info(`[flow] ${stageId} completed; the ending is not implemented yet`);
      },
      commitFailed: (result) => console.warn('[save] completion not persisted', result.ok ? '' : result.reason),
      loadFailed(error, stageId) {
        console.error(`[flow] stage "${stageId}" failed to load`);
        logLoadError(error);
      },
    },
  });

  function frame(time) {
    const rawSeconds = previousTime === undefined ? 0 : (time - previousTime) / 1000;
    previousTime = time;
    frameBody(rawSeconds);
    perfProbe?.frame(rawSeconds * 1000, quality, current()?.levelId ?? '-');
  }

  /** @param {number} rawSeconds Time since the previous frame, before the render cap. */
  function frameBody(rawSeconds) {
    const renderSeconds = Math.min(rawSeconds, VIEW.maxFrameDelta);
    elapsedSeconds += renderSeconds;
    // Flow timers, then the stage loader, which swaps stages only behind the closed curtain.
    lifecycle.beginFrame(renderSeconds);
    const stage = current();
    if (stage === null || session === undefined) {
      // No stage yet (first load pending) or the last build failed: render the persistent objects only.
      curtain.update(renderSeconds);
      renderer.render(scene, camera);
      lifecycle.afterRender();
      return;
    }
    const actions = resolveActions(keyboard.snapshot(), bindings, prefs, actionMemory);
    actionMemory = actions.memory;
    if (actions.debug) debug?.toggle();
    // actions.pause has no consumer until the pause menu exists.
    const stepping = lifecycle.stepping;
    // Only frames of a running stage say anything about the game's cost (not the curtain or held screens).
    if (stepping && !stageEntered) sampleQuality(rawSeconds * 1000);
    // Restart and interact presses wait in the lifecycle until a fixed step consumes them once: only the first
    // substep of a frame receives them, so one press never toggles a lamp twice on a slow frame. Presses made
    // while the stage does not step (victory card, curtain) are dropped.
    lifecycle.latch(actions);
    let steps = 0;
    if (stepping && !stageEntered)
      ({ steps, acc: accumulator } = advance(accumulator, rawSeconds, SIM.stepSeconds, SIM.maxSubsteps));
    const timeMode = actions.timeDirection !== 0;
    const movement = { ...cameraRelativeMovement(actions.move, stage.view.cameraRig.yaw), timeMode };
    /** @type {import('../types.js').SessionEvent[]} */
    const frameEvents = [];
    for (let i = 0; i < steps; i += 1) {
      const edges = i === 0 ? lifecycle.takeEdges() : { restart: false, interact: false };
      const input = { movement, timeDirection: actions.timeDirection, ...edges };
      const result = stepSession(session, input, SIM.stepSeconds, stage.world);
      session = result.session;
      frameEvents.push(...result.events);
    }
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
    const advancingTime = stepping && phase === 'alive' && timeMode && !resetThisFrame;
    const hour = hourOf();
    daylight.update(lighting);
    nightSky.update(lighting, camera, daylight.skyColor);
    stage.view.update({ session, deltaSeconds: renderSeconds, instant: resetThisFrame });
    creature.root.visible = alive;
    creature.update(state, elapsedSeconds, renderSeconds);
    splashEffects.update(state, renderSeconds, alive);
    crumbleEffects.update(deathElapsed);
    hud.update({ session, hour, advancingTime, events: frameEvents });
    debug?.update({ session, stage: current(), events: frameEvents });
    curtain.update(renderSeconds);
    renderer.render(scene, camera);
    stageEntered = false;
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
    console.info(`[level-hmr] ${id} reloaded at ${formatDevHour(hourOf())}${kept}`);
  }

  const devTools = import.meta.env.DEV
    ? {
        // Enters a stage through the flow and the curtain, like the F1 stage buttons.
        loadLevel: (/** @type {string} */ id) => lifecycle.boot(id),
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
      document.addEventListener('visibilitychange', onVisibilityChange);
      if (devTools) globalThis.__halfPastShade = devTools;
      resize();
      // Until the title screen exists, the launch enters its stage directly; the stage loads behind the curtain
      // on the first frames, and a failure leads to the fatal screen.
      lifecycle.boot(levelId);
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
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (devTools && globalThis.__halfPastShade === devTools) delete globalThis.__halfPastShade;
      lifecycle.dispose();
      screenView?.view.unmount();
      screenView = null;
      curtain.dispose();
      announcer.dispose();
      sceneManager.unload();
      keyboard.dispose();
      hud.dispose();
      debug?.dispose();
      perfProbe?.dispose();
      daylight.dispose();
      nightSky.dispose();
      for (const root of [creature.root, splashEffects.root, crumbleEffects.root]) disposeObject3D(root);
      for (const message of messages) message.remove();
      renderer.dispose();
    },
  };
}
