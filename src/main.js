import * as THREE from 'three';
import { VIEW, FOREST, ISLANDS } from './config.js';
import { createKeyboard } from './input/keyboard.js';
import { createBindings, DEFAULT_INPUT_PREFS } from './input/bindings.js';
import { createActionMemory, clearActionLatch, resolveActions } from './input/actions.js';
import { cameraRelativeMovement } from './player/movement.js';
import {
  LEVELS,
  resolveLaunchStageId,
  getPreviousStageIds,
  getNextStageId,
  createCampaign,
  stepCampaign,
  advanceCampaign,
} from './game/campaign.js';
import { createLevelWorld } from './world/level.js';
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

const worlds = Object.fromEntries(Object.entries(LEVELS).map(([id, level]) => [id, createLevelWorld(level)]));
const launchUrl = new URL(window.location.href);
let campaign = createCampaign(resolveLaunchStageId(launchUrl.search), worlds);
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
      stages: Object.values(LEVELS),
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
    ? createIslandBackdrop(getPreviousStageIds(campaign.stageId), worlds)
    : { root: createBackdrop(), update() {} };
  shadowRenderer = createShadowRenderer();
  stageRoot.add(scenery.root, backdrop.root, shadowRenderer.root);
  scene.add(stageRoot);
  scenery.update(campaign.session.player, 0, true);
  shadowRenderer.update(campaign.session.shadows);
  backdrop.update(campaign.session.sun);
  daylight.update(campaign.session.clock.hour);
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
renderer.setAnimationLoop((time) => {
  const deltaSeconds = previousTime === undefined ? 0 : Math.min((time - previousTime) / 1000, VIEW.maxFrameDelta);
  previousTime = time;
  elapsedSeconds += deltaSeconds;
  const switchedStage = requestedStageId !== null;
  if (switchedStage) {
    campaign = createCampaign(requestedStageId, worlds);
    requestedStageId = null;
    transitionElapsed = 0;
    transition.hide();
    mountStage();
    canvas.focus({ preventScroll: true });
  }
  const actions = resolveActions(keyboard.snapshot(), bindings, prefs, actionMemory);
  actionMemory = actions.memory;
  if (actions.debug) debug?.toggle();
  // actions.interact and actions.pause have no consumer until lamps and pause exist.
  const timeMode = actions.timeDirection !== 0;
  const input = {
    movement: { ...cameraRelativeMovement(actions.move, cameraYaw), timeMode },
    // Rewind intent (-1) holds the clock still until the clock supports moving backward.
    advancingTime: actions.timeDirection === 1,
    restart: actions.restart,
  };
  let result = switchedStage
    ? { campaign, died: false, reset: true }
    : stepCampaign(campaign, input, deltaSeconds, worlds);
  campaign = result.campaign;
  const nextStage = getNextStageId(campaign.stageId);
  if (campaign.session.phase === 'complete' && nextStage) {
    transitionElapsed += deltaSeconds;
    transition.show(LEVELS[nextStage].name);
    if (transitionElapsed >= ISLANDS.transitionSeconds) {
      campaign = advanceCampaign(campaign, worlds);
      mountStage();
      transitionElapsed = 0;
      transition.hide();
      result = { died: false, reset: true };
    }
  } else {
    transitionElapsed = 0;
    transition.hide();
  }
  if (result.died || result.reset) actionMemory = clearActionLatch(actionMemory);

  const { player: state, clock, sun, shadows, phase, deathElapsed } = campaign.session;
  if (result.died) {
    splashEffects.reset();
    crumbleEffects.start(state);
  }
  if (result.reset) {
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
  const alive = phase !== 'dying';
  const advancingTime = phase === 'alive' && input.advancingTime && !result.reset;
  daylight.update(clock.hour);
  shadowRenderer.update(shadows);
  backdrop.update(sun);
  scenery.update(state, deltaSeconds, result.reset);
  creature.root.visible = alive;
  creature.update(state, elapsedSeconds, deltaSeconds);
  splashEffects.update(state, deltaSeconds, alive);
  crumbleEffects.update(deathElapsed);
  if (!fixedCamera) {
    desiredTarget.set(
      focus.x + state.x * VIEW.cameraFollowInfluence,
      focus.y,
      focus.z + state.y * VIEW.cameraFollowInfluence,
    );
    cameraTarget.lerp(desiredTarget, 1 - Math.exp(-VIEW.cameraFollowRate * deltaSeconds));
    camera.position.copy(cameraTarget).add(cameraOffset);
    camera.lookAt(cameraTarget);
  }
  hud.update(clock, advancingTime);
  debug?.update(state, clock, sun, shadows, phase);
  renderer.render(scene, camera);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('wheel', zoom);
    keyboard.dispose();
    hud.dispose();
    transition.dispose();
    debug?.dispose();
    daylight.dispose();
    disposeSceneTree(scene);
    renderer.dispose();
  });
}
