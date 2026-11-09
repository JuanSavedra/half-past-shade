// @ts-check
import { NIGHT_VIEW } from '../config.js';
import { clipHullToBounds } from './geometry.js';
/** @import {LightField, LightReach, Bounds, Point2, ShadowPolygon} from '../types.js' */

/** Derive presentation from active analytical lights, never from time or GPU lighting. @param {LightField} field */
export function getRenderLayers(field) {
  const directional = field.lights.filter((light) => light.kind !== 'lamp');
  const sun = directional.some((light) => light.kind === 'sun');
  const moon = directional.some((light) => light.kind === 'moon');
  return {
    directional: {
      kind: sun ? 'sun' : moon ? 'moon' : null,
      shadows: directional.length === 1 ? directional[0].shadows : directional.flatMap((light) => light.shadows),
    },
    moonLit: moon && !sun,
    pools: field.lights.flatMap((light) =>
      light.kind === 'lamp' && light.reach ? [{ id: light.id, reach: light.reach, shadows: light.shadows }] : [],
    ),
  };
}

/** Circumscribe the lethal disc so its edge is never visually omitted. @param {LightReach} reach @param {Bounds} bounds @param {number} [segments] */
export function buildReachPolygon(reach, bounds, segments = NIGHT_VIEW.pool.segments) {
  const n = Math.max(8, Number.isFinite(segments) ? Math.floor(segments) : NIGHT_VIEW.pool.segments);
  const radius = reach.radius / Math.cos(Math.PI / n);
  return clipHullToBounds(
    Array.from({ length: n }, (_, k) => ({
      x: reach.x + radius * Math.cos((2 * Math.PI * k) / n),
      y: reach.y + radius * Math.sin((2 * Math.PI * k) / n),
    })),
    bounds,
  );
}

/** @param {readonly Point2[]} polygon @param {number} a @param {number} b @param {number} c */
function clipHalfPlane(polygon, a, b, c) {
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i],
      q = polygon[(i + 1) % polygon.length];
    const dp = a * p.x + b * p.y - c,
      dq = a * q.x + b * q.y - c;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

/** Reuse the lamp pool's partitioning to keep every light layer off chasm voids.
 * @param {readonly (readonly Point2[])[]} polygons @param {readonly {x:number,y:number,w:number,d:number}[]} voids
 */
export function clipGroundPolygons(polygons, voids) {
  let pieces = polygons.map((polygon) => [...polygon]);
  for (const v of voids) {
    const [x0, x1, y0, y1] = [v.x - v.w / 2, v.x + v.w / 2, v.y - v.d / 2, v.y + v.d / 2];
    /** @type {Point2[][]} */
    const next = [];
    for (const piece of pieces) {
      // Most pieces lie clear of a given void: keep them whole instead of splitting them along its edges.
      if (!overlapsBox(piece, x0, x1, y0, y1)) {
        next.push(piece);
        continue;
      }
      const middle = clipHalfPlane(clipHalfPlane(piece, -1, 0, -x0), 1, 0, x1);
      for (const part of [
        clipHalfPlane(piece, 1, 0, x0),
        clipHalfPlane(piece, -1, 0, -x1),
        clipHalfPlane(middle, 0, 1, y0),
        clipHalfPlane(middle, 0, -1, -y1),
      ])
        if (part.length >= 3) next.push(part);
    }
    pieces = next;
  }
  return pieces;
}

/** True when the polygon's bounding box overlaps the open box.
 * @param {readonly Point2[]} polygon @param {number} x0 @param {number} x1 @param {number} y0 @param {number} y1
 */
function overlapsBox(polygon, x0, x1, y0, y1) {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const { x, y } of polygon) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return maxX > x0 && minX < x1 && maxY > y0 && minY < y1;
}
