import * as THREE from 'three';
import { CASTLE as C, FOREST as F } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

export function createForestBackdrop() {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  const valley = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x778366, roughness: 1, flatShading: true }));
  valley.scale.set(45, 1, 30);
  valley.position.set(0, -18.1, -19);
  root.add(valley);
  for (let index = 0; index < 10; index++) kit.place('hill', [0x829d85, 0x9ea79b, 0x9ba6af][index % 3],
    [-35 + index * 7, -19, -29 - variation(index) * 18], [13, 5 + variation(index * 7) * 5, 11]);
  kit.box(-28, -13, -12, 11, 5, 6, C.stone[2]);
  for (let index = 0; index < 7; index++) {
    const x = -33 + index * 1.65;
    const h = 5 + variation(index) * 6;
    const y = -11 - variation(index * 4) * 5;
    kit.place('cylinder', C.stone[index % C.stone.length], [x, -17 + h / 2, y], [0.7, h, 0.7]);
    kit.place('cone', C.roof[index % C.roof.length], [x, -16 + h, y], [1.05, 2.7, 1.05]);
    kit.box(x, -14.3 + h, y, 0.04, 0.8, 0.04, C.gold);
    kit.box(x + 0.2, -14 + h, y, 0.4, 0.22, 0.04, C.cloth);
  }
  // An elevated approach bridge connects the forest's horizon to the distant castle.
  kit.box(-22, -10.5, -6, 4, 0.6, 13, C.stone[1]);
  for (let index = 0; index < 4; index++) {
    kit.box(-22, -15, -11 + index * 3.2, 3.1, 9, 0.8, C.stone[0]);
    for (const side of [-1, 1]) kit.box(-22 + side * 1.8, -9.7, -11 + index * 3.2, 0.35, 1.4, 3.3, C.trim);
  }
  for (let index = 0; index < 24; index++) {
    const x = -24 + variation(index + 1) * 47;
    const y = -18 - variation(index + 5) * 12;
    const h = 4 + variation(index * 8) * 4;
    kit.place('cylinder', F.bark[index % F.bark.length], [x, h / 2 - 18, y], [0.24, h, 0.24]);
    kit.place('leaf', F.foliage[index % F.foliage.length], [x, h - 16.5, y], [2.2, 2.5, 2.2]);
  }
  kit.finish();
  return root;
}
