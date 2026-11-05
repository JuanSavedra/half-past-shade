import * as THREE from 'three';
import { CASTLE, WORLD } from '../config.js';
import { createCastleKit, variation } from './castle-kit.js';

/** True when two rectangles given by their edges share positive area. */
const overlaps = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const edgesOf = ({ x, y, w, d }) => ({ x0: x - w / 2, x1: x + w / 2, y0: y - d / 2, y1: y + d / 2 });

/**
 * Splits the ground area at every void edge and keeps the cells whose centers lie outside all voids.
 * Each cell carries which of its sides lie on the outer ground edge, so the skirt and trim can overhang there.
 */
function groundCells(bounds, voids) {
  const area = { x0: bounds.minX - 0.5, x1: bounds.maxX + 0.5, y0: bounds.minY - 0.5, y1: bounds.maxY + 0.5 };
  const breaks = (low, high, keys) => {
    const values = new Set([low, high]);
    for (const rect of voids) for (const key of keys) values.add(Math.min(high, Math.max(low, rect[key])));
    return [...values].sort((a, b) => a - b);
  };
  const xs = breaks(area.x0, area.x1, ['x0', 'x1']);
  const ys = breaks(area.y0, area.y1, ['y0', 'y1']);
  const cells = [];
  for (let row = 0; row + 1 < ys.length; row++) {
    let run = null;
    for (let column = 0; column + 1 < xs.length; column++) {
      const cell = { x0: xs[column], x1: xs[column + 1], y0: ys[row], y1: ys[row + 1] };
      const cx = (cell.x0 + cell.x1) / 2;
      const cy = (cell.y0 + cell.y1) / 2;
      const solid = !voids.some((rect) => rect.x0 < cx && cx < rect.x1 && rect.y0 < cy && cy < rect.y1);
      if (solid && run) run.x1 = cell.x1;
      else if (solid) cells.push((run = cell));
      else run = null;
    }
  }
  return cells.map((cell) => ({
    ...cell,
    outer: { x0: cell.x0 === area.x0, x1: cell.x1 === area.x1, y0: cell.y0 === area.y0, y1: cell.y1 === area.y1 },
  }));
}

/** Draws a box over a ground cell, grown by `grow` only on the sides that face off the island. */
function cellBox(kit, cell, height, thickness, grow, tint) {
  const x0 = cell.x0 - (cell.outer.x0 ? grow : 0);
  const x1 = cell.x1 + (cell.outer.x1 ? grow : 0);
  const y0 = cell.y0 - (cell.outer.y0 ? grow : 0);
  const y1 = cell.y1 + (cell.outer.y1 ? grow : 0);
  kit.box((x0 + x1) / 2, height, (y0 + y1) / 2, x1 - x0, thickness, y1 - y0, tint);
}

/**
 * Castle paving over the stage bounds. Voids (chasm rectangles) are cut out of the slab, skirt and pavers;
 * without voids the output is unchanged.
 * @param {import('../types.js').Bounds} bounds
 * @param {{ voids?: import('../types.js').VoidRect[] }} [options]
 */
export function createGround(bounds, { voids = [] } = {}) {
  const holes = voids.map(edgesOf);
  const cells = holes.length > 0 ? groundCells(bounds, holes) : null;
  const root = new THREE.Group();
  const kit = createCastleKit(root);
  const width = bounds.maxX - bounds.minX + 1;
  const depth = bounds.maxY - bounds.minY + 1;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  if (cells) for (const cell of cells) cellBox(kit, cell, -0.18, 0.28, 0, CASTLE.pavingJoint);
  else kit.box(centerX, -0.18, centerY, width, 0.28, depth, CASTLE.pavingJoint);
  const columns = Math.ceil(width / WORLD.tileSize);
  const rows = Math.ceil(depth / CASTLE.paverDepth);
  for (let row = 0; row < rows; row++) {
    const y = bounds.minY - 0.5 + ((row + 0.5) * depth) / rows;
    const offset = ((row % 2) * WORLD.tileSize) / 2;
    for (let column = -1; column <= columns; column++) {
      const start = Math.max(bounds.minX - 0.5, bounds.minX - 0.5 + column * WORLD.tileSize + offset);
      const end = Math.min(bounds.maxX + 0.5, bounds.minX - 0.5 + (column + 1) * WORLD.tileSize + offset);
      if (end - start < 0.05) continue;
      const paver = { x0: start, x1: end, y0: y - depth / rows / 2, y1: y + depth / rows / 2 };
      if (holes.some((hole) => overlaps(paver, hole))) continue;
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
  if (cells) {
    for (const cell of cells) {
      cellBox(kit, cell, -2.6, 4.9, 0.15, CASTLE.stone[0]);
      cellBox(kit, cell, -0.42, 0.28, 0.325, CASTLE.trim);
    }
  } else {
    kit.box(centerX, -2.6, centerY, width + 0.3, 4.9, depth + 0.3, CASTLE.stone[0]);
    kit.box(centerX, -0.42, centerY, width + 0.65, 0.28, depth + 0.65, CASTLE.trim);
  }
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
