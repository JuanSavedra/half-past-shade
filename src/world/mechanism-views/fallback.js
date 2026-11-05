// Development placeholder for mechanism types without a view: one box per part of the mechanism.
import * as THREE from 'three';
import { MECHANISM_VIEW } from '../../config.js';

export default {
  type: 'fallback',
  create(spec) {
    const root = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({
      color: MECHANISM_VIEW.fallbackColor,
      flatShading: true,
      roughness: 0.95,
    });
    let previousParts;

    function clear() {
      for (const mesh of [...root.children]) {
        mesh.geometry.dispose();
        root.remove(mesh);
      }
    }

    return {
      root,
      update(_state, frame) {
        if (frame.parts === previousParts) return;
        previousParts = frame.parts;
        clear();
        for (const part of frame.parts) {
          if (part.structureId !== spec.id) continue;
          const height = Math.max(part.z1 - part.z0, 1e-3);
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(part.w, height, part.d), material);
          mesh.position.set(part.x, (part.z0 + part.z1) / 2, part.y);
          root.add(mesh);
        }
      },
      dispose() {
        clear();
        material.dispose();
      },
    };
  },
};
