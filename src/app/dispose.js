/**
 * Disposes geometries, materials (including material arrays), textures referenced by materials,
 * and InstancedMesh buffers below root, each resource exactly once. Objects and resources with
 * userData.shared === true are skipped; their creator disposes them.
 * @param {import('three').Object3D} root
 * @param {{ removeFromParent?: boolean }} [options]
 */
export function disposeObject3D(root, { removeFromParent = true } = {}) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const instanced = new Set();
  const isShared = (resource) => resource?.userData?.shared === true;
  root.traverse((object) => {
    if (isShared(object)) return;
    if (object.geometry && !isShared(object.geometry)) geometries.add(object.geometry);
    if (object.material)
      for (const material of Array.isArray(object.material) ? object.material : [object.material])
        if (!isShared(material)) materials.add(material);
    if (object.isInstancedMesh) instanced.add(object);
  });
  for (const material of materials)
    for (const value of Object.values(material)) if (value?.isTexture && !isShared(value)) textures.add(value);
  if (removeFromParent) root.removeFromParent();
  for (const mesh of instanced) mesh.dispose();
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
}
