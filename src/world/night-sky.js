import * as THREE from 'three';
import { CLOCK, MOON, NIGHT_VIEW } from '../config.js';
import { getMoonPhaseOffset } from '../time/moon-phase.js';
import { disposeObject3D } from '../app/dispose.js';

/** Camera-relative sky ornament; every world object can cover it and it never lights gameplay. */
export function createNightSky(scene) {
  const config = NIGHT_VIEW.sky;
  const root = new THREE.Group();
  const geometry = new THREE.CircleGeometry(1, config.segments);
  const material = new THREE.MeshBasicMaterial({
    color: config.moonColor,
    toneMapped: false,
    fog: false,
    depthTest: false,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geometry, material);
  const shade = new THREE.Mesh(geometry, material.clone());
  disc.renderOrder = -1000;
  shade.renderOrder = -999;
  disc.frustumCulled = shade.frustumCulled = false;
  root.add(disc, shade);
  root.visible = false;
  scene.add(root);
  const wrap = (hour) => ((hour % CLOCK.hoursPerDay) + CLOCK.hoursPerDay) % CLOCK.hoursPerDay;
  let disposed = false;
  return {
    clear() {
      root.visible = false;
    },
    update(lighting, camera, skyColor) {
      const moon = lighting.moon;
      root.visible = Boolean(moon?.isUp && lighting.lights.some((light) => light.kind === 'moon'));
      if (!root.visible) return;
      root.position.copy(camera.position);
      root.quaternion.copy(camera.quaternion);
      const hh = (camera.top - camera.bottom) / (2 * camera.zoom),
        hw = (camera.right - camera.left) / (2 * camera.zoom);
      const t = THREE.MathUtils.clamp(wrap(moon.hour - MOON.riseHour) / wrap(MOON.setHour - MOON.riseHour), 0, 1);
      const x = hw * THREE.MathUtils.lerp(config.band.minX, config.band.maxX, t);
      const y = hh * THREE.MathUtils.lerp(config.band.minY, config.band.maxY, Math.sin(Math.PI * t));
      const radius = config.radiusFraction * hh * 2;
      disc.position.set(x, y, -(camera.near + 1));
      disc.scale.setScalar(radius);
      shade.position.copy(disc.position);
      shade.position.x += getMoonPhaseOffset(moon.phase) * radius;
      shade.scale.setScalar(radius);
      shade.material.color.copy(skyColor);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeObject3D(root);
    },
  };
}
