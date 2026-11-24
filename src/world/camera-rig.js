import * as THREE from 'three';
import { VIEW } from '../config.js';
import { followBlend, followTarget } from './camera-follow.js';

/**
 * Drives the persistent orthographic camera for one stage.
 * fixed (default): a still overview that always fits horizontalSpan x verticalSpan.
 * follow (camera.mode): the same local framing translated with the creature and clamped to the stage bounds.
 * @param {THREE.OrthographicCamera} camera
 * @param {import('../types.js').LevelCamera | undefined} config
 * @param {{ bounds?: import('../types.js').Bounds, reducedMotion?: boolean }} [options]
 */
export function createCameraRig(camera, config, { bounds, reducedMotion = false } = {}) {
  const mode = config?.mode === 'follow' && bounds ? 'follow' : 'fixed';
  const offsetConfig = config?.offset ?? VIEW.cameraOffset;
  const offset = new THREE.Vector3(offsetConfig.x, offsetConfig.y, offsetConfig.z);
  const focus = config?.focus ?? VIEW.cameraFocus;
  const target = new THREE.Vector3(focus.x, focus.y, focus.z);
  const minVertical = config?.verticalSpan ?? VIEW.cameraSpan;
  const minHorizontal = config?.horizontalSpan ?? VIEW.cameraSpan;
  const inset = { x: 0, y: 0 };

  function place() {
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }

  function desired(player) {
    const ground = followTarget(player, bounds, inset);
    return { x: ground.x, z: ground.y };
  }

  function resize(width, height) {
    const aspect = width / height;
    const verticalSpan = Math.max(minVertical, minHorizontal / aspect);
    camera.left = (-verticalSpan * aspect) / 2;
    camera.right = (verticalSpan * aspect) / 2;
    camera.top = verticalSpan / 2;
    camera.bottom = -verticalSpan / 2;
    camera.updateProjectionMatrix();
    inset.x = (verticalSpan * aspect * VIEW.cameraFollowInset) / 2;
    inset.y = (verticalSpan * VIEW.cameraFollowInset) / 2;
  }

  place();

  return {
    mode,
    yaw: Math.atan2(offset.x, offset.z),
    resize,
    snap(player) {
      if (mode === 'follow') {
        const next = desired(player);
        target.x = next.x;
        target.z = next.z;
      }
      place();
    },
    update(player, deltaSeconds) {
      if (mode !== 'follow') return;
      const blend = followBlend(deltaSeconds, VIEW.cameraFollowRate, reducedMotion);
      if (blend === 0) return;
      const next = desired(player);
      target.x += (next.x - target.x) * blend;
      target.z += (next.z - target.z) * blend;
      place();
    },
  };
}
