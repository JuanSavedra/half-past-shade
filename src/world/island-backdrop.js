import * as THREE from 'three';
import { ISLANDS as I } from '../config.js';
import { variation } from './castle-kit.js';
import { createStageScenery } from './stage-scenery.js';
import { BACKDROP_STENCIL_BASE, createShadowRenderer } from '../shadow/render.js';
import { directionalLighting } from '../time/lighting.js';

/** @param {object[]} history Earlier campaign worlds, oldest first; may be empty (clouds only). */
export function createIslandBackdrop(history) {
  const root = new THREE.Group();
  const islands = [];
  // Earlier stages keep their own data, shapes, and shadows, below the current island.
  for (const [index, world] of [...history].reverse().entries()) {
    const scenery = createStageScenery(world);
    const shadows = createShadowRenderer({ stencilRef: BACKDROP_STENCIL_BASE + index });
    scenery.root.add(shadows.root);
    scenery.root.position.set(
      I.historyOffset.x - index * 3,
      I.historyOffset.y - index * 10,
      I.historyOffset.z - index * 17,
    );
    scenery.root.scale.setScalar(I.historyScale / (1 + index * 0.45));
    scenery.update({ x: Infinity, y: Infinity }, 0, true);
    root.add(scenery.root);
    islands.push({ world, shadows });
  }
  const cloudGeometry = new THREE.IcosahedronGeometry(1, 1);
  const cloudMaterial = new THREE.MeshBasicMaterial({
    color: 0xf2e2cd,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
  });
  const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, 40);
  const transform = new THREE.Object3D();
  for (let index = 0; index < 10; index++) {
    const x = -43 + variation(index + 12) * 83;
    const y = -19 - variation(index + 3) * 11;
    const z = -21 + variation(index + 26) * 34;
    for (let cloud = 0; cloud < 4; cloud++) {
      transform.position.set(x + cloud * 2.6, y + variation(index + cloud) * 0.7, z);
      transform.scale.set(3.9, 1.6, 2.6);
      transform.updateMatrix();
      clouds.setMatrixAt(index * 4 + cloud, transform.matrix);
    }
  }
  clouds.instanceMatrix.needsUpdate = true;
  root.add(clouds);
  const night = new THREE.Color(0x625c78),
    day = new THREE.Color(0xf2e2cd);
  let previousLighting = null;
  let previousDirectional = null;
  return {
    root,
    update(lighting) {
      cloudMaterial.color.copy(lighting.sun.isDaytime ? day : night);
      // Earlier islands show the directional shadows of the current stage's sun or moon. The stage's lamps stand
      // elsewhere and the islands never draw lamp shadows, so they are left out instead of projected for nothing.
      if (lighting !== previousLighting) {
        previousLighting = lighting;
        previousDirectional = directionalLighting(lighting);
      }
      for (const { world, shadows } of islands)
        shadows.update(world.lightField.update(previousDirectional).directionalShadows);
    },
  };
}
