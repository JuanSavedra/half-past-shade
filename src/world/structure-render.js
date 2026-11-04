import * as THREE from 'three';
import { PLAYER, STRUCTURE_VIEW as VIEW } from '../config.js';

export function createStructureModels({ parts, covers }) {
  const root = new THREE.Group();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = new Map();

  for (const part of parts) {
    const key = `${part.structureId}:${part.role}`;
    if (!materials.has(key)) {
      materials.set(key, new THREE.MeshStandardMaterial({
        color: VIEW.colors[part.role],
        roughness: VIEW.roughness,
        flatShading: true,
        transparent: part.role === 'roof' || part.role === 'wall',
      }));
    }
    const mesh = new THREE.Mesh(geometry, materials.get(key));
    mesh.position.set(part.x, (part.z0 + part.z1) / 2, part.y);
    mesh.scale.set(part.w, part.z1 - part.z0, part.d);
    root.add(mesh);
  }

  return {
    root,
    update(state, deltaSeconds, instant = false) {
      for (const cover of covers) {
        const underneath = Math.abs(state.x - cover.x) <= cover.w / 2 + PLAYER.radius
          && Math.abs(state.y - cover.y) <= cover.d / 2 + PLAYER.radius;
        for (const [role, opacity] of [['roof', VIEW.coveredRoofOpacity], ['wall', VIEW.coveredWallOpacity]]) {
          const material = materials.get(`${cover.structureId}:${role}`);
          if (!material) continue;
          const target = underneath ? opacity : 1;
          material.opacity = instant ? target : THREE.MathUtils.damp(material.opacity, target, VIEW.fadeRate, deltaSeconds);
          material.depthWrite = material.opacity > 0.99;
        }
      }
    },
  };
}
