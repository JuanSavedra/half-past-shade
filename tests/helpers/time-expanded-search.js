// Time-expanded route search for level tests: breadth-first search over (grid cell, clock node) states, where the
// creature may walk between open cells at a fixed hour or stand still while the clock moves to the next node.
// Built on the harness's sampleWorld so the safety rule stays the session's own death predicate.
import { PLAYER } from '../../src/config.js';
import { findInteractableLamp } from '../../src/game/lamps.js';
import { initialLampMask, sampleWorld } from './level-harness.js';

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
 *   lampMask?: number,
 *   toggleLamps?: boolean,
 * }} TimeSearchOptions
 * @typedef {{
 *   found: boolean,
 *   path: Array<{ x: number, y: number, hour: number, lampMask: number }> | null,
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
 * - Lamps start in `lampMask` (bit i lights lamps[i]; default: the level's initial states) and stay that way,
 *   unless `toggleLamps` is set: then, with the clock still, the creature may toggle the lamp the session would
 *   (the nearest post within LAMP.interactRadius of the cell center) when the cell is open in the new state.
 *   Toggles require `forwardOnly`, because rewinding before a toggle undoes it and a lamp state per search node
 *   cannot model that log; a fixed mask is exact with rewinding.
 *
 * Pure apart from the harness sample cache.
 * @param {import('./level-harness.js').LevelFixture | any} fixture
 * @param {TimeSearchOptions} [options]
 * @returns {TimeSearchResult}
 */
export function searchTimeExpanded(fixture, options = {}) {
  const { window, tickHours } = fixture;
  const lamps = fixture.world.lamps ?? [];
  const toggleLamps = options.toggleLamps ?? false;
  if (toggleLamps && !options.forwardOnly) throw new Error('searchTimeExpanded toggleLamps requires forwardOnly');
  const startMask = options.lampMask ?? initialLampMask(fixture);
  const masks = 2 ** lamps.length;
  if (!(Number.isInteger(startMask) && startMask >= 0 && startMask < masks)) {
    throw new Error(`lampMask ${startMask} is outside [0, ${masks - 1}]`);
  }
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
    mask = new Uint8Array(cells).fill(1);
    const reach = radius + CELL_CLEARANCE;
    // Only cells inside a collider's grown box can be blocked by it; the verdict is still the exact distance.
    for (const collider of colliders) {
      const fromColumn = Math.max(0, Math.floor((collider.x - collider.w / 2 - reach - originX) / cell));
      const toColumn = Math.min(columns - 1, Math.ceil((collider.x + collider.w / 2 + reach - originX) / cell));
      const fromRow = Math.max(0, Math.floor((collider.y - collider.d / 2 - reach - originY) / cell));
      const toRow = Math.min(rows - 1, Math.ceil((collider.y + collider.d / 2 + reach - originY) / cell));
      for (let row = fromRow; row <= toRow; row++) {
        for (let column = fromColumn; column <= toColumn; column++) {
          const index = row * columns + column;
          if (mask[index] && distanceToCollider(centerOf(index), collider) < reach) mask[index] = 0;
        }
      }
    }
    freeMasks.set(colliders, mask);
    return mask;
  };
  // Waiting checks visit the same ticks many times; keep this search's samples by (tick, mask).
  /** @type {Map<number, any>} */
  const tickSamples = new Map();
  const sampleAtTick = (/** @type {number} */ tick, /** @type {number} */ mask) => {
    const key = tick * masks + mask;
    let sample = tickSamples.get(key);
    if (!sample) tickSamples.set(key, (sample = sampleWorld(fixture, hourOf(tick), mask)));
    return sample;
  };

  // A state packs (lamp mask, clock node, cell); the mask slot stays 0 for lamp-free levels.
  const layer = cells * nodes.length;
  const keyOf = (/** @type {number} */ mask, /** @type {number} */ k, /** @type {number} */ index) =>
    mask * layer + k * cells + index;
  const openMemo = new Int8Array(layer * masks).fill(-1);
  const open = (/** @type {number} */ index, /** @type {number} */ k, /** @type {number} */ mask) => {
    const key = keyOf(mask, k, index);
    if (openMemo[key] < 0) {
      const sample = sampleAtTick(nodes[k], mask);
      openMemo[key] = freeMask(sample.colliders)[index] && sample.isSafe(centerOf(index)) ? 1 : 0;
    }
    return openMemo[key] === 1;
  };
  /** Standing still from node k to node next: open at both ends and safe at every tick in between. */
  const canWait = (
    /** @type {number} */ index,
    /** @type {number} */ k,
    /** @type {number} */ next,
    /** @type {number} */ mask,
  ) => {
    if (next < 0 || next >= nodes.length || !open(index, next, mask)) return false;
    const center = centerOf(index);
    const from = Math.min(nodes[k], nodes[next]);
    const to = Math.max(nodes[k], nodes[next]);
    for (let tick = from + 1; tick < to; tick++) {
      const sample = sampleAtTick(tick, mask);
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
  if (!open(first, startNode, startMask)) return { found: false, path: null, expandedNodes: 0 };

  /** @param {number} key */
  const unpack = (key) => {
    const mask = Math.floor(key / layer);
    const rest = key - mask * layer;
    const k = Math.floor(rest / cells);
    return { mask, k, index: rest - k * cells };
  };
  // Each cell's toggle target (lamp index or -1), resolved lazily with the session's own nearest-lamp rule.
  const toggleMemo = new Int8Array(toggleLamps ? cells : 0).fill(-2);
  const toggleTarget = (/** @type {number} */ index) => {
    if (toggleMemo[index] === -2) {
      const lamp = findInteractableLamp(lamps, centerOf(index));
      toggleMemo[index] = lamp ? lamps.indexOf(lamp) : -1;
    }
    return toggleMemo[index];
  };

  const parents = new Int32Array(layer * masks).fill(-1);
  const firstKey = keyOf(startMask, startNode, first);
  parents[firstKey] = firstKey;
  const queue = [firstKey];
  const directions = options.forwardOnly ? [1] : [1, -1];
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    const { mask, k, index } = unpack(state);
    if (atGoal(index)) {
      /** @type {Array<{ x: number, y: number, hour: number, lampMask: number }>} */
      const path = [];
      for (let node = state; ; node = parents[node]) {
        const at = unpack(node);
        path.push({ ...centerOf(at.index), hour: hourOf(nodes[at.k]), lampMask: at.mask });
        if (node === firstKey) break;
      }
      return { found: true, path: path.reverse(), expandedNodes: head + 1 };
    }
    const visit = (/** @type {number} */ key) => {
      if (parents[key] >= 0) return;
      parents[key] = state;
      queue.push(key);
    };
    for (const direction of directions) {
      const key = keyOf(mask, k + direction, index);
      if (parents[key] < 0 && canWait(index, k, k + direction, mask)) visit(key);
    }
    if (toggleLamps) {
      const lamp = toggleTarget(index);
      const toggled = mask ^ (1 << lamp);
      if (lamp >= 0 && open(index, k, toggled)) visit(keyOf(toggled, k, index));
    }
    const column = index % columns;
    const row = Math.floor(index / columns);
    const center = centerOf(index);
    const sample = sampleAtTick(nodes[k], mask);
    for (const [dc, dr] of NEIGHBORS) {
      const nc = column + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
      const next = nr * columns + nc;
      if (parents[keyOf(mask, k, next)] >= 0 || !open(next, k, mask)) continue;
      if (!sample.isSafe({ x: center.x + (dc * cell) / 2, y: center.y + (dr * cell) / 2 })) continue;
      visit(keyOf(mask, k, next));
    }
  }
  return { found: false, path: null, expandedNodes: queue.length };
}
