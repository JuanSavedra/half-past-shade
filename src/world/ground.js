import * as THREE from 'three';
import { VIEW, WORLD } from '../config.js';

export function createGround() {
  const ground = new THREE.Group();
  const count = WORLD.size / WORLD.tileSize;
  const geometry = new THREE.PlaneGeometry(WORLD.tileSize - 0.025, WORLD.tileSize - 0.025);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  const tiles = new THREE.InstancedMesh(geometry, material, count * count);
  const matrix = new THREE.Matrix4();
  const colors = VIEW.tiles.map((color) => new THREE.Color(color));

  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      const index = row * count + column;
      matrix.makeTranslation(
        (column + 0.5) * WORLD.tileSize - WORLD.size / 2,
        0,
        (row + 0.5) * WORLD.tileSize - WORLD.size / 2,
      );
      tiles.setMatrixAt(index, matrix);
      tiles.setColorAt(index, colors[(row + column) % 2]);
    }
  }
  tiles.instanceMatrix.needsUpdate = true;
  tiles.instanceColor.needsUpdate = true;
  ground.add(tiles);

  const base = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size, WORLD.size).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: VIEW.grout, roughness: 1 }),
  );
  base.position.y = -0.01;
  ground.add(base);

  return ground;
}
