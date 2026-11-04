import * as THREE from 'three';
import { VIEW, FOREST } from './config.js';
import { createKeyboard } from './input/keyboard.js';
import { readClockInput } from './time/clock.js';
import { readMovement } from './player/movement.js';
import { createSession, stepSession } from './game/session.js';
import { createTutorial, stepTutorial } from './game/tutorial.js';
import { createCreatureModel } from './player/model.js';
import { createGround } from './world/ground.js';
import { createDaylight } from './world/daylight.js';
import { buildCastleLayout } from './world/castle-layout.js';
import { createCastleModels } from './world/castle-model.js';
import { createBackdrop } from './world/backdrop.js';
import { buildForestLayout } from './world/forest-layout.js';
import { createForestModels } from './world/forest-model.js';
import { createForestGround } from './world/forest-ground.js';
import { createForestBackdrop } from './world/forest-backdrop.js';
import { createShadowField } from './shadow/query.js';
import { createShadowRenderer } from './shadow/render.js';
import courtyard from '../levels/castle-courtyard.json';
import forest from '../levels/forest-entrance.json';
import { createSplashEffects } from './fx/splashes.js';
import { createCrumbleEffects } from './fx/crumble.js';
import { createHud } from './ui/hud.js';
import { COPY } from './ui/copy.js';
import { createDebugOverlay } from './debug/overlay.js';
import './style.css';

const isForest = new URLSearchParams(window.location.search).get('scene') !== 'castle-courtyard';
const level = isForest ? forest : courtyard;
const fixedCamera = isForest;
const focus = fixedCamera ? FOREST.cameraFocus : VIEW.cameraFocus;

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

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9bcaa, 72, 140);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 250);
const cameraOffset = new THREE.Vector3(VIEW.cameraOffset.x, VIEW.cameraOffset.y, VIEW.cameraOffset.z);
const cameraTarget = new THREE.Vector3(focus.x, focus.y, focus.z);
const desiredTarget = new THREE.Vector3();
const cameraYaw = Math.atan2(cameraOffset.x, cameraOffset.z);
let cameraSpan = VIEW.cameraSpan;
camera.position.copy(cameraTarget).add(cameraOffset);
camera.lookAt(cameraTarget);

const daylight = createDaylight(scene, renderer);
scene.add(isForest ? createForestGround(level) : createGround(level.bounds),
  isForest ? createForestBackdrop() : createBackdrop());
const structures = isForest ? buildForestLayout(level) : buildCastleLayout(level);
const structureModels = isForest ? createForestModels(structures) : createCastleModels(structures);
scene.add(structureModels.root);
const shadowField = createShadowField(structures.parts, level.bounds);
const shadowRenderer = createShadowRenderer();
scene.add(shadowRenderer.root);

const creature = createCreatureModel();
scene.add(creature.root);
const splashEffects = createSplashEffects();
scene.add(splashEffects.root);
const crumbleEffects = createCrumbleEffects();
scene.add(crumbleEffects.root);
const world = { start: level.start, bounds: level.bounds, exit: level.exit, colliders: structures.colliders, shadowField };
let session = createSession(world);
let tutorial = isForest ? createTutorial() : null;
let restartRequested = false;
daylight.update(session.clock.hour);
shadowRenderer.update(session.shadows);
structureModels.update(session.player, 0, true);
if (!fixedCamera) cameraTarget.set(focus.x + session.player.x * VIEW.cameraFollowInfluence,
  focus.y, focus.z + session.player.y * VIEW.cameraFollowInfluence);
const hud = createHud(canvas, { sceneId: level.id, fixedCamera });
const debug = import.meta.env.DEV ? createDebugOverlay(scene) : null;
const keyboard = createKeyboard((code) => {
  if (code === 'KeyR') {
    restartRequested = true;
  }
  if (code === 'F1') debug?.toggle();
});

function resize() {
  const width = Math.max(window.innerWidth, 1);
  const height = Math.max(window.innerHeight, 1);
  const aspect = width / height;
  const verticalSpan = fixedCamera
    ? Math.max(FOREST.verticalSpan, FOREST.horizontalSpan / aspect)
    : cameraSpan / Math.min(aspect, 1);
  camera.left = -verticalSpan * aspect / 2;
  camera.right = verticalSpan * aspect / 2;
  camera.top = verticalSpan / 2;
  camera.bottom = -verticalSpan / 2;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, VIEW.maxPixelRatio));
  renderer.setSize(width, height);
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
resize();

let previousTime;
let elapsedSeconds = 0;
renderer.setAnimationLoop((time) => {
  const deltaSeconds = previousTime === undefined ? 0 : Math.min((time - previousTime) / 1000, VIEW.maxFrameDelta);
  previousTime = time;
  elapsedSeconds += deltaSeconds;
  const input = {
    movement: readMovement(keyboard.keys, cameraYaw),
    advancingTime: readClockInput(keyboard.keys),
    restart: restartRequested,
  };
  const result = stepSession(session, input, deltaSeconds, world);
  if (isForest) tutorial = input.restart ? createTutorial() : stepTutorial(tutorial, session, result.session, result);
  restartRequested = false;
  session = result.session;
  const { player: state, clock, sun, shadows } = session;
  if (result.died) {
    splashEffects.reset();
    crumbleEffects.start(state);
  }
  if (result.reset) {
    splashEffects.reset();
    crumbleEffects.reset();
    creature.reset(state);
    elapsedSeconds = 0;
    if (!fixedCamera) cameraTarget.set(focus.x + state.x * VIEW.cameraFollowInfluence,
      focus.y, focus.z + state.y * VIEW.cameraFollowInfluence);
  }
  const alive = session.phase !== 'dying';
  const advancingTime = session.phase === 'alive' && input.advancingTime && !result.reset;
  daylight.update(clock.hour);
  shadowRenderer.update(shadows);
  structureModels.update(state, deltaSeconds, result.reset);
  creature.root.visible = alive;
  creature.update(state, elapsedSeconds, deltaSeconds);
  splashEffects.update(state, deltaSeconds, alive);
  crumbleEffects.update(session.deathElapsed);
  if (!fixedCamera) {
    desiredTarget.set(focus.x + state.x * VIEW.cameraFollowInfluence,
      focus.y, focus.z + state.y * VIEW.cameraFollowInfluence);
    cameraTarget.lerp(desiredTarget, 1 - Math.exp(-VIEW.cameraFollowRate * deltaSeconds));
    camera.position.copy(cameraTarget).add(cameraOffset);
    camera.lookAt(cameraTarget);
  }
  hud.update(state, clock, advancingTime, session.phase, tutorial);
  debug?.update(state, clock, sun, shadows, session.phase);
  renderer.render(scene, camera);
});

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('wheel', zoom);
    keyboard.dispose();
    hud.dispose();
    debug?.dispose();
    daylight.dispose();
    const geometries = new Set();
    const materials = new Set();
    scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    renderer.dispose();
  });
}
