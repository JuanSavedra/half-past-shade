import * as THREE from 'three';
import { EXPOSURE, PLAYER, SHADOW_VIEW } from '../config.js';
import { COPY } from '../ui/copy.js';
import { stageName } from '../ui/stage-card.js';
import { isPointSafe } from '../shadow/query.js';
import { createEdgeSampleOffsets, NO_EXPOSURE } from '../game/exposure.js';

export function createDebugOverlay(scene, { stages, onSelectStage }) {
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
  const sampleRadius = PLAYER.sampleRadiusFactor * PLAYER.radius;
  const createProbe = (x, y) => {
    const point = new THREE.Mesh(pointGeometry, material);
    point.position.set(x, 0, y);
    point.renderOrder = 10;
    root.add(point);
    return point;
  };
  const centerProbe = createProbe(0, 0);
  // Same offsets as the gameplay edge exposure, colored from session.exposure (the game's own query).
  const edgeProbes = createEdgeSampleOffsets(sampleRadius, EXPOSURE.edgeSampleCount).map(({ dx, dy }) =>
    createProbe(dx, dy),
  );

  const polygonGeometry = new THREE.BufferGeometry();
  const polygonMaterial = new THREE.LineBasicMaterial({
    color: SHADOW_VIEW.debugPolygonColor,
    depthTest: false,
    depthWrite: false,
  });
  const polygons = new THREE.LineSegments(polygonGeometry, polygonMaterial);
  polygons.visible = false;
  polygons.frustumCulled = false;
  polygons.renderOrder = 20;
  scene.add(polygons);
  let previousShadows;
  let previousField;
  let fieldShadows = [];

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

  const panel = document.createElement('section');
  panel.className = 'debug-overlay';
  panel.setAttribute('aria-label', COPY.debug.title);
  panel.hidden = true;
  const title = document.createElement('h2');
  title.textContent = COPY.debug.title;
  const stageButtons = document.createElement('div');
  stageButtons.className = 'debug-stage-buttons';
  stageButtons.setAttribute('role', 'group');
  stageButtons.setAttribute('aria-label', COPY.debug.stages);
  const buttons = stages.map((stage) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = stageName(stage.id);
    const select = () => onSelectStage(stage.id);
    button.addEventListener('click', select);
    stageButtons.append(button);
    return { id: stage.id, button, select };
  });
  const note = document.createElement('p');
  note.className = 'debug-stage-note';
  note.textContent = COPY.debug.stageNote;
  const label = document.createElement('pre');
  label.className = 'debug-readout';
  // Native button navigation must not also send movement or clock input to the game.
  const onPanelKeydown = (event) => {
    if (event.code !== 'F1') event.stopPropagation();
  };
  panel.addEventListener('keydown', onPanelKeydown);
  panel.append(title, stageButtons, note, label);
  document.body.append(panel);

  return {
    toggle() {
      root.visible = !root.visible;
      polygons.visible = root.visible;
      panel.hidden = !root.visible;
    },
    setStage(stageId) {
      for (const { id, button } of buttons) {
        const selected = id === stageId;
        button.disabled = selected;
        button.setAttribute('aria-pressed', String(selected));
      }
    },
    update(state, hour, lighting, field, phase, session) {
      if (!root.visible) return;
      if (field !== previousField) {
        previousField = field;
        // Every active light's shadows: sun and moon plus each lit lamp.
        fieldShadows = field.lights.some((light) => light.kind === 'lamp')
          ? field.lights.flatMap((light) => light.shadows)
          : field.directionalShadows;
      }
      const shadows = fieldShadows;
      updatePolygons(shadows);
      polygons.visible = shadows.length > 0;
      root.position.set(state.x, 0.05, state.y);
      const lit = field.lights.length > 0;
      const exposure = session?.exposure ?? NO_EXPOSURE;
      const measured = exposure !== NO_EXPOSURE && lit;
      centerProbe.material = !measured ? inactiveMaterial : exposure.centerLit ? material : insideMaterial;
      edgeProbes.forEach((probe, index) => {
        const sample = exposure.samples[index];
        probe.material = !measured || !sample ? inactiveMaterial : sample.lit ? material : insideMaterial;
      });
      const edgeLine = `${COPY.debug.edge}: ${exposure.litCount}/${exposure.sampleCount} · ${exposure.lightId ?? COPY.debug.edgeNoLight}`;
      const degrees = (radians) => ((radians * 180) / Math.PI).toFixed(1);
      const { sun, moon } = lighting;
      const lightDescription = sun.isDaytime
        ? `${COPY.debug.sun}: ${degrees(sun.azimuth)}° / ${degrees(sun.elevation)}°`
        : moon?.isUp
          ? `${COPY.debug.moon}: ${degrees(moon.azimuth)}° / ${degrees(moon.elevation)}°`
          : lit
            ? COPY.debug.lampLightOnly
            : COPY.debug.noLight;
      const centerQuery = !lit
        ? COPY.debug.queryInactive
        : isPointSafe(state, field)
          ? COPY.debug.inside
          : COPY.debug.outside;
      const lamps = session?.lamps ?? [];
      const lampLine = lamps.length
        ? `\n${COPY.debug.lamps}: ${lamps.map((lamp) => `${lamp.id} ${lamp.active ? COPY.debug.lampOn : COPY.debug.lampOff}`).join(', ')} · ${COPY.debug.lampToggles}: ${session.lampLog.length}`
        : '';
      label.textContent = `x: ${state.x.toFixed(2)}  y: ${state.y.toFixed(2)}\n${COPY.debug.radius}: ${PLAYER.radius} · ${COPY.debug.samples}\n${COPY.debug.time}: ${hour.toFixed(2)}\n${COPY.debug.lighting}\n${lightDescription}\n${COPY.debug.collisions}\n${COPY.debug.shadows}: ${shadows.length}${lampLine}\n${COPY.debug.centerQuery}: ${centerQuery}\n${edgeLine}\n${COPY.debug.phase}: ${COPY.debug.phases[phase]}\n${session?.rules.lethalLight === false ? COPY.debug.safetyImmune : COPY.debug.safetyLethal}\n${COPY.debug.contact}`;
    },
    dispose() {
      panel.removeEventListener('keydown', onPanelKeydown);
      for (const { button, select } of buttons) button.removeEventListener('click', select);
      panel.remove();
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
