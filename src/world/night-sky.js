// Moon disc in the night sky with its cosmetic phase, pinned to the fixed camera view and drawn behind the whole
// scene. Presentation only: gameplay never reads it.
import * as THREE from 'three';
import { MOON, NIGHT_VIEW } from '../config.js';
import { getMoonPhaseOffset } from '../time/moon-phase.js';

/** @param {number} value @returns {number} value modulo 24, in [0, 24). */
const wrapDay = (value) => ((value % 24) + 24) % 24;

/** @param {THREE.Scene} scene */
export function createNightSky(scene) {
  const { sky } = NIGHT_VIEW;
  const group = new THREE.Group();
  const circle = new THREE.CircleGeometry(1, sky.segments);
  const material = (/** @type {THREE.ColorRepresentation} */ color) =>
    // toneMapped: false keeps the phase shade equal to the clear color, which skips tone mapping. Transparent (fully
    // opaque) so it sorts after the fogged clouds, which would otherwise veil it like a false phase.
    new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, transparent: true, depthWrite: false });
  const disc = new THREE.Mesh(circle, material(sky.moonColor));
  const shadeMaterial = material(0x000000);
  const shade = new THREE.Mesh(circle, shadeMaterial);
  // Last in the transparent list with the depth test on, at the fog's far distance: nearer geometry covers them,
  // while fully fogged geometry (which already reads as sky) does not.
  disc.renderOrder = 1000;
  shade.renderOrder = 1001;
  for (const mesh of [disc, shade]) mesh.frustumCulled = false;
  group.add(disc, shade);
  group.visible = false;
  scene.add(group);

  const direction = new THREE.Vector3();
  const inverse = new THREE.Quaternion();
  let previousLighting = null;
  let previousTop = NaN;
  let previousRight = NaN;
  let previousZoom = NaN;

  return {
    /**
     * @param {import('../types.js').Lighting} lighting
     * @param {THREE.OrthographicCamera} camera
     * @param {THREE.Color} skyColor
     */
    update(lighting, camera, skyColor) {
      const { moon } = lighting;
      if (moon === null || !moon.isUp) {
        group.visible = false;
        previousLighting = lighting;
        return;
      }
      group.visible = true;
      // The sky color changes with the hour, so the shade follows it on every lighting change.
      shadeMaterial.color.copy(skyColor);
      group.position.copy(camera.position);
      group.quaternion.copy(camera.quaternion);
      if (
        lighting === previousLighting &&
        camera.top === previousTop &&
        camera.right === previousRight &&
        camera.zoom === previousZoom
      )
        return;
      previousLighting = lighting;
      previousTop = camera.top;
      previousRight = camera.right;
      previousZoom = camera.zoom;

      const halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom;
      const halfWidth = (camera.right - camera.left) / 2 / camera.zoom;
      const progress = THREE.MathUtils.clamp(
        wrapDay(moon.hour - MOON.riseHour) / wrapDay(MOON.setHour - MOON.riseHour),
        0,
        1,
      );
      // Left/right follows the moon's actual direction in the camera view, so the disc sits on the side the
      // light (and the drawn moon shadows) come from, outside the band's inner gap around the dial.
      direction.set(moon.direction.x, moon.direction.z, moon.direction.y);
      direction.applyQuaternion(inverse.copy(camera.quaternion).invert());
      const side = THREE.MathUtils.clamp(direction.x / Math.max(Math.hypot(direction.x, direction.z), 1e-6), -1, 1);
      const x =
        halfWidth * Math.sign(side || 1) * THREE.MathUtils.lerp(sky.band.innerX, sky.band.outerX, Math.abs(side));
      const y = halfHeight * THREE.MathUtils.lerp(sky.band.minY, sky.band.maxY, Math.sin(Math.PI * progress));
      const z = -Math.min(camera.far - 1, scene.fog instanceof THREE.Fog ? scene.fog.far : Infinity);
      const radius = sky.radiusFraction * 2 * halfHeight;
      disc.position.set(x, y, z);
      disc.scale.setScalar(radius);
      const offset = getMoonPhaseOffset(moon.phase);
      // At full moon the shade would leave a sliver; hide it instead.
      shade.visible = Math.abs(offset) < 2;
      shade.position.set(x + offset * radius, y, z);
      shade.scale.setScalar(radius * 1.04);
    },
    dispose() {
      group.removeFromParent();
      circle.dispose();
      /** @type {THREE.Material} */ (disc.material).dispose();
      shadeMaterial.dispose();
    },
  };
}
