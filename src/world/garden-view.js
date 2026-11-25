import { CASTLE as C, GARDEN_VIEW as G } from '../config.js';
import { variation } from './castle-kit.js';

/**
 * Castle garden beds from level `gardens`: a round soil clump with shrubs, or a rectangular lawn bed with a stone curb,
 * shrubs, and flower clusters. Presentation only: gardens never reach compileLevel. A lawn's top stays below the
 * analytical shadow layer (SHADOW_VIEW.groundHeight), so shade still draws over the grass.
 * @param {ReturnType<typeof import('./castle-kit.js').createCastleKit>} kit
 * @param {ReturnType<typeof import('./kit-decor.js').createKitDecor>['flowers']} flowers
 * @param {{ x: number, y: number, radius?: number, w?: number, d?: number, seed: number, flowers?: boolean }[]} gardens
 */
export function drawGardens(kit, flowers, gardens = []) {
  for (const garden of gardens) {
    if (garden.radius !== undefined) clump(kit, flowers, garden);
    else bed(kit, garden);
  }
}

function clump(kit, flowers, { x, y, radius, seed, flowers: blooms }) {
  for (let index = 0; index < 3; index++) {
    const angle = seed + index * 2.1;
    const offset = index === 0 ? 0 : radius * 0.35;
    kit.box(
      x + Math.cos(angle) * offset,
      0.02,
      y + Math.sin(angle) * offset,
      radius * (index === 0 ? 1.7 : 1.1),
      0.06,
      radius * (index === 0 ? 1.4 : 1),
      G.soil[index % G.soil.length],
    );
  }
  for (let index = 0; index < 7; index++) {
    const angle = (index / 7) * Math.PI * 2 + seed;
    kit.place(
      'leaf',
      C.leaves[(index + seed) % C.leaves.length],
      [x + Math.cos(angle) * radius * 0.75, 0.28, y + Math.sin(angle) * radius * 0.6],
      [0.45, 0.32 + variation(index + seed) * 0.15, 0.4],
      [0, angle, 0],
    );
  }
  if (blooms !== false) flowers(x, y, 0, radius * 1.3, radius * 1.1, seed % C.flowers.length, seed * 7);
}

function bed(kit, { x, y, w, d, seed, flowers: blooms }) {
  // Lawn tiles in a few grass tints, like pavers, with their tops just under the shadow layer.
  const columns = Math.max(1, Math.round(w / G.lawnTile));
  const rows = Math.max(1, Math.round(d / G.lawnTile));
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      kit.box(
        x - w / 2 + ((column + 0.5) * w) / columns,
        G.lawnTop - 0.03,
        y - d / 2 + ((row + 0.5) * d) / rows,
        w / columns + 0.02,
        0.06,
        d / rows + 0.02,
        G.lawn[Math.floor(variation(seed + row * 31 + column * 7) * G.lawn.length)],
      );
  // A low stone curb along the four edges.
  for (const side of [-1, 1]) {
    kit.box(x, 0.05, y + (side * (d - G.curb)) / 2, w, 0.1, G.curb, G.rim);
    kit.box(x + (side * (w - G.curb)) / 2, 0.05, y, G.curb, 0.1, d, G.rim);
  }
  // Shrubs and flower clusters on a jittered grid, kept off the curb.
  const step = G.plantSpacing;
  const across = Math.max(1, Math.floor((w - 0.8) / step));
  const along = Math.max(1, Math.floor((d - 0.8) / step));
  for (let row = 0; row < along; row++)
    for (let column = 0; column < across; column++) {
      const index = seed + row * 13 + column * 5;
      if (variation(index) < 0.25) continue;
      const px = x - w / 2 + 0.4 + (column + 0.2 + variation(index + 1) * 0.6) * ((w - 0.8) / across);
      const py = y - d / 2 + 0.4 + (row + 0.2 + variation(index + 2) * 0.6) * ((d - 0.8) / along);
      const flowering = blooms !== false && variation(index + 3) > 0.45;
      for (let leaf = 0; leaf < 3; leaf++) {
        const angle = leaf * 2.1 + index;
        kit.place(
          'leaf',
          C.leaves[(index + leaf) % C.leaves.length],
          [px + Math.cos(angle) * 0.22, 0.18 + leaf * 0.05, py + Math.sin(angle) * 0.18],
          [0.34, 0.24, 0.3],
          [0, angle, 0],
        );
      }
      if (!flowering) continue;
      for (let bloom = 0; bloom < 3; bloom++) {
        const angle = bloom * 2.1 + index * 0.7;
        kit.place(
          'bloom',
          C.flowers[(index + bloom) % C.flowers.length],
          [px + Math.cos(angle) * 0.2, 0.46, py + Math.sin(angle) * 0.17],
          [0.12, 0.09, 0.12],
        );
      }
    }
}
