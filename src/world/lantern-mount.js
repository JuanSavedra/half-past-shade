import { CASTLE as C } from '../config.js';

// Decorative lanterns hang from something: an iron bracket to the nearest wall face beside them, else nothing when
// they stand on a solid top, else a thin post down to the ground. Presentation only: read from compiled parts, never
// written back, and lanterns stay out of the simulation.
const BRACKET_REACH = 0.9;
const BRACKET_HEIGHT = 0.62;
const STAND_TOLERANCE = 0.15;

/**
 * @param {{ x: number, y: number, z: number }} lantern
 * @param {readonly { role: string, x: number, y: number, w: number, d: number, z0: number, z1: number, yaw?: number }[]} parts
 * @returns {{ kind: 'bracket', x: number, y: number } | { kind: 'stand' } | { kind: 'post' }}
 */
export function lanternMount({ x, y, z }, parts) {
  let best = null;
  for (const part of parts) {
    if (part.role === 'merlon' || part.role === 'chasm' || part.yaw !== undefined) continue;
    const x0 = part.x - part.w / 2;
    const x1 = part.x + part.w / 2;
    const y0 = part.y - part.d / 2;
    const y1 = part.y + part.d / 2;
    const inside = x >= x0 && x <= x1 && y >= y0 && y <= y1;
    if (inside && Math.abs(part.z1 - z) <= STAND_TOLERANCE) return { kind: 'stand' };
    if (part.z0 > z + BRACKET_HEIGHT || part.z1 < z + BRACKET_HEIGHT) continue;
    const px = Math.min(Math.max(x, x0), x1);
    const py = Math.min(Math.max(y, y0), y1);
    const distance = Math.hypot(px - x, py - y);
    if (!inside && distance <= BRACKET_REACH && (!best || distance < best.distance)) best = { x: px, y: py, distance };
  }
  if (best) return { kind: 'bracket', x: best.x, y: best.y };
  return z > STAND_TOLERANCE ? { kind: 'post' } : { kind: 'stand' };
}

/**
 * @param {ReturnType<typeof import('./castle-kit.js').createCastleKit>} kit
 * @param {{ x: number, y: number, z: number }} lantern
 * @param {ReturnType<typeof lanternMount>} mount
 */
export function drawLanternMount(kit, { x, y, z }, mount) {
  if (mount.kind === 'bracket') {
    const height = z + BRACKET_HEIGHT;
    kit.segment([x, height, y], [mount.x, height, mount.y], 0.05, C.metal);
    kit.segment([x, z + 0.1, y], [mount.x, height - 0.25, mount.y], 0.035, C.metal);
    const alongX = Math.abs(mount.x - x) < Math.abs(mount.y - y);
    kit.box(mount.x, height - 0.1, mount.y, alongX ? 0.3 : 0.05, 0.45, alongX ? 0.05 : 0.3, C.metal);
  } else if (mount.kind === 'post') {
    kit.box(x, z / 2, y, 0.14, z, 0.14, C.metal);
    kit.box(x, 0.06, y, 0.4, 0.12, 0.4, C.metal);
  }
}
