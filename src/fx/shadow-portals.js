import * as THREE from 'three';
import { SHADOW_PORTAL as FX } from '../config.js';

const clamp = (value) => THREE.MathUtils.clamp(value, 0, 1);
const ease = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

// Flat ink pools, deliberately outside the compiled world: never a light, collider, or source of safe shade.
function createPool(width, depth) {
  const root = new THREE.Group();
  const shape = new THREE.Shape();
  // A softly scalloped rectangle fills the existing trigger, including its corners.
  for (let i = 0; i <= FX.segments; i++) {
    const a = (i / FX.segments) * Math.PI * 2;
    const c = Math.cos(a),
      s = Math.sin(a);
    const ripple = 1 + Math.sin(a * 7) * 0.025;
    const x = ((Math.sign(c) * Math.abs(c) ** 0.45 * width) / 2) * ripple;
    const y = ((Math.sign(s) * Math.abs(s) ** 0.45 * depth) / 2) * ripple;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  const geometry = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const material = (color, opacity = 1) =>
    new THREE.MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
  const rim = new THREE.Mesh(geometry, material(FX.rim, 0.8));
  const ink = new THREE.Mesh(geometry, material(FX.ink));
  rim.renderOrder = 2;
  ink.renderOrder = 3;
  ink.scale.set(0.94, 1, 0.94);
  ink.position.y = 0.006;
  root.add(rim, ink);
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, FX.segments).rotateX(-Math.PI / 2),
      material(FX.ripple),
    );
    mesh.position.y = 0.012 + i * 0.002;
    mesh.renderOrder = 4;
    root.add(mesh);
    ripples.push(mesh);
  }
  const wisps = [];
  const wispGeometry = new THREE.SphereGeometry(1, 6, 4);
  const wispMaterial = material(FX.ink, 0.8);
  for (let i = 0; i < 6; i++) {
    const mesh = new THREE.Mesh(wispGeometry, wispMaterial);
    const angle = (i / 6) * Math.PI * 2;
    mesh.position.set(Math.cos(angle) * width * 0.4, 0.2, Math.sin(angle) * depth * 0.4);
    mesh.rotation.z = Math.sin(angle) * 0.45;
    mesh.renderOrder = 5;
    root.add(mesh);
    wisps.push(mesh);
  }
  root.position.y = FX.height;
  function paint(amount, time, reducedMotion) {
    root.visible = amount > 0;
    root.scale.setScalar(Math.max(0.001, amount));
    rim.material.opacity = 0.75 + (reducedMotion ? 0 : Math.sin((time * Math.PI * 2) / FX.pulseSeconds) * 0.15);
    ripples.forEach((mesh, i) => {
      const t = reducedMotion ? (i + 1) / 4 : (time * 0.4 + i / 3) % 1;
      mesh.scale.set(width * 0.42 * t, 1, depth * 0.42 * t);
      mesh.material.opacity = (1 - t) * 0.65;
    });
    wisps.forEach((mesh, i) => {
      const height = reducedMotion ? 0.24 : 0.24 + (1 + Math.sin(time * 2.4 + i * 1.7)) * 0.16;
      mesh.scale.set(0.1, height, 0.12);
      mesh.position.y = height * 0.6;
    });
  }
  return { root, paint };
}

export function createShadowPortals(world, { reducedMotion = false } = {}) {
  const root = new THREE.Group();
  root.name = 'shadow-portals';
  const entrance = createPool(FX.entranceRadius * 2, FX.entranceRadius * 2);
  entrance.root.position.set(world.start.x, FX.height, world.start.y);
  root.add(entrance.root);
  let destination = null,
    currentExit = null,
    time = 0;
  // A replaceable child owns its geometries/materials; the level view disposes the whole tree on unmount.
  function setExit(exit) {
    if (exit === currentExit) return;
    if (destination) {
      root.remove(destination.root);
      const geometries = new Set(),
        materials = new Set();
      destination.root.traverse((node) => {
        if (node.isMesh) {
          geometries.add(node.geometry);
          materials.add(node.material);
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    }
    currentExit = exit;
    destination = exit
      ? createPool(exit.kind === 'flag' ? exit.radius * 2 : exit.w, exit.kind === 'flag' ? exit.radius * 2 : exit.d)
      : null;
    if (destination) {
      destination.root.position.set(exit.x, FX.height, exit.y);
      root.add(destination.root);
    }
  }
  setExit(world.exit);
  return {
    root,
    update({ session, deltaSeconds, instant, exit = world.exit, departure = null, returning = null, ending = false }) {
      setExit(exit);
      time = instant ? 0 : time + Math.max(0, deltaSeconds);
      const spawning = session.phase === 'spawning';
      if (spawning) entrance.root.position.set(session.player.x, FX.height, session.player.y);
      const progress = session.spawnSeconds > 0 ? clamp(session.spawnElapsed / session.spawnSeconds) : 1;
      entrance.paint(spawning ? 1 - ease((progress - 0.6) / 0.4) : 0, time, reducedMotion);
      const exitAmount =
        returning !== null
          ? 1 - ease(returning)
          : ending
            ? 0
            : departure === null
              ? 1
              : 1 - ease((departure - 0.65) / 0.35);
      destination?.paint(exitAmount, time, reducedMotion);
    },
  };
}

// Apply after the normal gait/ending pose; never move the logical player or the follow-camera target.
export function applyPortalPose(root, { player, spawning, spawnProgress, departure, returning, exit, reducedMotion }) {
  const entering = spawning || returning !== null;
  const progress = entering ? ease(returning ?? spawnProgress) : departure === null ? 1 : 1 - ease(departure);
  const scale = reducedMotion ? 1 : Math.max(0.001, progress);
  root.scale.set(scale, reducedMotion ? 1 : Math.max(0.001, progress ** 1.5), scale);
  if (departure !== null && exit && !reducedMotion) {
    const pull = ease(departure);
    root.position.x = THREE.MathUtils.lerp(player.x, exit.x, pull);
    root.position.z = THREE.MathUtils.lerp(player.y, exit.y, pull);
  }
  if (returning !== null && exit && !reducedMotion) {
    root.position.x = THREE.MathUtils.lerp(exit.x, player.x, ease(returning));
    root.position.z = THREE.MathUtils.lerp(exit.y, player.y, ease(returning));
  }
  root.visible =
    root.visible && (reducedMotion ? (!spawning && departure === null) || returning !== null : progress > 0.001);
}
