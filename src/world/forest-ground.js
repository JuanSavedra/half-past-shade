import * as THREE from 'three';
import { CASTLE as C, FOREST as F, WORLD } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

function pathDistance(x, y, path) {
  const start = path.from, end = path.to;
  const dx = end.x - start.x, dy = end.y - start.y;
  const t = Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - start.x - t * dx, y - start.y - t * dy);
}

export function createForestGround(level) {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  const base = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: F.grass[0], flatShading: true, roughness: 1 }));
  base.scale.set(25, 1, 19);
  base.position.y = -0.065;
  root.add(base);
  const earth = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: F.dirt, flatShading: true, roughness: 1 }));
  earth.scale.set(22, 1, 16);
  earth.position.set(0, -0.045, 0);
  root.add(earth);
  let index = 0;
  for (let row = -15; row < 18; row++) for (let column = -17; column < 17; column++) {
    const x = (column + row % 2 * 0.5) * WORLD.tileSize;
    const y = row * C.paverDepth;
    const distance = pathDistance(x, y, level.path);
    const cave = x > 6.5 && x < 13.5 && y < -5 && y > -12;
    const gate = x < -10 && x > -17 && y > 2.5 && y < 8.5;
    if (distance < level.path.halfWidth - 0.4 + variation(index) * 1.2 || cave || gate) {
      kit.box(x, -0.055, y, WORLD.tileSize - 0.045, 0.11, C.paverDepth - 0.04,
        C.paving[Math.floor(variation(index + 5) * C.paving.length)]);
    } else {
      kit.place('leaf', F.grass[index % F.grass.length],
        [x + (variation(index + 39) - 0.5) * 0.65, -0.025, y + (variation(index + 18) - 0.5) * 0.55],
        [0.7 + variation(index) * 0.35, 0.025, 0.55 + variation(index + 9) * 0.25], [0, index, 0]);
    }
    if (distance > 4 || variation(index * 3) > 0.96) {
      for (let blade = 0; blade < 3; blade++) kit.place('leaf', F.grass[(index + blade) % F.grass.length],
        [x + (variation(index + 39) - 0.5) * 0.65 + blade * 0.08, 0.08,
          y + (variation(index + 18) - 0.5) * 0.55],
        [0.035, 0.15 + blade * 0.025, 0.025], [0.1, index, (blade - 1) * 0.4]);
      if (variation(index * 7) > 0.92) kit.place('bloom', C.flowers[index % C.flowers.length],
        [x, 0.22, y], [0.1, 0.07, 0.1]);
    }
    index++;
  }
  kit.finish();
  return root;
}
