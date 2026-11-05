import { STRUCTURES } from '../config.js';

export function buildStructures(structures) {
  const parts = [];
  const covers = [];

  for (const structure of structures) {
    const { id, type, x, y, w, d } = structure;
    const addPart = (role, dx, dy, width, depth, z0, z1) => {
      parts.push({ structureId: id, role, x: x + dx, y: y + dy, w: width, d: depth, z0, z1 });
    };

    if (type === 'block') {
      addPart('block', 0, 0, w, d, 0, structure.h);
      continue;
    }

    const height = structure.clearance;
    if (type === 'canopy') {
      const post = STRUCTURES.postWidth;
      for (const sideX of [-1, 1]) {
        for (const sideY of [-1, 1]) {
          addPart('column', (sideX * (w - post)) / 2, (sideY * (d - post)) / 2, post, post, 0, height);
        }
      }
    } else if (type === 'tunnel') {
      const wall = STRUCTURES.wallThickness;
      for (const side of [-1, 1]) addPart('wall', (side * (w - wall)) / 2, 0, wall, d, 0, height);
    } else {
      throw new Error(`Unknown structure type: ${type}`);
    }

    addPart('roof', 0, 0, w, d, height, height + STRUCTURES.roofThickness);
    covers.push({ structureId: id, x, y, w, d });
  }

  return { parts, covers, colliders: parts.filter((part) => part.z0 === 0) };
}
