import * as THREE from 'three';
import { CASTLE, ENDING, FOREST } from '../config.js';
import { disposeObject3D } from '../app/dispose.js';
import { compileTrees } from '../level/natural.js';
import { createLightField } from '../shadow/query.js';
import { createLightFieldRenderer } from '../shadow/render.js';
import { getActiveDirectional } from '../shadow/style.js';
import { createCameraRig } from './camera-rig.js';
import { createCastleKit } from './castle-kit.js';
import { createNaturalMeshes } from './natural-meshes.js';

/** A cinematic set, never registered as a puzzle or used by the simulation. */
export function createEndingSummit(camera) {
  const config = ENDING.summit;
  const root = new THREE.Group();
  root.visible = false;
  const kit = createCastleKit(root);
  const { width, depth, height } = config;
  const bounds = { minX: -width / 2, maxX: width / 2, minY: -depth / 2, maxY: depth / 2 };
  kit.box(0, -height / 2 - 0.15, 0, width, height, depth, CASTLE.stone[0]);
  kit.box(0, -0.15, 0, width + 0.5, 0.3, depth + 0.5, CASTLE.trim);
  // Stone courses and corner quoins make the tall base read as a tower, rather than a floating slab.
  for (let row = 0; row < config.masonryRows; row++) {
    const y = -((row + 0.5) * height) / config.masonryRows;
    for (const x of [-width / 2, width / 2])
      for (const z of [-depth / 2, depth / 2])
        kit.box(x, y, z, 0.7, height / config.masonryRows - 0.06, 0.7, CASTLE.stone[row % CASTLE.stone.length]);
    kit.box(0, y - height / config.masonryRows / 2, depth / 2, width, 0.04, 0.04, CASTLE.mortar);
    kit.box(width / 2, y - height / config.masonryRows / 2, 0, 0.04, 0.04, depth, CASTLE.mortar);
    for (let column = 1; column < config.masonryColumns; column++) {
      const t = (column + (row % 2) * 0.5) / config.masonryColumns - 0.5;
      const courseHeight = height / config.masonryRows - 0.06;
      kit.box(t * width, y, depth / 2, 0.04, courseHeight, 0.04, CASTLE.mortar);
      kit.box(width / 2, y, t * depth, 0.04, courseHeight, 0.04, CASTLE.mortar);
    }
  }
  for (const side of [-1, 1]) {
    kit.box(0, 0.18, (side * depth) / 2, width, 0.36, 0.45, CASTLE.stone[2]);
    kit.box((side * width) / 2, 0.18, 0, 0.45, 0.36, depth, CASTLE.stone[2]);
    for (let index = 0; index < config.merlonsPerSide; index++) {
      const t = index / (config.merlonsPerSide - 1) - 0.5;
      kit.box(t * width, 0.55, (side * depth) / 2, 0.85, 0.75, 0.6, CASTLE.trim);
      kit.box((side * width) / 2, 0.55, t * depth, 0.6, 0.75, 0.85, CASTLE.trim);
    }
  }
  // A single tree grows in a small soil bed at the rear; both characters stay unobstructed in front of it.
  kit.box(config.tree.x, 0.015, config.tree.y, 2.2, 0.03, 2, FOREST.bark[0]);
  kit.finish();
  const compiled = { parts: [], colliders: [] };
  compileTrees([config.tree], compiled);
  const tree = createNaturalMeshes(
    compiled.parts,
    (part) => (part.appearance === 'bark' ? FOREST.bark : FOREST.foliage),
    () => false,
  );
  const field = createLightField(compiled.parts, bounds);
  const shadows = createLightFieldRenderer({ bounds });
  root.add(tree.root, shadows.root);
  let cameraRig = null;
  let previousLighting = null;
  let lighting = null;
  return {
    root,
    get cameraRig() {
      return cameraRig;
    },
    show(player) {
      root.position.set(player.x, 0, player.y);
      root.visible = true;
      const framing = config.camera;
      cameraRig = createCameraRig(camera, {
        ...framing,
        focus: { x: player.x + framing.focus.x, y: framing.focus.y, z: player.y + framing.focus.z },
      });
    },
    hide() {
      root.visible = false;
    },
    update(session, style) {
      if (!root.visible) return;
      // Only celestial lighting belongs to this separate set. Final-puzzle lamps stay in their own world.
      if (previousLighting !== session.lighting) {
        previousLighting = session.lighting;
        lighting = { ...previousLighting, lights: previousLighting.lights.filter((light) => light.kind !== 'lamp') };
      }
      shadows.setStyle(style);
      shadows.update(field.update(lighting), getActiveDirectional(session));
    },
    dispose() {
      shadows.dispose();
      disposeObject3D(root);
    },
  };
}
