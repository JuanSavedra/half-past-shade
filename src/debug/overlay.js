import * as THREE from 'three';
import { PLAYER } from '../config.js';
import { COPY } from '../ui/copy.js';
import { formatClock } from '../ui/clock.js';

export function createDebugOverlay(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const material = new THREE.MeshBasicMaterial({ color: 0xf25429, depthTest: false });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(PLAYER.radius - 0.015, PLAYER.radius, 40).rotateX(-Math.PI / 2),
    material,
  );
  root.add(ring);
  const pointGeometry = new THREE.SphereGeometry(0.05, 8, 6);
  for (const [x, y] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
    const point = new THREE.Mesh(pointGeometry, material);
    point.position.set(x * PLAYER.radius, 0, y * PLAYER.radius);
    point.renderOrder = 10;
    root.add(point);
  }

  const label = document.createElement('pre');
  label.className = 'debug-overlay';
  label.hidden = true;
  document.body.append(label);

  return {
    toggle() {
      root.visible = !root.visible;
      label.hidden = !root.visible;
    },
    update(state, clock, sun) {
      if (!root.visible) return;
      root.position.set(state.x, 0.05, state.y);
      const sunDescription = sun.isDaytime
        ? `${COPY.debug.sun}: ${(sun.azimuth * 180 / Math.PI).toFixed(1)}° / ${(sun.elevation * 180 / Math.PI).toFixed(1)}°`
        : COPY.debug.night;
      label.textContent = `${COPY.debug.title}\nx: ${state.x.toFixed(2)}  y: ${state.y.toFixed(2)}\n${COPY.debug.radius}: ${PLAYER.radius} · ${COPY.debug.samples}\n${COPY.debug.time}: ${formatClock(clock.hour)}\n${COPY.debug.lighting}\n${sunDescription}\n${COPY.debug.collisions}\n${COPY.debug.shadows}\n${COPY.debug.contact}`;
    },
    dispose() {
      label.remove();
      root.removeFromParent();
      ring.geometry.dispose();
      pointGeometry.dispose();
      material.dispose();
    },
  };
}
