import * as THREE from 'three';
import { DAYLIGHT, NIGHT_VIEW } from '../config.js';

export function createDaylight(scene, renderer) {
  const ambient = new THREE.HemisphereLight();
  const sunlight = new THREE.DirectionalLight();
  const moonlight = new THREE.DirectionalLight(NIGHT_VIEW.moonlight.color, 0);
  sunlight.castShadow = moonlight.castShadow = false;
  scene.add(ambient, sunlight, sunlight.target, moonlight, moonlight.target);

  const keyframes = DAYLIGHT.keyframes.map((frame) => ({
    ...frame,
    sky: new THREE.Color(frame.sky),
    ambientSky: new THREE.Color(frame.ambientSky),
    ambientGround: new THREE.Color(frame.ambientGround),
    sunColor: new THREE.Color(frame.sunColor),
  }));
  const sky = new THREE.Color();
  let previousLighting;

  return {
    skyColor: sky,
    /** Sky and ambient follow the sun's hour; the directional light follows the sun by day and the moon by night. */
    update(lighting) {
      if (lighting === previousLighting) return lighting;
      previousLighting = lighting;
      const { sun, moon } = lighting;
      const nextIndex = keyframes.findIndex((frame) => frame.hour > sun.hour);
      const from = keyframes[nextIndex - 1];
      const to = keyframes[nextIndex];
      let blend = (sun.hour - from.hour) / (to.hour - from.hour);
      blend = THREE.MathUtils.smoothstep(blend, 0, 1);

      sky.copy(from.sky).lerp(to.sky, blend);
      renderer.setClearColor(sky);
      if (scene.fog) scene.fog.color.copy(sky);
      ambient.color.copy(from.ambientSky).lerp(to.ambientSky, blend);
      ambient.groundColor.copy(from.ambientGround).lerp(to.ambientGround, blend);
      ambient.intensity = THREE.MathUtils.lerp(from.ambientIntensity, to.ambientIntensity, blend);
      sunlight.color.copy(from.sunColor).lerp(to.sunColor, blend);
      sunlight.intensity = lighting.lights.some((light) => light.kind === 'sun')
        ? THREE.MathUtils.lerp(from.sunIntensity, to.sunIntensity, blend)
        : 0;
      const moonActive = lighting.lights.some((light) => light.kind === 'moon');
      moonlight.intensity = moonActive ? NIGHT_VIEW.moonlight.intensity : 0;
      if (moon)
        moonlight.position.set(
          moon.direction.x * NIGHT_VIEW.moonlight.distance,
          moon.direction.z * NIGHT_VIEW.moonlight.distance,
          moon.direction.y * NIGHT_VIEW.moonlight.distance,
        );
      const direction = sun.direction;
      sunlight.position.set(
        direction.x * DAYLIGHT.sunDistance,
        direction.z * DAYLIGHT.sunDistance,
        direction.y * DAYLIGHT.sunDistance,
      );
      return lighting;
    },
    dispose() {
      ambient.removeFromParent();
      sunlight.removeFromParent();
      sunlight.target.removeFromParent();
      sunlight.dispose();
      moonlight.removeFromParent();
      moonlight.target.removeFromParent();
      moonlight.dispose();
    },
  };
}
