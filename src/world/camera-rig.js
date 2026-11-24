import * as THREE from 'three';
import { VIEW } from '../config.js';

/**
 * Drives the persistent orthographic camera for one stage: a still overview that always fits
 * horizontalSpan x verticalSpan. A level without camera data uses the default overview.
 * @param {THREE.OrthographicCamera} camera
 * @param {import('../types.js').LevelCamera | undefined} config
 */
export function createCameraRig(camera, config) {
  const offsetConfig = config?.offset ?? VIEW.cameraOffset;
  const offset = new THREE.Vector3(offsetConfig.x, offsetConfig.y, offsetConfig.z);
  const focus = config?.focus ?? VIEW.cameraFocus;
  const target = new THREE.Vector3(focus.x, focus.y, focus.z);
  const minVertical = config?.verticalSpan ?? VIEW.cameraSpan;
  const minHorizontal = config?.horizontalSpan ?? VIEW.cameraSpan;

  function place() {
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }

  function resize(width, height) {
    const aspect = width / height;
    const verticalSpan = Math.max(minVertical, minHorizontal / aspect);
    camera.left = (-verticalSpan * aspect) / 2;
    camera.right = (verticalSpan * aspect) / 2;
    camera.top = verticalSpan / 2;
    camera.bottom = -verticalSpan / 2;
    camera.updateProjectionMatrix();
  }

  place();

  return {
    mode: 'fixed',
    yaw: Math.atan2(offset.x, offset.z),
    resize,
    snap: place,
    update() {},
  };
}
