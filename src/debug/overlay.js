import * as THREE from 'three';
import { EXPOSURE, LAMP, PLAYER, SHADOW_VIEW } from '../config.js';
import { COPY } from '../ui/copy.js';
import { stageName } from '../ui/stage-card.js';
import { createEdgeSampleOffsets } from '../game/exposure.js';
import { clockHour } from '../time/clock.js';
import {
  appendEventHistory,
  buildDebugLines,
  exitSegments,
  interactTarget,
  lampSegments,
  lightPolygonSegments,
  probeStatuses,
  raySegments,
  solutionPath,
} from './readout.js';

/**
 * Development-only F1 overlay: per-light shadow outlines, lamp reach and interaction rings, light rays, the exit,
 * the level solution, creature probes, and a text readout, all read from the live session. It never changes state.
 * @param {THREE.Scene} scene
 * @param {{ stages?: Array<{ id: string }>, onSelectStage?: (id: string) => void }} [options]
 */
export function createDebugOverlay(scene, { stages, onSelectStage } = {}) {
  // Segment color and draw layer (lowest first) by kind; built here so production builds drop it with the overlay.
  const KIND_STYLE = {
    sun: { color: SHADOW_VIEW.debugPolygonColor, layer: 0 },
    moon: { color: SHADOW_VIEW.debugMoonPolygonColor, layer: 1 },
    lamp: { color: SHADOW_VIEW.debugLampPolygonColor, layer: 2 },
    'lamp-reach-on': { color: SHADOW_VIEW.debugLampReachOnColor, layer: 3 },
    'lamp-reach-off': { color: SHADOW_VIEW.debugLampReachOffColor, layer: 3 },
    'interact-range': { color: SHADOW_VIEW.debugInteractColor, layer: 4 },
    'interact-target': { color: SHADOW_VIEW.debugInteractColor, layer: 4 },
    exit: { color: SHADOW_VIEW.debugExitColor, layer: 5 },
    ray: { color: SHADOW_VIEW.debugRayColor, layer: 6 },
    solution: { color: SHADOW_VIEW.debugSolutionColor, layer: 7 },
    'solution-mark': { color: SHADOW_VIEW.debugSolutionColor, layer: 7 },
  };
  const KIND_RGB = Object.fromEntries(
    Object.entries(KIND_STYLE).map(([kind, { color }]) => [kind, new THREE.Color(color)]),
  );
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const materials = {
    lit: new THREE.MeshBasicMaterial({ color: SHADOW_VIEW.debugOutsideColor, depthTest: false }),
    shaded: new THREE.MeshBasicMaterial({ color: SHADOW_VIEW.debugInsideColor, depthTest: false }),
    inactive: new THREE.MeshBasicMaterial({ color: SHADOW_VIEW.debugInactiveColor, depthTest: false }),
  };
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(PLAYER.radius - 0.015, PLAYER.radius, 40).rotateX(-Math.PI / 2),
    materials.inactive,
  );
  root.add(ring);
  const pointGeometry = new THREE.SphereGeometry(0.05, 8, 6);
  const defaultOffsets = createEdgeSampleOffsets(PLAYER.sampleRadiusFactor * PLAYER.radius, EXPOSURE.edgeSampleCount);
  /** @type {THREE.Mesh[]} */
  const probes = [];

  /** @param {number} count */
  function ensureProbes(count) {
    while (probes.length < count) {
      const probe = new THREE.Mesh(pointGeometry, materials.inactive);
      probe.renderOrder = 10;
      root.add(probe);
      probes.push(probe);
    }
    while (probes.length > count) probes.pop()?.removeFromParent();
  }

  const lineGeometry = new THREE.BufferGeometry();
  const lineMaterial = new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false });
  const lines = new THREE.LineSegments(lineGeometry, lineMaterial);
  lines.visible = false;
  lines.frustumCulled = false;
  lines.renderOrder = 20;
  scene.add(lines);
  let capacity = 0;

  /** @param {Array<{ a: { x: number, y: number }, b: { x: number, y: number }, kind: keyof typeof KIND_STYLE }>} segments */
  function writeSegments(segments) {
    const vertexCount = segments.length * 2;
    if (vertexCount === 0) {
      lineGeometry.setDrawRange(0, 0);
      return;
    }
    if (vertexCount > capacity) {
      capacity = Math.max(vertexCount, capacity * 2);
      lineGeometry.dispose();
      const position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
      const color = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      color.setUsage(THREE.DynamicDrawUsage);
      lineGeometry.setAttribute('position', position);
      lineGeometry.setAttribute('color', color);
    }
    const position = lineGeometry.getAttribute('position');
    const color = lineGeometry.getAttribute('color');
    let vertex = 0;
    for (const { a, b, kind } of segments) {
      const height = SHADOW_VIEW.debugHeight + KIND_STYLE[kind].layer * SHADOW_VIEW.debugLayerStep;
      const rgb = KIND_RGB[kind];
      for (const point of [a, b]) {
        position.setXYZ(vertex, point.x, height, point.y);
        color.setXYZ(vertex, rgb.r, rgb.g, rgb.b);
        vertex += 1;
      }
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
    lineGeometry.setDrawRange(0, vertexCount);
  }

  // Identity caches: each segment list is rebuilt only when the state it reads changes.
  let cache = {};
  let history = [];
  let previousText = '';

  const panel = document.createElement('section');
  panel.className = 'debug-overlay';
  panel.setAttribute('aria-label', COPY.debug.title);
  panel.hidden = true;
  const title = document.createElement('h2');
  title.textContent = COPY.debug.title;
  panel.append(title);
  const buttons = (stages ?? []).map((stage) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = stageName(stage.id);
    const select = () => onSelectStage?.(stage.id);
    button.addEventListener('click', select);
    return { id: stage.id, button, select };
  });
  if (stages) {
    const stageButtons = document.createElement('div');
    stageButtons.className = 'debug-stage-buttons';
    stageButtons.setAttribute('role', 'group');
    stageButtons.setAttribute('aria-label', COPY.debug.stages);
    stageButtons.append(...buttons.map(({ button }) => button));
    const note = document.createElement('p');
    note.className = 'debug-stage-note';
    note.textContent = COPY.debug.stageNote;
    panel.append(stageButtons, note);
  }
  const label = document.createElement('pre');
  label.className = 'debug-readout';
  // Native button navigation must not also send movement or clock input to the game.
  const onPanelKeydown = (event) => {
    if (event.code !== 'F1') event.stopPropagation();
  };
  panel.addEventListener('keydown', onPanelKeydown);
  panel.append(label);
  document.body.append(panel);

  function invalidate() {
    cache = {};
    previousText = '';
  }

  return {
    toggle() {
      root.visible = !root.visible;
      lines.visible = root.visible;
      panel.hidden = !root.visible;
      if (root.visible) invalidate();
    },
    setStage(stageId) {
      for (const { id, button } of buttons) {
        const selected = id === stageId;
        button.disabled = selected;
        button.setAttribute('aria-pressed', String(selected));
      }
      history = [];
      invalidate();
      lineGeometry.setDrawRange(0, 0);
    },
    /** @param {import('./readout.js').DebugSnapshot} snapshot */
    update(snapshot) {
      if (!root.visible) return;
      const { session, stage } = snapshot;
      const { player, field, lighting, lamps } = session;
      const world = stage.world;
      const exit = snapshot.exit ?? world.exit;
      let changed = false;

      if (cache.field !== field) {
        cache.polygons = lightPolygonSegments(field);
        changed = true;
      }
      const moved = cache.x !== player.x || cache.y !== player.y;
      if (moved || cache.lamps !== lamps) {
        cache.lampSegments = lampSegments(
          lamps,
          player,
          LAMP.interactRadius,
          interactTarget(world, player)?.id ?? null,
        );
        changed = true;
      }
      if (moved || cache.field !== field) {
        cache.rays = raySegments(lighting, field, player, SHADOW_VIEW.debugRayLength);
        changed = true;
      }
      if (cache.levelId !== stage.levelId || cache.level !== stage.level || cache.exit !== exit) {
        cache.stageSegments = [
          ...exitSegments(exit, PLAYER.radius),
          ...solutionPath(stage.level?.solution, world.start).segments,
        ];
        changed = true;
      }
      Object.assign(cache, {
        field,
        lamps,
        x: player.x,
        y: player.y,
        levelId: stage.levelId,
        level: stage.level,
        exit,
      });
      if (changed) writeSegments([...cache.polygons, ...cache.lampSegments, ...cache.rays, ...cache.stageSegments]);

      root.position.set(player.x, 0.05, player.y);
      const statuses = probeStatuses(session, defaultOffsets);
      ensureProbes(statuses.length);
      statuses.forEach((probe, index) => {
        probes[index].position.set(probe.dx, 0, probe.dy);
        probes[index].material = materials[probe.status];
      });
      ring.material = materials[statuses[0].status];

      const hour = clockHour(session.clock, world.time);
      history = appendEventHistory(history, snapshot.events, hour, SHADOW_VIEW.debugEventHistory);
      const text = buildDebugLines(snapshot, history, COPY.debug).join('\n');
      if (text !== previousText) {
        previousText = text;
        label.textContent = text;
      }
    },
    dispose() {
      panel.removeEventListener('keydown', onPanelKeydown);
      for (const { button, select } of buttons) button.removeEventListener('click', select);
      panel.remove();
      root.removeFromParent();
      lines.removeFromParent();
      ring.geometry.dispose();
      pointGeometry.dispose();
      for (const material of Object.values(materials)) material.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
    },
  };
}
