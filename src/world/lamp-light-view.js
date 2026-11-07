// Cosmetic warmth only; ground pools are drawn once by the analytical field renderer.
import * as THREE from 'three';
import { NIGHT_VIEW } from '../config.js';
export function createLampLightView(lamps) {
  if (!lamps.length) return null;
  const root = new THREE.Group();
  const config = NIGHT_VIEW.pointLight;
  const views = lamps.map((lamp) => {
    const light = new THREE.PointLight(config.color, 0, lamp.radius * config.distanceFactor, config.decay);
    light.position.set(lamp.x, lamp.h, lamp.y);
    light.castShadow = false;
    root.add(light);
    return { id: lamp.id, light };
  });
  return {
    root,
    update(states) {
      for (const view of views)
        view.light.intensity =
          config.enabled && states.some((state) => state.id === view.id && state.active) ? config.intensity : 0;
    },
  };
}
