import * as THREE from 'three';
import { CASTLE as C } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

export function createBackdrop() {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  // Scenery outside the playable terrace has no collision or safety queries.
  for (let index = 0; index < 6; index++) {
    kit.place(
      'hill',
      [0x8d9b83, 0xb0af96, 0x859696][index % 3],
      [6 + index * 5, -14, -25 - variation(index) * 8],
      [9, 4 + variation(index * 7) * 2, 9],
    );
  }
  for (let index = 0; index < 11; index++) {
    const x = 2 + index * 1.8;
    const y = -23 - variation(index * 4) * 12;
    const h = 3 + variation(index) * 4;
    const radius = 0.35 + variation(index + 8) * 0.3;
    kit.place('cylinder', [0xc7b6a6, 0xe6c8af, 0xcbb3a1][index % 3], [x, h / 2 - 11, y], [radius, h + 10, radius]);
    kit.place('cone', C.roof[index % C.roof.length], [x, h - 5, y], [radius * 1.6, 2, radius * 1.6]);
    kit.box(x, h - 3.7, y, 0.04, 0.8, 0.04, C.gold);
    kit.box(x + 0.2, h - 3.5, y, 0.4, 0.25, 0.025, C.cloth);
  }
  for (let index = 0; index < 20; index++) {
    const x = 20 + variation(index * 11) * 26;
    const y = -10 - variation(index + 4) * 32;
    kit.place('cylinder', C.wood, [x, -1, y], [0.18, 5, 0.18]);
    kit.place('cone', C.leaves[index % C.leaves.length], [x, 2, y], [1.5, 6, 1.5]);
  }
  kit.finish();
  return root;
}
