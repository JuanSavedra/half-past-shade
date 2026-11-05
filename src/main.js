import * as THREE from 'three';
import { VIEW, FOREST, ISLANDS, SIM } from './config.js';
import { advance, resetAccumulator } from './app/fixed-step.js';
import { createKeyboard } from './input/keyboard.js';
import { createBindings, DEFAULT_INPUT_PREFS } from './input/bindings.js';
import { createActionMemory, clearActionLatch, resolveActions } from './input/actions.js';
import { cameraRelativeMovement } from './player/movement.js';
import { levelRegistry } from './level/registry.js';
import { selectLevelId } from './level/select.js';
import { previousStageIds, nextStageId, createCampaign, stepCampaign, advanceCampaign } from './game/campaign.js';
import { EVENT, hasEvent } from './game/events.js';
import { createLevelWorld } from './world/level.js';
import { assertValidLevel } from './level/validate.js';
import { clockHour } from './time/clock.js';
import { createStageScenery } from './world/stage-scenery.js';
import { createIslandBackdrop } from './world/island-backdrop.js';
import { createBackdrop } from './world/backdrop.js';
import { disposeSceneTree } from './world/dispose.js';
import { createDaylight } from './world/daylight.js';
import { createShadowRenderer } from './shadow/render.js';
import { createCreatureModel } from './player/model.js';
import { createSplashEffects } from './fx/splashes.js';
import { createCrumbleEffects } from './fx/crumble.js';
import { createHud } from './ui/hud.js';
import { createStageTransition } from './ui/transition.js';
import { COPY } from './ui/copy.js';
import { createDebugOverlay } from './debug/overlay.js';
import './style.css';

const canvas = document.querySelector('#game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true });
} catch (error) {
  const message = document.createElement('p');
  message.className = 'render-error';
  message.textContent = COPY.noWebGL;
  document.body.append(message);
  throw error;
}
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;

if (import.meta.env.DEV) {
  try {
    for (const id of levelRegistry.allIds) assertValidLevel(levelRegistry.getLevel(id));
  } catch (error) {
    const message = document.createElement('pre');
    message.className = 'render-error';
    message.textContent = error instanceof Error ? error.message : String(error);
    document.body.append(message);
    console.error(error);
    throw error;
  }
}

const worlds = Object.fromEntries(levelRegistry.allIds.map((id) => [id, createLevelWorld(levelRegistry.getLevel(id))]));
const launchUrl = new URL(window.location.href);
const selection = selectLevelId(launchUrl.search, levelRegistry, { allowPreview: import.meta.env.DEV });
if (import.meta.env.DEV) {
  if (levelRegistry.pending.length > 0)
    console.warn(`Pending campaign levels (no file yet): ${levelRegistry.pending.join(', ')}`);
  if (selection.warning)
    console.warn(
      `?preview=${selection.warning.requested}: ${selection.warning.code}; starting ${selection.levelId} instead`,
    );
}
let campaign = createCampaign(selection.levelId, worlds);
if (launchUrl.searchParams.has('scene')) {
  launchUrl.searchParams.delete('scene');
  window.history.replaceState(null, '', launchUrl);
}
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9bcaa, 72, 140);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 250);
const cameraOffset = new THREE.Vector3(VIEW.cameraOffset.x, VIEW.cameraOffset.y, VIEW.cameraOffset.z);
const cameraTarget = new THREE.Vector3();
const desiredTarget = new THREE.Vector3();
const cameraYaw = Math.atan2(cameraOffset.x, cameraOffset.z);
let cameraSpan = VIEW.cameraSpan;
let cameraProfile, fixedCamera, focus;
let stageRoot, scenery, backdrop, shadowRenderer, hud;
const daylight = createDaylight(scene, renderer);
const creature = createCreatureModel();
const splashEffects = createSplashEffects();
const crumbleEffects = createCrumbleEffects();
scene.add(creature.root, splashEffects.root, crumbleEffects.root);
const transition = createStageTransition();
let requestedStageId = null;
const debug = import.meta.env.DEV
  ? createDebugOverlay(scene, {
      stages: levelRegistry.allIds.map((id) => levelRegistry.getLevel(id)),
      onSelectStage(stageId) {
        requestedStageId = stageId;
      },
    })
  : null;
let transitionElapsed = 0;
const bindings = createBindings();
const prefs = DEFAULT_INPUT_PREFS;
let actionMemory = createActionMemory();
const keyboard = createKeyboard(bindings);

function resize() {
  const width = Math.max(window.innerWidth, 1);
  const height = Math.max(window.innerHeight, 1);
  const aspect = width / height;
  const verticalSpan = fixedCamera
    ? Math.max(cameraProfile.verticalSpan, cameraProfile.horizontalSpan / aspect)
    : cameraSpan / Math.min(aspect, 1);
  camera.left = (-verticalSpan * aspect) / 2;
  camera.right = (verticalSpan * aspect) / 2;
  camera.top = verticalSpan / 2;
  camera.bottom = -verticalSpan / 2;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio));
  renderer.setSize(width, height);
}

function mountStage() {
  hud?.dispose();
  if (stageRoot) disposeSceneTree(stageRoot);
  const world = worlds[campaign.stageId];
  fixedCamera = campaign.stageId !== 'castle-courtyard';
  cameraProfile = campaign.stageId === 'first-shade' ? ISLANDS.meadowCamera : fixedCamera ? FOREST : VIEW;
  focus = cameraProfile.cameraFocus;
  const offset = cameraProfile.cameraOffset ?? VIEW.cameraOffset;
  cameraOffset.set(offset.x, offset.y, offset.z);
  cameraSpan = VIEW.cameraSpan;
  cameraTarget.set(focus.x, focus.y, focus.z);
  if (!fixedCamera)
    cameraTarget.add(
      new THREE.Vector3(campaign.session.player.x, 0, campaign.session.player.y).multiplyScalar(
        VIEW.cameraFollowInfluence,
      ),
    );
  camera.position.copy(cameraTarget).add(cameraOffset);
  camera.lookAt(cameraTarget);
  stageRoot = new THREE.Group();
  scenery = createStageScenery(world);
  backdrop = fixedCamera
    ? createIslandBackdrop(previousStageIds(levelRegistry.order, campaign.stageId), worlds)
    : { root: createBackdrop(), update() {} };
  shadowRenderer = createShadowRenderer();
  stageRoot.add(scenery.root, backdrop.root, shadowRenderer.root);
  scene.add(stageRoot);
  scenery.update(campaign.session.player, 0, true);
  shadowRenderer.update(campaign.session.shadows);
  backdrop.update(campaign.session.sun);
  daylight.update(campaign.session.sun);
  hud = createHud(canvas, { sceneId: campaign.stageId, fixedCamera });
  debug?.setStage(campaign.stageId);
  keyboard.clear();
  resize();
}

function zoom(event) {
  event.preventDefault();
  if (fixedCamera) return;
  cameraSpan = THREE.MathUtils.clamp(
    cameraSpan * Math.exp(Math.sign(event.deltaY) * 0.08),
    VIEW.minCameraSpan,
    VIEW.maxCameraSpan,
  );
  resize();
}

window.addEventListener('resize', resize);
canvas.addEventListener('wheel', zoom, { passive: false });
mountStage();

let previousTime;
let elapsedSeconds = 0;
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

window.addEventListener('blur', resetFrameTiming);
window.addEventListener('focus', resetFrameTiming);
document.addEventListener('visibilitychange', resetFrameTiming);

/** @param {import('./types.js').PlayerState} state */
function resetPresentation(state) {
  splashEffects.reset();
  crumbleEffects.reset();
  creature.reset(state);
  elapsedSeconds = 0;
  if (!fixedCamera)
    cameraTarget.set(
      focus.x + state.x * VIEW.cameraFollowInfluence,
      focus.y,
      focus.z + state.y * VIEW.cameraFollowInfluence,
    );
}

renderer.setAnimationLoop((time) => {
  const rawSeconds = previousTime === undefined ? 0 : (time - previousTime) / 1000;
  previousTime = time;
  const renderSeconds = Math.min(rawSeconds, VIEW.maxFrameDelta);
  elapsedSeconds += renderSeconds;
  /** @type {import('./types.js').SessionEvent[]} */
  const frameEvents = [];
  const switchedStage = requestedStageId !== null;
  let stageEntered = switchedStage;
  if (switchedStage) {
    campaign = createCampaign(requestedStageId, worlds);
    requestedStageId = null;
    transitionElapsed = 0;
    transition.hide();
    mountStage();
    canvas.focus({ preventScroll: true });
    clearPendingEdges();
    accumulator = resetAccumulator();
  }
  const actions = resolveActions(keyboard.snapshot(), bindings, prefs, actionMemory);
  actionMemory = actions.memory;
  if (actions.debug) debug?.toggle();
  // actions.pause has no consumer until the pause menu exists.
  pendingEdges.restart ||= actions.restart;
  pendingEdges.interact ||= actions.interact;
  let steps = 0;
  if (!switchedStage)
    ({ steps, acc: accumulator } = advance(accumulator, rawSeconds, SIM.stepSeconds, SIM.maxSubsteps));
  const timeMode = actions.timeDirection !== 0;
  const movement = { ...cameraRelativeMovement(actions.move, cameraYaw), timeMode };
  for (let i = 0; i < steps; i += 1) {
    const input = { movement, timeDirection: actions.timeDirection, restart: i === 0 && pendingEdges.restart };
    const result = stepCampaign(campaign, input, SIM.stepSeconds, worlds);
    campaign = result.campaign;
    frameEvents.push(...result.events);
    if (i === 0) clearPendingEdges();
  }
  const nextStage = nextStageId(levelRegistry.order, campaign.stageId);
  if (campaign.session.phase === 'complete' && nextStage) {
    transitionElapsed += steps * SIM.stepSeconds;
    transition.show(COPY.stages[nextStage]?.name ?? nextStage);
    if (transitionElapsed >= ISLANDS.transitionSeconds) {
      campaign = advanceCampaign(campaign, worlds, levelRegistry.order);
      mountStage();
      transitionElapsed = 0;
      transition.hide();
      accumulator = resetAccumulator();
      clearPendingEdges();
      stageEntered = true;
    }
  } else {
    transitionElapsed = 0;
    transition.hide();
  }
  const resetThisFrame = stageEntered || hasEvent(frameEvents, EVENT.reset);
  if (resetThisFrame || hasEvent(frameEvents, EVENT.died)) actionMemory = clearActionLatch(actionMemory);

  const { player: state, clock, sun, shadows, phase, deathElapsed } = campaign.session;
  for (const event of frameEvents) {
    if (event.type === EVENT.died) {
      splashEffects.reset();
      crumbleEffects.start(state);
    } else if (event.type === EVENT.reset) {
      resetPresentation(state);
    }
  }
  if (stageEntered) resetPresentation(state);
  const alive = phase !== 'dying';
  const timeTurning = phase === 'alive' && timeMode && !resetThisFrame;
  const hour = clockHour(clock, worlds[campaign.stageId].time);
  daylight.update(sun);
  shadowRenderer.update(shadows);
  backdrop.update(sun);
  scenery.update(state, renderSeconds, resetThisFrame);
  creature.root.visible = alive;
  creature.update(state, elapsedSeconds, renderSeconds);
  splashEffects.update(state, renderSeconds, alive);
  crumbleEffects.update(deathElapsed);
  if (!fixedCamera) {
    desiredTarget.set(
      focus.x + state.x * VIEW.cameraFollowInfluence,
      focus.y,
      focus.z + state.y * VIEW.cameraFollowInfluence,
    );
    cameraTarget.lerp(desiredTarget, 1 - Math.exp(-VIEW.cameraFollowRate * renderSeconds));
    camera.position.copy(cameraTarget).add(cameraOffset);
    camera.lookAt(cameraTarget);
  }
  hud.update(hour, timeTurning);
  debug?.update(state, hour, sun, shadows, phase);
  renderer.render(scene, camera);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('wheel', zoom);
    window.removeEventListener('blur', resetFrameTiming);
    window.removeEventListener('focus', resetFrameTiming);
    document.removeEventListener('visibilitychange', resetFrameTiming);
    keyboard.dispose();
    hud.dispose();
    transition.dispose();
    debug?.dispose();
    daylight.dispose();
    disposeSceneTree(scene);
    renderer.dispose();
  });
}
