import * as THREE from 'three';
import { CASTLE as C, VIEW } from '../config.js';

/**
 * Camera sightline helpers for occlusion cutaways: whether boxes hide the creature from the stage's fixed camera
 * direction, and a damped opacity fade. Presentation only: analytical shade and collision never read these opacities.
 */
export function createSightline(level) {
  const offset = level?.camera?.offset ?? VIEW.cameraOffset;
  const sightline = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(offset.x, offset.y, offset.z).normalize());
  const hit = new THREE.Vector3();
  return {
    hidesPlayer(boxes, player) {
      if (!Number.isFinite(player.x) || !Number.isFinite(player.y)) return false;
      for (const height of C.occluderSightHeights) {
        sightline.origin.set(player.x, height, player.y);
        if (boxes.some((box) => !box.containsPoint(sightline.origin) && sightline.intersectBox(box, hit))) return true;
      }
      return false;
    },
    fade(material, target, deltaSeconds, instant) {
      material.opacity = instant
        ? target
        : THREE.MathUtils.damp(material.opacity, target, C.occlusionFadeRate, deltaSeconds);
      material.depthWrite = material.opacity > 0.99;
    },
  };
}
