import * as THREE from 'three';
import { CASTLE, WORLD } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

export function createGround(bounds) {
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  const width = bounds.maxX - bounds.minX + 1;
  const depth = bounds.maxY - bounds.minY + 1;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  kit.box(centerX, -0.18, centerY, width, 0.28, depth, CASTLE.pavingJoint);
  const columns = Math.ceil(width / WORLD.tileSize);
  const rows = Math.ceil(depth / CASTLE.paverDepth);
  for (let row = 0; row < rows; row++) {
    const y = bounds.minY - 0.5 + ((row + 0.5) * depth) / rows;
    const offset = ((row % 2) * WORLD.tileSize) / 2;
    for (let column = -1; column <= columns; column++) {
      const start = Math.max(bounds.minX - 0.5, bounds.minX - 0.5 + column * WORLD.tileSize + offset);
      const end = Math.min(bounds.maxX + 0.5, bounds.minX - 0.5 + (column + 1) * WORLD.tileSize + offset);
      if (end - start < 0.05) continue;
      const seed = row * columns + column;
      kit.box(
        (start + end) / 2,
        -0.055,
        y,
        end - start - CASTLE.stoneGap,
        0.11,
        depth / rows - CASTLE.stoneGap,
        CASTLE.paving[Math.floor(variation(seed) * CASTLE.paving.length)],
      );
      if (variation(seed * 7) > 0.97)
        kit.place('leaf', 0x7d8053, [start + 0.1, 0.005, y], [0.1, 0.012, 0.15], [0, seed, 0]);
    }
  }
  kit.box(centerX, -2.6, centerY, width + 0.3, 4.9, depth + 0.3, CASTLE.stone[0]);
  kit.box(centerX, -0.42, centerY, width + 0.65, 0.28, depth + 0.65, CASTLE.trim);
  for (let x = bounds.minX; x <= bounds.maxX; x += 1.6) {
    for (let row = 0; row < 6; row++)
      kit.box(
        x + (row % 2) * 0.4,
        -0.8 - row * 0.68,
        bounds.maxY + 0.68,
        1.5,
        0.62,
        0.18,
        CASTLE.stone[(row + Math.round(x + 30)) % CASTLE.stone.length],
      );
  }
  kit.finish();
  return root;
}
