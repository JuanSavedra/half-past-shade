import * as THREE from 'three';
import { ENDING, FLOW } from '../config.js';
import { createFriendlySunModel } from './friendly-sun-model.js';
import { createEndingSummit } from './ending-summit.js';

export function createEndingView({ camera, reducedMotion = false }) {
  const root = new THREE.Group(),
    sun = createFriendlySunModel(),
    summit = createEndingSummit(camera);
  root.add(summit.root, sun.root);
  sun.root.visible = false;
  const waiting = new THREE.Vector3();
  const meeting = new THREE.Vector3(),
    target = new THREE.Vector3();
  const beside = ENDING.summit.meetingOffset;
  const offset = new THREE.Vector3(beside.x, beside.z, beside.y);
  let disposed = false;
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
  function departurePose(player, progress) {
    if (reducedMotion) return { player, height: 0, squash: 0, airborne: false };
    const config = ENDING.departure;
    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const run = smooth((p - config.readyEnd) / (config.runEnd - config.readyEnd));
    const flight = THREE.MathUtils.clamp((p - config.takeoff) / (1 - config.takeoff), 0, 1);
    const approach = (ENDING.summit.depth / 2 - config.edgeInset) * run;
    const forward = approach + config.travel * flight;
    const crouch = THREE.MathUtils.clamp((p - config.runEnd) / (config.takeoff - config.runEnd), 0, 1);
    return {
      player: {
        ...player,
        x: meeting.x,
        y: meeting.z + forward,
        heading: 0,
        moving: p > config.readyEnd && p < config.runEnd,
        distance: player.distance + approach,
      },
      height: 4 * config.lift * flight * (1 - flight) - config.drop * flight * flight,
      squash: Math.sin(crouch * Math.PI) * config.crouch,
      airborne: p > config.takeoff,
    };
  }
  return {
    root,
    departurePose,
    get summitActive() {
      return summit.root.visible;
    },
    get cameraRig() {
      return summit.cameraRig;
    },
    startReunion(player) {
      meeting.set(player.x, 0, player.y);
      summit.show(player);
      const companion = ENDING.summit.companion;
      waiting.set(player.x + companion.x, companion.z, player.y + companion.y);
      sun.root.visible = true;
      reunionPose(0);
    },
    update({ player, deltaSeconds, reunionProgress = null, summitProgress = null, session, shadowStyle }) {
      if (disposed) return;
      if (session) summit.update(session, shadowStyle);
      sun.root.quaternion.copy(camera.quaternion);
      if (summitProgress !== null) {
        const pose = departurePose(player, summitProgress);
        sun.root.position.set(pose.player.x + offset.x, pose.height + offset.y, pose.player.y + offset.z);
        sun.setTime(FLOW.reunionSeconds + summitProgress * FLOW.summitDepartureSeconds);
        sun.setPose({ squash: pose.squash });
        return;
      }
      if (reunionProgress !== null) {
        reunionPose(reunionProgress);
        return;
      }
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
