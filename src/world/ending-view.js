import * as THREE from 'three';
import { ENDING, FLOW } from '../config.js';
import { createFriendlySunModel } from './friendly-sun-model.js';
import { createEndingSummit } from './ending-summit.js';

/** @param {import('../types.js').EndingDef} ending */
export function createEndingView(ending, { camera, reducedMotion = false }) {
  const root = new THREE.Group(),
    sun = createFriendlySunModel(),
    summit = createEndingSummit(camera);
  root.add(summit.root, sun.root);
  sun.root.visible = false;
  const waiting = new THREE.Vector3(ending.companion.x, ending.companion.z, ending.companion.y);
  const meeting = new THREE.Vector3(),
    target = new THREE.Vector3();
  const offset = new THREE.Vector3(ENDING.offset.x, ENDING.offset.z, ENDING.offset.y);
  let mode = 'waiting',
    elapsed = 0,
    lastPlayer = null,
    disposed = false;
  sun.root.position.copy(waiting);
  const smooth = (t) => {
    t = THREE.MathUtils.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  function finalPose() {
    sun.root.position.copy(meeting).add(offset);
    sun.setPose();
  }
  function reunionPose(p) {
    const config = ENDING.reunion;
    sun.setTime(p * FLOW.reunionSeconds);
    if (reducedMotion) {
      if (p < 0.5) sun.root.position.copy(waiting);
      else finalPose();
      sun.setPose({ opacity: Math.abs(1 - p * 2) });
      return;
    }
    let squash = 0,
      glow = 0;
    if (p < config.awakenEnd) {
      const t = p / config.awakenEnd;
      sun.root.position.copy(waiting);
      sun.root.position.y += Math.sin(t * Math.PI) * config.hopHeight;
      squash = Math.sin(t * Math.PI * 2) * config.squash;
    } else if (p < config.descentEnd) {
      const t = 1 - (1 - (p - config.awakenEnd) / (config.descentEnd - config.awakenEnd)) ** 3;
      const end = target.copy(meeting).add(offset);
      sun.root.position.lerpVectors(waiting, end, t);
      sun.root.position.y += 4 * t * (1 - t) * config.arcLift;
    } else if (p < config.meetingEnd) {
      const t = smooth((p - config.descentEnd) / (config.meetingEnd - config.descentEnd));
      const angle = t * Math.PI * 2;
      sun.root.position.copy(meeting).add(offset);
      sun.root.position.x = meeting.x + offset.x * Math.cos(angle) - offset.z * Math.sin(angle);
      sun.root.position.z = meeting.z + offset.x * Math.sin(angle) + offset.z * Math.cos(angle);
      glow = Math.sin(t * Math.PI) * config.glowPulse;
    } else finalPose();
    sun.setPose({ squash, glow });
  }
  return {
    root,
    get summitActive() {
      return summit.root.visible;
    },
    get cameraRig() {
      return summit.cameraRig;
    },
    startReunion(player) {
      mode = 'reunion';
      meeting.set(player.x, 0, player.y);
      summit.show(player);
      const companion = ENDING.summit.companion;
      const beside = ENDING.summit.meetingOffset;
      offset.set(beside.x, beside.z, beside.y);
      waiting.set(player.x + companion.x, companion.z, player.y + companion.y);
      sun.root.visible = true;
      reunionPose(0);
    },
    startLap() {
      mode = 'lap';
      summit.hide();
      offset.set(ENDING.offset.x, ENDING.offset.z, ENDING.offset.y);
      elapsed = 0;
      lastPlayer = null;
      finalPose();
    },
    update({ player, deltaSeconds, reunionProgress = null, instant = false, session, shadowStyle }) {
      if (disposed) return;
      if (session) summit.update(session, shadowStyle);
      sun.root.quaternion.copy(camera.quaternion);
      if (mode === 'reunion' && reunionProgress !== null) {
        reunionPose(reunionProgress);
        return;
      }
      if (mode !== 'lap') {
        sun.update(deltaSeconds);
        return;
      }
      elapsed += deltaSeconds;
      const dx = lastPlayer ? player.x - lastPlayer.x : 0,
        dy = lastPlayer ? player.y - lastPlayer.y : 0;
      const length = Math.hypot(dx, dy);
      target.set(player.x, ENDING.offset.z, player.y);
      if (length > 1e-6) {
        target.x -= (dx / length) * Math.abs(ENDING.offset.x);
        target.z -= (dy / length) * Math.abs(ENDING.offset.x);
      } else {
        target.x += offset.x;
        target.z += offset.z;
      }
      if (!reducedMotion) target.y += Math.sin(elapsed * Math.PI * 2 * ENDING.lap.bobHz) * ENDING.lap.bobHeight;
      if (instant || !lastPlayer) sun.root.position.copy(target);
      else sun.root.position.lerp(target, 1 - Math.exp(-ENDING.lap.followRate * deltaSeconds));
      lastPlayer = { x: player.x, y: player.y };
      sun.update(deltaSeconds);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      summit.dispose();
      sun.dispose();
      root.removeFromParent();
    },
  };
}
