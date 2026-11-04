import * as THREE from 'three';
import { PLAYER, SHADOW_VIEW } from '../config.js';
import { COPY } from '../ui/copy.js';
import { formatClock } from '../ui/clock.js';
import { isPointInShadow } from '../shadow/query.js';

export function createDebugOverlay(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const material = new THREE.MeshBasicMaterial({ color: SHADOW_VIEW.debugOutsideColor, depthTest: false });
  const insideMaterial = new THREE.MeshBasicMaterial({ color: SHADOW_VIEW.debugInsideColor, depthTest: false });
  const inactiveMaterial = new THREE.MeshBasicMaterial({ color: SHADOW_VIEW.debugInactiveColor, depthTest: false });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(PLAYER.radius - 0.015, PLAYER.radius, 40).rotateX(-Math.PI / 2),
    material,
  );
  root.add(ring);
  const pointGeometry = new THREE.SphereGeometry(0.05, 8, 6);
  const samples = [];
  const sampleRadius = PLAYER.sampleRadiusFactor * PLAYER.radius;
  for (const [x, y] of [[0, 0], [sampleRadius, 0], [-sampleRadius, 0], [0, sampleRadius], [0, -sampleRadius]]) {
    const point = new THREE.Mesh(pointGeometry, material);
    point.position.set(x, 0, y);
    point.renderOrder = 10;
    root.add(point);
    samples.push({ point, x, y });
  }

  const polygonGeometry = new THREE.BufferGeometry();
  const polygonMaterial = new THREE.LineBasicMaterial({
    color: SHADOW_VIEW.debugPolygonColor, depthTest: false, depthWrite: false,
  });
  const polygons = new THREE.LineSegments(polygonGeometry, polygonMaterial);
  polygons.visible = false;
  polygons.frustumCulled = false;
  polygons.renderOrder = 20;
  scene.add(polygons);
  let previousShadows;

  function updatePolygons(shadows) {
    if (previousShadows === shadows) return;
    previousShadows = shadows;
    const vertexCount = shadows.reduce((sum, { polygon }) => sum + polygon.length * 2, 0);
    if (vertexCount === 0) {
      polygonGeometry.setDrawRange(0, 0);
      return;
    }
    let position = polygonGeometry.getAttribute('position');
    if (!position || position.count < vertexCount) {
      polygonGeometry.dispose();
      position = new THREE.BufferAttribute(new Float32Array(vertexCount * 3 * 2), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      polygonGeometry.setAttribute('position', position);
    }
    let vertex = 0;
    for (const { polygon } of shadows) {
      for (let index = 0; index < polygon.length; index++) {
        for (const point of [polygon[index], polygon[(index + 1) % polygon.length]]) {
          position.setXYZ(vertex++, point.x, SHADOW_VIEW.debugHeight, point.y);
        }
      }
    }
    position.needsUpdate = true;
    polygonGeometry.setDrawRange(0, vertexCount);
  }

  const label = document.createElement('pre');
  label.className = 'debug-overlay';
  label.hidden = true;
  document.body.append(label);

  return {
    toggle() {
      root.visible = !root.visible;
      polygons.visible = root.visible;
      label.hidden = !root.visible;
    },
    update(state, clock, sun, shadows, phase) {
      if (!root.visible) return;
      updatePolygons(shadows);
      polygons.visible = shadows.length > 0;
      root.position.set(state.x, 0.05, state.y);
      for (const sample of samples) {
        const shaded = sun.isDaytime && isPointInShadow({ x: state.x + sample.x, y: state.y + sample.y }, shadows);
        sample.point.material = !sun.isDaytime ? inactiveMaterial : shaded ? insideMaterial : material;
      }
      const sunDescription = sun.isDaytime
        ? `${COPY.debug.sun}: ${(sun.azimuth * 180 / Math.PI).toFixed(1)}° / ${(sun.elevation * 180 / Math.PI).toFixed(1)}°`
        : COPY.debug.night;
      const centerQuery = !sun.isDaytime ? COPY.debug.queryInactive
        : isPointInShadow(state, shadows) ? COPY.debug.inside : COPY.debug.outside;
      label.textContent = `${COPY.debug.title}\nx: ${state.x.toFixed(2)}  y: ${state.y.toFixed(2)}\n${COPY.debug.radius}: ${PLAYER.radius} · ${COPY.debug.samples}\n${COPY.debug.time}: ${formatClock(clock.hour)}\n${COPY.debug.lighting}\n${sunDescription}\n${COPY.debug.collisions}\n${COPY.debug.shadows}: ${shadows.length}\n${COPY.debug.centerQuery}: ${centerQuery}\n${COPY.debug.phase}: ${COPY.debug.phases[phase]}\n${COPY.debug.safety}\n${COPY.debug.contact}`;
    },
    dispose() {
      label.remove();
      root.removeFromParent();
      polygons.removeFromParent();
      ring.geometry.dispose();
      pointGeometry.dispose();
      material.dispose();
      insideMaterial.dispose();
      inactiveMaterial.dispose();
      polygonGeometry.dispose();
      polygonMaterial.dispose();
    },
  };
}
