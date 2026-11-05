import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createNaturalMeshes(parts, paletteFor, canFade, groupFor = (part) => part.structureId) {
  const root = new THREE.Group();
  const batches = new Map();
  const materials = new Map();
  for (const [index, part] of parts.entries()) {
    const palette = paletteFor(part);
    if (!palette) continue;
    const tint = palette[Math.abs(part.seed ?? batches.size) % palette.length];
    const key = `${part.appearance}:${groupFor(part, index)}:${tint}`;
    if (!batches.has(key)) batches.set(key, { geometries: [], tint, part });
    batches.get(key).geometries.push(new ConvexGeometry(part.vertices.map((p) => new THREE.Vector3(p.x, p.z, p.y))));
  }
  for (const [key, batch] of batches) {
    const material = new THREE.MeshStandardMaterial({
      color: batch.tint,
      roughness: 1,
      flatShading: true,
      transparent: canFade(batch.part),
    });
    const geometry = mergeGeometries(batch.geometries);
    geometry.computeBoundingBox();
    for (const source of batch.geometries) source.dispose();
    root.add(new THREE.Mesh(geometry, material));
    materials.set(key, { material, part: batch.part, bounds: geometry.boundingBox });
  }
  return { root, materials };
}
