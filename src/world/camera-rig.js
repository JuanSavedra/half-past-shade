import * as THREE from 'three';
import { VIEW } from '../config.js';
import { followBlend, followFraming, followTarget } from './camera-follow.js';

/**
 * Drives the persistent orthographic camera for one stage.
 * fixed (default): a still overview that always fits horizontalSpan x verticalSpan.
 * follow (camera.mode): the same local framing translated with the creature and clamped to the stage bounds; optional
 * camera.zones ease the spans and shift the target while the creature is inside them. Presentation only.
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
  const base = {
    verticalSpan: config?.verticalSpan ?? VIEW.cameraSpan,
    horizontalSpan: config?.horizontalSpan ?? VIEW.cameraSpan,
  };
  const zones = mode === 'follow' ? config?.zones : undefined;
  const framing = { ...base, shiftX: 0, shiftY: 0 };
  const inset = { x: 0, y: 0 };
  let aspect = 0;

  function place() {
    camera.position.copy(target).add(offset);
    camera.lookAt(target);
  }

  function project() {
    if (!(aspect > 0)) return;
    const verticalSpan = Math.max(framing.verticalSpan, framing.horizontalSpan / aspect);
    camera.left = (-verticalSpan * aspect) / 2;
    camera.right = (verticalSpan * aspect) / 2;
    camera.top = verticalSpan / 2;
    camera.bottom = -verticalSpan / 2;
    camera.updateProjectionMatrix();
    inset.x = (verticalSpan * aspect * VIEW.cameraFollowInset) / 2;
    inset.y = (verticalSpan * VIEW.cameraFollowInset) / 2;
  }

  function desired(player) {
    const ground = followTarget({ x: player.x + framing.shiftX, y: player.y + framing.shiftY }, bounds, inset);
    return { x: ground.x, z: ground.y };
  }

  /** @param {{ x: number, y: number }} player @param {number} blend */
  function frame(player, blend) {
    if (!zones?.length) return;
    const goal = followFraming(player, zones, base);
    const before = framing.verticalSpan + framing.horizontalSpan;
    framing.verticalSpan += (goal.verticalSpan - framing.verticalSpan) * blend;
    framing.horizontalSpan += (goal.horizontalSpan - framing.horizontalSpan) * blend;
    framing.shiftX += (goal.shift.x - framing.shiftX) * blend;
    framing.shiftY += (goal.shift.y - framing.shiftY) * blend;
    if (Math.abs(framing.verticalSpan + framing.horizontalSpan - before) > 1e-6) project();
  }

  place();

  return {
    mode,
    yaw: Math.atan2(offset.x, offset.z),
    resize(width, height) {
      aspect = width / height;
      project();
    },
    snap(player) {
      if (mode === 'follow') {
        frame(player, 1);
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
      frame(player, blend);
      const next = desired(player);
      target.x += (next.x - target.x) * blend;
      target.z += (next.z - target.z) * blend;
      place();
    },
  };
}
