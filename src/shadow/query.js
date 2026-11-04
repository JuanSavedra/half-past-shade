import { clipPolygonToBounds, pointInPolygon, projectDirectionalShadow, projectDirectionalVertices } from './geometry.js';

export function createShadowField(parts, bounds) {
  const occluders = parts.map((part) => ({
    ...part,
    footprint: [
      { x: part.x - part.w / 2, y: part.y - part.d / 2 },
      { x: part.x + part.w / 2, y: part.y - part.d / 2 },
      { x: part.x + part.w / 2, y: part.y + part.d / 2 },
      { x: part.x - part.w / 2, y: part.y + part.d / 2 },
    ],
  }));
  let previousSun;
  let shadows = [];

  return {
    update(sun) {
      if (sun === previousSun) return shadows;
      previousSun = sun;
      shadows = [];
      if (!sun.isDaytime) return shadows;

      for (const occluder of occluders) {
        const projected = occluder.vertices
          ? projectDirectionalVertices(occluder.vertices, sun.direction)
          : projectDirectionalShadow(occluder.footprint, occluder.z0, occluder.z1, sun.direction);
        const polygon = clipPolygonToBounds(projected, bounds);
        if (polygon.length >= 3) shadows.push({ structureId: occluder.structureId, role: occluder.role, polygon });
      }
      return shadows;
    },
  };
}

export function isPointInShadow(point, shadows) {
  return shadows.some(({ polygon }) => pointInPolygon(point, polygon));
}
