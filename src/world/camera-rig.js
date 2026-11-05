import * as THREE from 'three';
import { VIEW } from '../config.js';

/**
 * Drives the persistent orthographic camera for one stage.
 * fixed (level.camera present): a still overview that always fits horizontalSpan x verticalSpan.
 * follow (level.camera absent): the preserved courtyard camera with smoothing and wheel zoom.
 * @param {THREE.OrthographicCamera} camera
 * @param {import('../types.js').LevelCamera | undefined} config
 */
export function createCameraRig(camera, config) {
  const mode = config ? 'fixed' : 'follow';
  const offsetConfig = config?.offset ?? VIEW.cameraOffset;
  const offset = new THREE.Vector3(offsetConfig.x, offsetConfig.y, offsetConfig.z);
  const focus = config ? config.focus : VIEW.cameraFocus;
  const target = new THREE.Vector3(focus.x, focus.y, focus.z);
  const desired = new THREE.Vector3();
  let span = VIEW.cameraSpan;
  let lastWidth = 1;
  let lastHeight = 1;

  function frustum(verticalSpan, aspect) {
    camera.left = (-verticalSpan * aspect) / 2;
    camera.right = (verticalSpan * aspect) / 2;
    camera.top = verticalSpan / 2;
    camera.bottom = -verticalSpan / 2;
    camera.updateProjectionMatrix();
  }

  function place() {
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }

  function desiredTarget(player) {
    return desired.set(
      focus.x + player.x * VIEW.cameraFollowInfluence,
      focus.y,
      focus.z + player.y * VIEW.cameraFollowInfluence,
    );
  }

  function resize(width, height) {
    lastWidth = width;
    lastHeight = height;
    const aspect = width / height;
    const verticalSpan = config
      ? Math.max(config.verticalSpan, config.horizontalSpan / aspect)
      : span / Math.min(aspect, 1);
    frustum(verticalSpan, aspect);
  }

  place();

  return {
    mode,
    yaw: Math.atan2(offset.x, offset.z),
    resize,
    wheel(deltaY) {
      if (config) return;
      span = THREE.MathUtils.clamp(span * Math.exp(Math.sign(deltaY) * 0.08), VIEW.minCameraSpan, VIEW.maxCameraSpan);
      resize(lastWidth, lastHeight);
    },
    snap(player) {
      if (!config) target.copy(desiredTarget(player));
      place();
    },
    update(player, deltaSeconds) {
      if (config) return;
      target.lerp(desiredTarget(player), 1 - Math.exp(-VIEW.cameraFollowRate * deltaSeconds));
      place();
    },
  };
}
