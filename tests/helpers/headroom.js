// Creature headroom audit for level tests: every overhead part that comes down below PLAYER.headroom over ground the
// creature can physically reach. Pure level data and compiled parts; no rendering.
import { PLAYER } from '../../src/config.js';
import { compileLevel } from '../../src/level/compile.js';
import { mechanismRegistry, prepareMechanisms } from '../../src/mechanisms/registry.js';
import { resolveTimeWindow } from '../../src/time/clock.js';

/** Grid spacing of the sampled creature centers. */
export const HEADROOM_GRID = 0.25;
/** A part counts as overhead of a center when its low slice comes this much inside the creature's radius. */
const INSIDE = 0.05;

/**
 * Plan polygon of the portion of a part below `ceiling` (null when the part lies wholly at or above it). Boxes give
 * their rectangle; convex volumes give their low vertices plus every vertex-to-vertex segment cut at the ceiling.
 */
function lowSlice(part, ceiling) {
  if (part.z0 >= ceiling - 1e-9) return null;
  if (!part.vertices) {
    const x0 = part.x - part.w / 2;
    const x1 = part.x + part.w / 2;
    const y0 = part.y - part.d / 2;
    const y1 = part.y + part.d / 2;
    return [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
  }
  const points = part.vertices.filter((v) => v.z < ceiling).map(({ x, y }) => ({ x, y }));
  for (const a of part.vertices)
    for (const b of part.vertices)
      if (a.z < ceiling && b.z > ceiling) {
        const t = (ceiling - a.z) / (b.z - a.z);
        points.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      }
  return points.length ? hull(points) : null;
}

/** Convex hull (counterclockwise) by the monotone chain. */
function hull(points) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (sorted.length < 3) return sorted;
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (const p of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Distance from a point to a convex counterclockwise polygon (0 inside). */
function distanceToPolygon(p, polygon) {
  if (polygon.length === 1) return Math.hypot(p.x - polygon[0].x, p.y - polygon[0].y);
  let inside = polygon.length >= 3;
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    if (ex * (p.y - a.y) - ey * (p.x - a.x) < 0) inside = false;
    const length2 = ex * ex + ey * ey;
    const t = length2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * ex + (p.y - a.y) * ey) / length2)) : 0;
    best = Math.min(best, Math.hypot(p.x - a.x - t * ex, p.y - a.y - t * ey));
  }
  return inside ? 0 : best;
}

/**
 * Sampled clock hours of a level window: every quarter hour plus both ends.
 * @param {{ min: number, max: number }} window
 */
function quarterHours(window) {
  const hours = [];
  for (let hour = window.min; hour < window.max - 1e-9; hour += 0.25) hours.push(hour);
  hours.push(window.max);
  return hours;
}

/**
 * Every overhead part of a level that comes down below `headroom` over a creature center reachable from its start
 * (flood fill over the static colliders and the colliders a mechanism keeps at every sampled hour, inside the bounds),
 * checked statically and, for mechanism parts, at every quarter hour against the centers that hour's mechanism
 * colliders leave free.
 * @param {Record<string, any>} level
 * @param {{ headroom?: number, radius?: number }} [options]
 * @returns {{ id: string, role: string, underside: number, cells: number, at: { x: number, y: number }, hours: number[] }[]}
 */
export function findHeadroomViolations(level, { headroom = PLAYER.headroom, radius = PLAYER.radius } = {}) {
  const compiled = compileLevel(level);
  const window = resolveTimeWindow(level.time);
  const hours = quarterHours(window);
  const specs = prepareMechanisms(compiled.mechanisms, compiled.level);
  const frames = hours.map((hour) =>
    specs.map((spec) => ({ spec, output: mechanismRegistry.get(spec.type).evaluate(spec, hour) })),
  );
  const colliderKey = (c) => `${c.structureId}:${c.x}:${c.y}:${c.w}:${c.d}`;
  const counts = new Map();
  for (const frame of frames)
    for (const { output } of frame)
      for (const collider of output.colliders)
        counts.set(colliderKey(collider), (counts.get(colliderKey(collider)) ?? 0) + 1);
  const permanent = frames[0]
    .flatMap(({ output }) => output.colliders)
    .filter((collider) => counts.get(colliderKey(collider)) === frames.length);

  const { minX, maxX, minY, maxY } = compiled.bounds;
  const g = HEADROOM_GRID;
  const nx = Math.floor((maxX - minX) / g) + 1;
  const ny = Math.floor((maxY - minY) / g) + 1;
  const cx = (i) => minX + i * g;
  const cy = (j) => minY + j * g;
  /** Marks every center within the radius of a collider rectangle. */
  const rasterize = (mask, rect, value) => {
    const i0 = Math.max(0, Math.ceil((rect.x - rect.w / 2 - radius - minX) / g));
    const i1 = Math.min(nx - 1, Math.floor((rect.x + rect.w / 2 + radius - minX) / g));
    const j0 = Math.max(0, Math.ceil((rect.y - rect.d / 2 - radius - minY) / g));
    const j1 = Math.min(ny - 1, Math.floor((rect.y + rect.d / 2 + radius - minY) / g));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const dx = Math.max(0, Math.abs(cx(i) - rect.x) - rect.w / 2);
        const dy = Math.max(0, Math.abs(cy(j) - rect.y) - rect.d / 2);
        if (Math.hypot(dx, dy) < radius - 1e-9) mask[i * ny + j] = value;
      }
  };
  const blocked = new Uint8Array(nx * ny);
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      if (cx(i) < minX + radius || cx(i) > maxX - radius || cy(j) < minY + radius || cy(j) > maxY - radius)
        blocked[i * ny + j] = 1;
  for (const collider of [...compiled.colliders, ...permanent]) rasterize(blocked, collider, 1);

  const reachable = new Uint8Array(nx * ny);
  const si = Math.round((level.start.x - minX) / g);
  const sj = Math.round((level.start.y - minY) / g);
  const queue = [si * ny + sj];
  reachable[queue[0]] = 1;
  while (queue.length) {
    const cell = queue.pop();
    const i = Math.floor(cell / ny);
    const j = cell % ny;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const a = i + di;
      const b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const next = a * ny + b;
      if (blocked[next] || reachable[next]) continue;
      reachable[next] = 1;
      queue.push(next);
    }
  }

  /** @type {Map<string, { id: string, role: string, underside: number, cells: number, at: { x: number, y: number }, hours: number[] }>} */
  const found = new Map();
  const check = (part, free, hour) => {
    const polygon = lowSlice(part, headroom);
    if (!polygon) return;
    const xs = polygon.map((p) => p.x);
    const ys = polygon.map((p) => p.y);
    const i0 = Math.max(0, Math.ceil((Math.min(...xs) - radius - minX) / g));
    const i1 = Math.min(nx - 1, Math.floor((Math.max(...xs) + radius - minX) / g));
    const j0 = Math.max(0, Math.ceil((Math.min(...ys) - radius - minY) / g));
    const j1 = Math.min(ny - 1, Math.floor((Math.max(...ys) + radius - minY) / g));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        if (!free(i * ny + j)) continue;
        const p = { x: cx(i), y: cy(j) };
        if (distanceToPolygon(p, polygon) >= radius - INSIDE) continue;
        const key = `${part.structureId}/${part.role}`;
        let entry = found.get(key);
        if (!entry) {
          entry = { id: part.structureId, role: part.role, underside: part.z0, cells: 0, at: p, hours: [] };
          found.set(key, entry);
        }
        entry.underside = Math.min(entry.underside, part.z0);
        entry.cells++;
        if (hour !== undefined && entry.hours.at(-1) !== hour) entry.hours.push(hour);
      }
  };
  for (const part of compiled.parts) if (part.role !== 'chasm') check(part, (cell) => reachable[cell] === 1);
  const seen = new Set();
  frames.forEach((frame, index) => {
    const hour = hours[index];
    const free = new Uint8Array(reachable);
    for (const { output } of frame) for (const collider of output.colliders) rasterize(free, collider, 0);
    for (const { output } of frame)
      for (const part of output.parts) {
        const key = JSON.stringify(part.vertices ?? [part.x, part.y, part.w, part.d, part.z0, part.z1]) + part.role;
        if (seen.has(key)) continue;
        seen.add(key);
        check(part, (cell) => free[cell] === 1, hour);
      }
  });
  return [...found.values()];
}
