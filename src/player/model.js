import * as THREE from 'three';
import { PLAYER, VIEW, ENDING } from '../config.js';
import { walkPhase } from './gait.js';

export function createCreatureModel() {
  const root = new THREE.Group();
  const facing = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(facing);
  facing.add(bodyRig);
  facing.rotation.y = PLAYER.initialHeading;

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: VIEW.body,
    roughness: 0.58,
    flatShading: true,
  });
  const whiteMaterial = new THREE.MeshBasicMaterial({ color: VIEW.eyes });
  const pupilMaterial = new THREE.MeshBasicMaterial({ color: VIEW.pupils });
  const sphere = new THREE.SphereGeometry(1, 16, 12);

  function blob(parent, material, position, scale) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.position.set(...position);
    mesh.scale.set(...scale);
    parent.add(mesh);
    return mesh;
  }

  const profile = [
    [0, 0.15],
    [0.42, 0.17],
    [0.7, 0.3],
    [0.83, 0.56],
    [0.85, 0.92],
    [0.81, 1.3],
    [0.75, 1.65],
    [0.61, 1.96],
    [0.4, 2.17],
    [0.18, 2.27],
    [0, 2.3],
  ].map(([radius, height]) => new THREE.Vector2(radius, height));
  const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), bodyMaterial);
  body.scale.z = 0.85;
  bodyRig.add(body);

  const eyes = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.32, 1.55, 0.575);
    eye.rotation.y = side * 0.24;
    eye.rotation.z = -side * 0.08;
    bodyRig.add(eye);
    blob(eye, whiteMaterial, [0, 0, 0], [0.265, 0.365, 0.13]);
    blob(eye, pupilMaterial, [0.035, 0.045, 0.112], [0.125, 0.205, 0.055]);
    blob(eye, whiteMaterial, [0.006, 0.125, 0.161], [0.039, 0.055, 0.018]);
    eyes.push(eye);
  }

  const arms = [];
  const feet = [];
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.73, 1.12, 0);
    arm.rotation.z = side * VIEW.armRestAngle;
    blob(arm, bodyMaterial, [0, -0.3, 0], [0.21, 0.43, 0.23]);
    bodyRig.add(arm);
    arms.push(arm);
    const foot = blob(facing, bodyMaterial, [side * 0.42, 0.2, 0.26], [0.28, 0.23, 0.42]);
    foot.rotation.y = side * 0.15;
    feet.push(foot);
  }

  blob(bodyRig, bodyMaterial, [0, 0.26, -0.66], [0.29, 0.18, 0.52]);

  const contact = new THREE.Mesh(
    new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: VIEW.contactShadowColor,
      transparent: true,
      opacity: VIEW.contactShadowOpacity,
      depthWrite: false,
    }),
  );
  contact.position.y = VIEW.contactShadowHeight;
  contact.scale.set(VIEW.contactShadowRadius, 1, VIEW.contactShadowDepth);
  root.add(contact);

  let walkAmount = 0;
  let armAmount = 0;
  const originalColor = bodyMaterial.color.clone(),
    warmColor = new THREE.Color(ENDING.creatureWarmTint);
  let endingWarmth = 0,
    endingSquash = 0,
    endingAirborne = false;

  return {
    root,
    /** Applies on top of the next `update`, whatever the call order within a frame. */
    setEndingPose({ warmth = 0, squash = 0, airborne = false } = {}) {
      if (warmth !== endingWarmth) {
        endingWarmth = warmth;
        bodyMaterial.color.copy(originalColor).lerp(warmColor, warmth);
      }
      endingSquash = squash;
      endingAirborne = airborne;
      contact.visible = !airborne;
    },
    reset(state) {
      walkAmount = 0;
      armAmount = 0;
      facing.rotation.y = state.heading;
    },
    update(state, elapsedSeconds, deltaSeconds) {
      root.position.set(state.x, 0, state.y);
      const turn = Math.atan2(Math.sin(state.heading - facing.rotation.y), Math.cos(state.heading - facing.rotation.y));
      facing.rotation.y += turn * (1 - Math.exp(-VIEW.turnRate * deltaSeconds));
      walkAmount = THREE.MathUtils.damp(walkAmount, Number(state.moving), 12, deltaSeconds);
      armAmount = THREE.MathUtils.damp(
        armAmount,
        Number(state.moving || endingAirborne),
        state.moving || endingAirborne ? VIEW.armRaiseRate : VIEW.armLowerRate,
        deltaSeconds,
      );
      const stride = walkPhase(state.distance);
      const hop = Math.abs(Math.sin(stride));
      const breathe = Math.sin(elapsedSeconds * 2.7);
      const bounce = hop * walkAmount;
      bodyRig.position.y = bounce * VIEW.hopHeight;
      bodyRig.scale.set(
        (1 + breathe * 0.012 - bounce * 0.045) * (1 + endingSquash / 2),
        (1 - breathe * 0.012 + bounce * 0.07) * (1 - endingSquash),
        1,
      );
      bodyRig.rotation.z = Math.sin(stride) * walkAmount * 0.065;

      for (let index = 0; index < arms.length; index++) {
        const side = index === 0 ? -1 : 1;
        arms[index].rotation.z =
          side * THREE.MathUtils.lerp(VIEW.armRestAngle, VIEW.armRaisedAngle, armAmount) +
          breathe * 0.02 * (1 - armAmount);
        arms[index].rotation.x = Math.sin(stride + index * Math.PI) * VIEW.armSwingAmplitude * armAmount;
        feet[index].position.y = 0.2 + Math.max(0, Math.sin(stride + index * Math.PI)) * walkAmount * 0.2;
        feet[index].position.z = 0.26 + Math.sin(stride + index * Math.PI) * walkAmount * 0.2;
        feet[index].rotation.x = Math.sin(stride + index * Math.PI) * walkAmount * 0.25;
      }

      const blinkCycle = elapsedSeconds % 4.6;
      const blink = blinkCycle > 4.4 ? 0.08 + Math.abs(blinkCycle - 4.5) * 9.2 : 1;
      for (const eye of eyes) eye.scale.y = blink;
    },
  };
}
