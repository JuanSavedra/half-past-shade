import * as THREE from 'three';
import { DAYLIGHT } from '../config.js';
import { getSunState } from '../time/sun.js';

export function createDaylight(scene, renderer) {
  const ambient = new THREE.HemisphereLight();
  const sunlight = new THREE.DirectionalLight();
  scene.add(ambient, sunlight, sunlight.target);

  const keyframes = DAYLIGHT.keyframes.map((frame) => ({
    ...frame,
    sky: new THREE.Color(frame.sky),
    ambientSky: new THREE.Color(frame.ambientSky),
    ambientGround: new THREE.Color(frame.ambientGround),
    sunColor: new THREE.Color(frame.sunColor),
  }));
  const sky = new THREE.Color();
  let previousHour;
  let sun;

  return {
    update(hour) {
      if (hour === previousHour) return sun;
      previousHour = hour;
      sun = getSunState(hour);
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
      sunlight.intensity = sun.isDaytime
        ? THREE.MathUtils.lerp(from.sunIntensity, to.sunIntensity, blend) : 0;
      sunlight.position.set(
        sun.direction.x * DAYLIGHT.sunDistance,
        sun.direction.z * DAYLIGHT.sunDistance,
        sun.direction.y * DAYLIGHT.sunDistance,
      );
      return sun;
    },
    dispose() {
      ambient.removeFromParent();
      sunlight.removeFromParent();
      sunlight.target.removeFromParent();
      sunlight.dispose();
    },
  };
}
