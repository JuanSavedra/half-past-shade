// Time-expanded route search for level tests: breadth-first search over (grid cell, clock node) states, where the
// creature may walk between open cells at a fixed hour or stand still while the clock moves to the next node.
// Built on the harness's sampleWorld so the safety rule stays the session's own death predicate.
import { PLAYER } from '../../src/config.js';
import { sampleWorld } from './level-harness.js';

/**
 * @typedef {{ x: number, y: number, w: number, d: number }} Rect
 * @typedef {{
 *   hourMin?: number,
 *   hourMax?: number,
 *   nodeStepHours?: number,
 *   cell?: number,
 *   goals?: Rect[],
 *   startHour?: number,
 *   start?: { x: number, y: number },
 *   forwardOnly?: boolean,
 * }} TimeSearchOptions
 * @typedef {{
 *   found: boolean,
 *   path: Array<{ x: number, y: number, hour: number }> | null,
 *   expandedNodes: number,
 * }} TimeSearchResult
 */

const CELL_CLEARANCE = 1e-3;
const EPSILON = 1e-9;
const NEIGHBORS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** @param {{ x: number, y: number }} point @param {{ x: number, y: number, w: number, d: number }} collider */
const distanceToCollider = (point, collider) =>
  Math.hypot(
    Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
    Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
  );

/**
 * Searches for any interleaving of walking and clock changes from the start to a goal rectangle.
 *
 * - Clock nodes are hourMin, hourMin + nodeStepHours, ..., and exactly hourMax, on clock ticks.
 * - The grid has the same origin and step as the harness static route (cell centers PLAYER.radius inside bounds).
 * - A cell is open at an hour when its center is collision-free (PLAYER.radius) and safe.
 * - Walking joins 4-connected open cells at the same node when the midpoint is safe.
 * - A clock change stays in a cell open at both nodes and safe at every tick in between, because the creature
 *   stands still and exposed while the clock moves. Rewinding is allowed unless `forwardOnly`.
 * - A goal is any cell whose center lies inside a goal rectangle, at any node.
 *
 * Pure apart from the harness sample cache. Lamp-free levels only.
 * @param {import('./level-harness.js').LevelFixture | any} fixture
 * @param {TimeSearchOptions} [options]
 * @returns {TimeSearchResult}
 */
export function searchTimeExpanded(fixture, options = {}) {
  if (fixture.lampIds.length > 0) throw new Error('searchTimeExpanded supports lamp-free levels only');
  const { window, tickHours } = fixture;
  const { bounds } = fixture.world;
  const cell = options.cell ?? 0.25;
  if (!(cell > 0 && cell <= 0.25)) throw new Error('searchTimeExpanded cell must be in (0, 0.25]');
  const hourMin = options.hourMin ?? window.min;
  const hourMax = options.hourMax ?? window.max;
  const startHour = options.startHour ?? hourMin;
  if (!(hourMin >= window.min - EPSILON && hourMax <= window.max + EPSILON && hourMin <= hourMax)) {
    throw new Error(`search hours [${hourMin}, ${hourMax}] must lie inside the window [${window.min}, ${window.max}]`);
  }
  if (startHour < hourMin - EPSILON || startHour > hourMax + EPSILON) {
    throw new Error(`startHour ${startHour} must lie inside [${hourMin}, ${hourMax}]`);
  }
  const goals = options.goals ?? [fixture.level.exit];
  const start = options.start ?? fixture.world.start;

  // Clock ticks are counted from the window start; the last tick of the window lands exactly on max.
  const lastWindowTick = Math.round((window.max - window.min) / tickHours);
  const tickOf = (/** @type {number} */ hour) => Math.round((hour - window.min) / tickHours);
  const hourOf = (/** @type {number} */ tick) => (tick >= lastWindowTick ? window.max : window.min + tick * tickHours);
  const firstTick = Math.ceil((hourMin - window.min) / tickHours - EPSILON);
  const lastTick = Math.floor((hourMax - window.min) / tickHours + EPSILON);
  const nodeTicks = Math.max(1, Math.round((options.nodeStepHours ?? 5 * tickHours) / tickHours));
  /** @type {number[]} */
  const nodes = [];
  for (let tick = firstTick; tick < lastTick; tick += nodeTicks) nodes.push(tick);
  nodes.push(lastTick);
  const startTick = tickOf(startHour);
  // The start node is the clock node nearest the start hour.
  let startNode = 0;
  for (let k = 1; k < nodes.length; k++) {
    if (Math.abs(nodes[k] - startTick) < Math.abs(nodes[startNode] - startTick)) startNode = k;
  }

  const radius = PLAYER.radius;
  const originX = bounds.minX + radius;
  const originY = bounds.minY + radius;
  const columns = Math.floor((bounds.maxX - radius - originX) / cell + EPSILON) + 1;
  const rows = Math.floor((bounds.maxY - radius - originY) / cell + EPSILON) + 1;
  const cells = columns * rows;
  const centerOf = (/** @type {number} */ index) => ({
    x: originX + (index % columns) * cell,
    y: originY + Math.floor(index / columns) * cell,
  });

  /** @type {Map<object, Uint8Array>} */
  const freeMasks = new Map();
  const freeMask = (/** @type {readonly any[]} */ colliders) => {
    let mask = freeMasks.get(colliders);
    if (mask) return mask;
    mask = new Uint8Array(cells);
    for (let index = 0; index < cells; index++) {
      const point = centerOf(index);
      mask[index] = colliders.every((collider) => distanceToCollider(point, collider) >= radius + CELL_CLEARANCE)
        ? 1
        : 0;
    }
    freeMasks.set(colliders, mask);
    return mask;
  };
  const sampleAtTick = (/** @type {number} */ tick) => sampleWorld(fixture, hourOf(tick));

  const openMemo = new Int8Array(cells * nodes.length).fill(-1);
  const open = (/** @type {number} */ index, /** @type {number} */ k) => {
    const key = k * cells + index;
    if (openMemo[key] < 0) {
      const sample = sampleAtTick(nodes[k]);
      openMemo[key] = freeMask(sample.colliders)[index] && sample.isSafe(centerOf(index)) ? 1 : 0;
    }
    return openMemo[key] === 1;
  };
  /** Standing still from node k to node next: open at both ends and safe at every tick in between. */
  const canWait = (/** @type {number} */ index, /** @type {number} */ k, /** @type {number} */ next) => {
    if (next < 0 || next >= nodes.length || !open(index, next)) return false;
    const center = centerOf(index);
    const from = Math.min(nodes[k], nodes[next]);
    const to = Math.max(nodes[k], nodes[next]);
    for (let tick = from + 1; tick < to; tick++) {
      const sample = sampleAtTick(tick);
      if (!freeMask(sample.colliders)[index] || !sample.isSafe(center)) return false;
    }
    return true;
  };
  const atGoal = (/** @type {number} */ index) => {
    const { x, y } = centerOf(index);
    return goals.some((goal) => Math.abs(x - goal.x) <= goal.w / 2 && Math.abs(y - goal.y) <= goal.d / 2);
  };

  const clampIndex = (/** @type {number} */ value, /** @type {number} */ size) =>
    Math.min(size - 1, Math.max(0, Math.round(value)));
  const first =
    clampIndex((start.y - originY) / cell, rows) * columns + clampIndex((start.x - originX) / cell, columns);
  if (!open(first, startNode)) return { found: false, path: null, expandedNodes: 0 };

  const parents = new Int32Array(cells * nodes.length).fill(-1);
  const firstKey = startNode * cells + first;
  parents[firstKey] = firstKey;
  const queue = [firstKey];
  const directions = options.forwardOnly ? [1] : [1, -1];
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    const k = Math.floor(state / cells);
    const index = state - k * cells;
    if (atGoal(index)) {
      /** @type {Array<{ x: number, y: number, hour: number }>} */
      const path = [];
      for (let node = state; ; node = parents[node]) {
        const nodeK = Math.floor(node / cells);
        path.push({ ...centerOf(node - nodeK * cells), hour: hourOf(nodes[nodeK]) });
        if (node === firstKey) break;
      }
      return { found: true, path: path.reverse(), expandedNodes: head + 1 };
    }
    const visit = (/** @type {number} */ nextIndex, /** @type {number} */ nextK) => {
      const key = nextK * cells + nextIndex;
      if (parents[key] >= 0) return;
      parents[key] = state;
      queue.push(key);
    };
    for (const direction of directions) {
      if (parents[(k + direction) * cells + index] < 0 && canWait(index, k, k + direction)) visit(index, k + direction);
    }
    const column = index % columns;
    const row = Math.floor(index / columns);
    const center = centerOf(index);
    const sample = sampleAtTick(nodes[k]);
    for (const [dc, dr] of NEIGHBORS) {
      const nc = column + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
      const next = nr * columns + nc;
      if (parents[k * cells + next] >= 0 || !open(next, k)) continue;
      if (!sample.isSafe({ x: center.x + (dc * cell) / 2, y: center.y + (dr * cell) / 2 })) continue;
      visit(next, k);
    }
  }
  return { found: false, path: null, expandedNodes: queue.length };
}
