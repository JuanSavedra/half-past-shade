import * as THREE from 'three';
import { ENDING } from '../config.js';
import { disposeObject3D } from '../app/dispose.js';

/** Cosmetic companion only: never registered with the world, light field, or collisions. */
export function createFriendlySunModel() {
  const root = new THREE.Group(),
    rig = new THREE.Group(),
    rays = new THREE.Group();
  const config = ENDING.sun,
    colors = ENDING.sunColors;
  root.add(rig);
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: colors.body,
    emissive: colors.emissive,
    emissiveIntensity: colors.emissiveIntensity,
    flatShading: true,
    roughness: 0.8,
    transparent: true,
  });
  const rayMaterial = new THREE.MeshStandardMaterial({ color: colors.rays, flatShading: true, transparent: true });
  const faceMaterial = new THREE.MeshBasicMaterial({ color: colors.face, transparent: true });
  const haloMaterial = new THREE.MeshBasicMaterial({
    color: colors.halo,
    transparent: true,
    opacity: config.haloOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const body = new THREE.Mesh(new THREE.IcosahedronGeometry(config.radius, 1), bodyMaterial);
  rig.add(body, rays);
  const rayGeometries = config.rayLengths.map((length) => new THREE.ConeGeometry(config.rayRadius, length, 4));
  for (let i = 0; i < config.rayCount; i++) {
    const angle = (i * Math.PI * 2) / config.rayCount,
      variant = i % rayGeometries.length;
    const ray = new THREE.Mesh(rayGeometries[variant], rayMaterial);
    const radius = config.radius + config.rayLengths[variant] / 2 - 0.05;
    ray.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    ray.rotation.z = angle - Math.PI / 2;
    rays.add(ray);
  }
  const eyes = [];
  const eyeGeometry = new THREE.SphereGeometry(0.048, 6, 4);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeometry, faceMaterial);
    eye.position.set(side * 0.14, 0.07, config.radius * 0.94);
    eye.scale.z = 0.35;
    rig.add(eye);
    eyes.push(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 3, 8, Math.PI), faceMaterial);
  smile.position.set(0, -0.08, config.radius * 0.96);
  smile.rotation.z = Math.PI;
  rig.add(smile);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(config.haloRadius, 16), haloMaterial);
  halo.position.z = -0.18;
  rig.add(halo);
  let elapsed = 0,
    disposed = false;
  function setPose({ squash = 0, blink, glow = 0, opacity = 1 } = {}) {
    const cycle = elapsed % config.blinkPeriod;
    blink ??= cycle < config.blinkDuration ? Math.abs((cycle / config.blinkDuration) * 2 - 1) : 1;
    rig.scale.set(1 + squash / 2, 1 - squash, 1);
    for (const eye of eyes) eye.scale.y = Math.max(0.05, blink);
    bodyMaterial.emissiveIntensity = colors.emissiveIntensity + glow;
    for (const material of [bodyMaterial, rayMaterial, faceMaterial]) material.opacity = opacity;
    haloMaterial.opacity = config.haloOpacity * (1 + glow) * opacity;
  }
  return {
    root,
    setPose,
    update(deltaSeconds) {
      elapsed += deltaSeconds;
      rays.rotation.z = elapsed * config.rayTurnRate;
      const cycle = elapsed % config.blinkPeriod;
      setPose({ blink: cycle < config.blinkDuration ? Math.abs((cycle / config.blinkDuration) * 2 - 1) : 1 });
    },
    // Reunion poses are a function of flow progress, including the idle ray turn and blink.
    setTime(seconds) {
      elapsed = seconds;
      rays.rotation.z = seconds * config.rayTurnRate;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeObject3D(root);
    },
  };
}
