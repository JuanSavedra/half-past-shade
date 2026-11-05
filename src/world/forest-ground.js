import * as THREE from 'three';
import { CASTLE as C, FOREST as F, WORLD } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

function pathDistance(x, y, path) {
  const start = path.from,
    end = path.to;
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const t = Math.max(0, Math.min(1, ((x - start.x) * dx + (y - start.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - start.x - t * dx, y - start.y - t * dy);
}

export function createForestGround(level) {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  const base = new THREE.Mesh(
    new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: F.grass[0], flatShading: true, roughness: 1 }),
  );
  base.scale.set(level.island.radiusX, 1, level.island.radiusY);
  base.position.y = -0.03;
  root.add(base);
  const dx = level.path.to.x - level.path.from.x,
    dy = level.path.to.y - level.path.from.y;
  const earth = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.hypot(dx, dy) + 4, level.path.halfWidth * 2 + 0.3).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: F.dirt, flatShading: true, roughness: 1 }),
  );
  earth.rotation.y = -Math.atan2(dy, dx);
  earth.position.set((level.path.from.x + level.path.to.x) / 2, -0.02, (level.path.from.y + level.path.to.y) / 2);
  root.add(earth);
  const cave = level.structures.find((part) => part.type === 'tunnel' && part.appearance === 'cave');
  const gate = level.structures.find((part) => part.appearance === 'vault');
  let index = 0;
  for (
    let row = Math.floor(level.bounds.minY / C.paverDepth) - 2;
    row <= Math.ceil(level.bounds.maxY / C.paverDepth) + 2;
    row++
  ) {
    for (
      let column = Math.floor(level.bounds.minX / WORLD.tileSize) - 2;
      column <= Math.ceil(level.bounds.maxX / WORLD.tileSize) + 2;
      column++
    ) {
      const x = (column + (row % 2) * 0.5) * WORLD.tileSize;
      const y = row * C.paverDepth;
      if (Math.hypot(x / level.island.radiusX, y / level.island.radiusY) > 0.94) continue;
      const distance = pathDistance(x, y, level.path);
      const cavePaving =
        cave && Math.abs(x - cave.x) < cave.w / 2 + 0.5 && y > cave.y - cave.d / 2 && y < cave.y + cave.d / 2 + 2;
      const gatePaving =
        gate && Math.abs(x - gate.x) < gate.w / 2 + 0.8 && y > gate.y - gate.d / 2 && y < gate.y + gate.d / 2 + 2;
      if (distance < level.path.halfWidth - 0.35 + variation(index) * 0.7 || cavePaving || gatePaving) {
        kit.box(
          x,
          -0.055,
          y,
          WORLD.tileSize - 0.045,
          0.11,
          C.paverDepth - 0.04,
          C.paving[Math.floor(variation(index + 5) * C.paving.length)],
        );
      } else if (variation(index + 22) > 0.78) {
        kit.place(
          'leaf',
          F.grass[index % F.grass.length],
          [x + (variation(index + 39) - 0.5) * 0.65, -0.025, y + (variation(index + 18) - 0.5) * 0.55],
          [0.7 + variation(index) * 0.35, 0.025, 0.55 + variation(index + 9) * 0.25],
          [0, index, 0],
        );
      }
      if (distance > level.path.halfWidth - 0.2 && variation(index + 15) > 0.35) {
        for (let blade = 0; blade < 3; blade++)
          kit.place(
            'leaf',
            F.grass[(index + blade) % F.grass.length],
            [x + (variation(index + 39) - 0.5) * 0.65 + blade * 0.08, 0.08, y + (variation(index + 18) - 0.5) * 0.55],
            [0.035, 0.15 + blade * 0.025, 0.025],
            [0.1, index, (blade - 1) * 0.4],
          );
        if (variation(index * 7) > 0.92)
          kit.place('bloom', C.flowers[index % C.flowers.length], [x, 0.22, y], [0.1, 0.07, 0.1]);
      }
      index++;
    }
  }
  kit.finish();
  return root;
}
