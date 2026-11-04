import * as THREE from 'three';
import { VIEW, WORLD } from './config.js';
import { createKeyboard } from './input/keyboard.js';
import { createClock, readClockInput, stepClock } from './time/clock.js';
import { createPlayer, readMovement, stepPlayer } from './player/movement.js';
import { createCreatureModel } from './player/model.js';
import { createGround } from './world/ground.js';
import { createDaylight } from './world/daylight.js';
import { buildStructures } from './world/structures.js';
import { createStructureModels } from './world/structure-render.js';
import { createShadowField } from './shadow/query.js';
import { createShadowRenderer } from './shadow/render.js';
import yard from '../levels/test-yard.json';
import { createSplashEffects } from './fx/splashes.js';
import { createHud } from './ui/hud.js';
import { COPY } from './ui/copy.js';
import { createDebugOverlay } from './debug/overlay.js';
import './style.css';

const canvas = document.querySelector('#game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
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
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 250);
const cameraOffset = new THREE.Vector3(VIEW.cameraOffset.x, VIEW.cameraOffset.y, VIEW.cameraOffset.z);
const cameraTarget = new THREE.Vector3(0, 0.7, 0);
const desiredTarget = new THREE.Vector3();
const cameraYaw = Math.atan2(cameraOffset.x, cameraOffset.z);
let cameraSpan = VIEW.cameraSpan;
camera.position.copy(cameraTarget).add(cameraOffset);
camera.lookAt(cameraTarget);

const daylight = createDaylight(scene, renderer);
scene.add(createGround());
const structures = buildStructures(yard.structures);
const structureModels = createStructureModels(structures);
scene.add(structureModels.root);
const shadowField = createShadowField(structures.parts, {
  minX: -WORLD.size / 2, maxX: WORLD.size / 2,
  minY: -WORLD.size / 2, maxY: WORLD.size / 2,
});
const shadowRenderer = createShadowRenderer();
scene.add(shadowRenderer.root);

const creature = createCreatureModel();
scene.add(creature.root);
const splashEffects = createSplashEffects();
scene.add(splashEffects.root);
let state = createPlayer();
let clock = createClock();
shadowRenderer.update(shadowField.update(daylight.update(clock.hour)));
const hud = createHud(canvas);
const debug = import.meta.env.DEV ? createDebugOverlay(scene) : null;
const keyboard = createKeyboard((code) => {
  if (code === 'KeyR') {
    state = createPlayer();
    clock = createClock();
    splashEffects.reset();
    cameraTarget.set(state.x, 0.7, state.y);
  }
  if (code === 'F1') debug?.toggle();
});

function resize() {
  const width = Math.max(window.innerWidth, 1);
  const height = Math.max(window.innerHeight, 1);
  const aspect = width / height;
  const verticalSpan = cameraSpan / Math.min(aspect, 1);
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
  const advancingTime = readClockInput(keyboard.keys);
  clock = stepClock(clock, advancingTime, deltaSeconds);
  const sun = daylight.update(clock.hour);
  const shadows = shadowField.update(sun);
  shadowRenderer.update(shadows);
  state = stepPlayer(state, readMovement(keyboard.keys, cameraYaw), deltaSeconds, structures.colliders);
  structureModels.update(state, deltaSeconds);
  creature.update(state, elapsedSeconds, deltaSeconds);
  splashEffects.update(state, deltaSeconds);
  desiredTarget.set(state.x, 0.7, state.y);
  cameraTarget.lerp(desiredTarget, 1 - Math.exp(-VIEW.cameraFollowRate * deltaSeconds));
  camera.position.copy(cameraTarget).add(cameraOffset);
  camera.lookAt(cameraTarget);
  hud.update(state, clock, advancingTime);
  debug?.update(state, clock, sun, shadows);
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
