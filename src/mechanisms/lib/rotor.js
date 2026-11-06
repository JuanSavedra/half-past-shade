// @ts-check
// Pure helpers shared by rotor mechanisms (parts that turn continuously with the unwrapped stage hour).
// This folder is outside the mechanism registry glob, so it holds no mechanism type.

/** @import { Point3 } from '../../types.js' */

/**
 * Pure. Rotor angle in degrees at an unwrapped stage hour, normalized to [0, 360) before any conversion to radians
 * so the drift stays bounded at high hours. The hour is never wrapped to 24.
 * @param {number} phase0 Angle at hour 0, in degrees.
 * @param {number} rate Degrees per hour; negative turns the other way.
 * @param {number} hour
 */
export function rotorAngleDegrees(phase0, rate, hour) {
  // The outer modulo folds a tiny negative remainder, which rounds up to 360 when shifted, back to 0.
  return (((phase0 + rate * hour) % 360) + 360) % 360;
}

/**
 * Pure. Axis-aligned bounds of 3D vertices in the part shape the light field uses (center, size, and heights).
 * @param {readonly Point3[]} vertices
 * @returns {{ x: number, y: number, w: number, d: number, z0: number, z1: number }}
 */
export function vertexBounds(vertices) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const { x, y, z } of vertices) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: maxX - minX, d: maxY - minY, z0: minZ, z1: maxZ };
}

/**
 * Pure. Non-blocking authoring warnings (en-US) for a rotor spec; currently only a rotor that never turns.
 * @param {{ rate?: unknown }} spec
 * @returns {string[]}
 */
export function rotorWarnings(spec) {
  return spec.rate === 0 ? ['rate is 0: the rotor never turns, so it is static scenery'] : [];
}
