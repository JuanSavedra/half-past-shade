import * as THREE from 'three';

export function createStoneGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.46, -0.46);
  shape.lineTo(0.46, -0.46);
  shape.lineTo(0.46, 0.46);
  shape.lineTo(-0.46, 0.46);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 1,
    steps: 1,
  });
  geometry.translate(0, 0, -0.46);
  return geometry;
}

export const variation = (index) => {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export function createCastleKit(root) {
  const geometries = {
    box: createStoneGeometry(),
    leaf: new THREE.IcosahedronGeometry(1, 0),
    bloom: new THREE.IcosahedronGeometry(1, 0),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
    cone: new THREE.ConeGeometry(1, 1, 10),
    hill: new THREE.SphereGeometry(1, 12, 6),
  };
  const batches = new Map();
  const materials = new Map();
  const transform = new THREE.Object3D();
  const color = new THREE.Color();
  function material(key) {
    if (!materials.has(key))
      materials.set(
        key,
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          flatShading: true,
          roughness: 0.95,
          ...(key === 'glow' || key.endsWith(':glow') ? { emissive: 0xffb852, emissiveIntensity: 1.6 } : {}),
          ...(key.startsWith('cover:') ? { transparent: true } : {}),
        }),
      );
    return materials.get(key);
  }
  function place(kind, tint, position, scale, rotation = [0, 0, 0], key = 'stone', quaternion) {
    const batchKey = `${kind}:${key}`;
    if (!batches.has(batchKey)) batches.set(batchKey, { kind, key, instances: [] });
    transform.position.set(...position);
    transform.scale.set(...scale);
    transform.rotation.set(...rotation);
    if (quaternion) transform.quaternion.copy(quaternion);
    transform.updateMatrix();
    batches.get(batchKey).instances.push({ matrix: transform.matrix.clone(), tint });
  }
  return {
    place,
    box(x, height, y, w, h, d, tint, key = 'stone') {
      place('box', tint, [x, height, y], [w, h, d], [0, 0, 0], key);
    },
    segment(a, b, radius, tint, key = 'stone') {
      const direction = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
      const midpoint = new THREE.Vector3(...a).add(new THREE.Vector3(...b)).multiplyScalar(0.5);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.clone().normalize(),
      );
      place('cylinder', tint, midpoint.toArray(), [radius, direction.length(), radius], [0, 0, 0], key, quaternion);
    },
    mesh(geometry, tint) {
      const mesh = new THREE.Mesh(geometry, material(`mesh:${tint}`));
      mesh.material.color.setHex(tint);
      root.add(mesh);
      return mesh;
    },
    finish() {
      for (const { kind, key, instances } of batches.values()) {
        const mesh = new THREE.InstancedMesh(geometries[kind], material(key), instances.length);
        instances.forEach((instance, index) => {
          mesh.setMatrixAt(index, instance.matrix);
          mesh.setColorAt(index, color.setHex(instance.tint));
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor.needsUpdate = true;
        // Instances never move after this point, so the instance bounding sphere three.js computes on the first
        // render stays valid and frustum culling skips batches outside the view (most earlier-island copies).
        root.add(mesh);
      }
      const used = new Set([...batches.values()].map((batch) => batch.kind));
      for (const [kind, geometry] of Object.entries(geometries)) if (!used.has(kind)) geometry.dispose();
      return materials;
    },
  };
}
