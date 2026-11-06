// @ts-check
// What the ground layers draw, derived only from the analytical light field (never the clock or the GPU).
import { LAMP_LIGHT_VIEW } from '../config.js';
import { clipPolygonToBounds } from './geometry.js';

/** @import { Bounds, LightField, LightReach, LitRegion, Point2, ShadowPolygon } from '../types.js' */

/**
 * @typedef {object} RenderLayers
 * @property {{ kind: 'sun' | 'moon' | null, shadows: readonly ShadowPolygon[] }} directional Shadows of the active
 *   directional lights; `kind` picks the palette ('sun' wins when both are active, which the sky never allows).
 * @property {boolean} moonLit Draw the moonlight wash: the moon is active and the sun is not.
 * @property {readonly LitRegion[]} pools The lit lamps, in field order (same entries, no copies).
 */

/** @type {readonly ShadowPolygon[]} */
const NO_SHADOWS = Object.freeze([]);

/**
 * Derives what to draw from the analytical field. Lamp shadows never count as directional shade: a lamp's wedge
 * is dark only for that lamp, so drawing it as moon shade would show safety where the moon still kills.
 * @param {Pick<LightField, 'lights'>} field
 * @returns {RenderLayers}
 */
export function getRenderLayers(field) {
  let sun = false;
  let moon = false;
  /** @type {ShadowPolygon[][]} */
  const directionalShadows = [];
  /** @type {LitRegion[]} */
  const pools = [];
  for (const light of field.lights) {
    if (light.kind === 'sun' || light.kind === 'moon') {
      if (light.kind === 'sun') sun = true;
      else moon = true;
      directionalShadows.push(light.shadows);
    } else if (light.kind === 'lamp') {
      pools.push(light);
    }
  }
  const shadows =
    directionalShadows.length === 0
      ? NO_SHADOWS
      : directionalShadows.length === 1
        ? directionalShadows[0]
        : directionalShadows.flat();
  return {
    directional: { kind: sun ? 'sun' : moon ? 'moon' : null, shadows },
    moonLit: moon && !sun,
    pools,
  };
}

/**
 * Regular polygon circumscribed around the reach disk (every point at distance <= radius lies inside, since the
 * reach edge is lethal), clipped to the stage bounds. Convex and counterclockwise, or [] when degenerate.
 * @param {LightReach} reach
 * @param {Bounds} bounds
 * @param {number} [segments]
 * @returns {Point2[]}
 */
export function buildReachPolygon(reach, bounds, segments = LAMP_LIGHT_VIEW.poolSegments) {
  const count = Math.max(8, Math.floor(segments));
  const radius = reach.radius / Math.cos(Math.PI / count);
  /** @type {Point2[]} */
  const polygon = [];
  for (let k = 0; k < count; k++) {
    const angle = (2 * Math.PI * k) / count;
    polygon.push({ x: reach.x + radius * Math.cos(angle), y: reach.y + radius * Math.sin(angle) });
  }
  return clipPolygonToBounds(polygon, bounds);
}

/**
 * Keeps the part of a convex polygon where a*x + b*y <= c (Sutherland-Hodgman against one half-plane).
 * @param {readonly Point2[]} polygon @param {number} a @param {number} b @param {number} c
 * @returns {Point2[]}
 */
function clipHalfPlane(polygon, a, b, c) {
  /** @type {Point2[]} */
  const out = [];
  for (let i = 0; i < polygon.length; i++) {
    const p = polygon[i];
    const q = polygon[(i + 1) % polygon.length];
    const dp = a * p.x + b * p.y - c;
    const dq = a * q.x + b * q.y - c;
    if (dp <= 0) out.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

/**
 * Convex pieces of a convex polygon with axis-aligned rectangles (centered x/y, size w/d) cut out. Presentation
 * only: used to keep ground washes off chasm voids, where the creature can never stand.
 * @param {readonly Point2[]} polygon
 * @param {readonly { x: number, y: number, w: number, d: number }[]} rectangles
 * @returns {Point2[][]}
 */
export function cutRectangles(polygon, rectangles) {
  /** @type {Point2[][]} */
  let pieces = polygon.length >= 3 ? [[...polygon]] : [];
  for (const r of rectangles) {
    const [x0, x1, y0, y1] = [r.x - r.w / 2, r.x + r.w / 2, r.y - r.d / 2, r.y + r.d / 2];
    pieces = pieces
      .flatMap((piece) => {
        const middle = clipHalfPlane(clipHalfPlane(piece, -1, 0, -x0), 1, 0, x1);
        return [
          clipHalfPlane(piece, 1, 0, x0),
          clipHalfPlane(piece, -1, 0, -x1),
          clipHalfPlane(middle, 0, 1, y0),
          clipHalfPlane(middle, 0, -1, -y1),
        ];
      })
      .filter((piece) => piece.length >= 3);
  }
  return pieces;
}
