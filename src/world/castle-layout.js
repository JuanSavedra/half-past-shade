import { CASTLE } from '../config.js';
import { buildStructures } from './structures.js';

export function buildCastleLayout(level) {
  const parts = [];
  const covers = [];
  const colliders = [];
  const add = (source, role, x, y, w, d, z0, z1, extras = {}) => {
    const part = { structureId: source.id, role, x, y, w, d, z0, z1, ...extras };
    parts.push(part);
    if (extras.collidable ?? z0 === 0) colliders.push(part);
    return part;
  };
  const ringPoints = (x, y, radius, height, count = 12) =>
    Array.from({ length: count }, (_, index) => ({
      x: x + Math.cos((index / count) * Math.PI * 2) * radius,
      y: y + Math.sin((index / count) * Math.PI * 2) * radius,
      z: height,
    }));

  for (const s of level.structures) {
    if (s.type === 'tunnel' || s.type === 'canopy') {
      const compiled = buildStructures([s]);
      for (const part of compiled.parts) {
        parts.push({ ...part, appearance: part.role === 'roof' ? 'roof' : 'masonry' });
      }
      covers.push(...compiled.covers);
      colliders.push(...compiled.colliders);
    } else if (s.type === 'wall') {
      add(s, 'wall', s.x, s.y, s.w, s.d, 0, s.h, { appearance: 'masonry' });
      const horizontal = s.w > s.d;
      const length = horizontal ? s.w : s.d;
      for (let step = 0; step < Math.floor(length / 1.6); step++) {
        const offset = (step + 0.5) * 1.6 - length / 2;
        add(
          s,
          'merlon',
          s.x + (horizontal ? offset : 0),
          s.y + (horizontal ? 0 : offset),
          horizontal ? 0.85 : s.w + 0.12,
          horizontal ? s.d + 0.12 : 0.85,
          s.h,
          s.h + 0.72,
          { appearance: 'masonry', collidable: false },
        );
      }
    } else if (s.type === 'roof') {
      add(s, 'roof', s.x, s.y, s.w, s.d, s.z0, s.z1, { appearance: 'roof' });
      covers.push({ structureId: s.id, x: s.x, y: s.y, w: s.w, d: s.d });
    } else if (s.type === 'arch') {
      const pier = (s.w - s.radius * 2) / 2;
      for (const sign of [-1, 1]) {
        const x = s.x + sign * (s.radius + pier / 2);
        add(s, 'pier', x, s.y, pier, s.d, 0, s.spring, { appearance: 'masonry' });
        add(s, 'base', x, s.y, pier + 0.34, s.d + 0.34, 0, 0.38, { appearance: 'trim' });
        add(s, 'capital', x, s.y, pier + 0.3, s.d + 0.25, s.spring - 0.3, s.spring, {
          appearance: 'trim',
          collidable: false,
        });
      }
      for (let step = 0; step < CASTLE.archSegments; step++) {
        const a = (step / CASTLE.archSegments) * Math.PI + 0.008;
        const b = ((step + 1) / CASTLE.archSegments) * Math.PI - 0.008;
        const vertices = [];
        for (const y of [s.y - s.d / 2, s.y + s.d / 2]) {
          for (const [angle, radius] of [
            [a, s.radius],
            [b, s.radius],
            [b, s.radius + s.ring],
            [a, s.radius + s.ring],
          ]) {
            vertices.push({ x: s.x + Math.cos(angle) * radius, y, z: s.spring + Math.sin(angle) * radius });
          }
        }
        add(s, 'arch', s.x, s.y, s.w, s.d, s.spring, s.spring + s.radius + s.ring, {
          vertices,
          appearance: 'arch',
          collidable: false,
        });
      }
    } else if (s.type === 'stairs') {
      for (let step = 0; step < s.steps; step++) {
        const d = s.d / s.steps;
        const y = s.y + s.d / 2 - (step + 0.5) * d;
        const h = ((step + 1) / s.steps) * s.h;
        add(s, 'step', s.x, y, s.w, d, 0, h, { appearance: 'trim' });
        for (const sign of [-1, 1]) {
          add(s, 'stair-wall', s.x + sign * (s.w / 2 + 0.25), y, 0.5, d, 0, h + 0.65, { appearance: 'masonry' });
        }
      }
    } else if (s.type === 'tower') {
      const vertices = [...ringPoints(s.x, s.y, s.radius, 0), ...ringPoints(s.x, s.y, s.radius, s.h)];
      add(s, 'tower', s.x, s.y, s.radius * 2, s.radius * 2, 0, s.h, { vertices, appearance: 'tower' });
      add(s, 'spire', s.x, s.y, s.radius * 2.5, s.radius * 2.5, s.h, s.h + s.roofHeight, {
        vertices: [...ringPoints(s.x, s.y, s.radius * 1.23, s.h), { x: s.x, y: s.y, z: s.h + s.roofHeight }],
        appearance: 'spire',
        collidable: false,
      });
    } else if (s.type === 'table' || s.type === 'round-table') {
      const w = s.w ?? s.radius * 2;
      const d = s.d ?? s.radius * 2;
      add(s, 'table', s.x, s.y, w, d, s.h - 0.18, s.h, { appearance: 'table', collidable: true });
      for (const dx of [-w * 0.34, w * 0.34])
        for (const dy of [-d * 0.3, d * 0.3]) {
          add(s, 'table-leg', s.x + dx, s.y + dy, 0.18, 0.18, 0, s.h - 0.18, { appearance: 'detail' });
        }
      if (s.type === 'round-table') {
        for (const sign of [-1, 1]) add(s, 'chair', s.x + sign * 2.2, s.y, 0.9, 0.95, 0, 1.9, { appearance: 'detail' });
      } else {
        for (const sign of [-1, 1])
          add(s, 'bench', s.x, s.y + sign * 1.65, w + 0.2, 0.65, 0, 0.84, { appearance: 'detail' });
      }
    } else if (s.type === 'barrel') {
      add(s, 'barrel', s.x, s.y, s.radius * 2, s.radius * 2, 0, s.h, {
        vertices: [...ringPoints(s.x, s.y, s.radius, 0), ...ringPoints(s.x, s.y, s.radius, s.h)],
        appearance: 'barrel',
      });
    } else if (s.type === 'planter') {
      add(s, 'planter', s.x, s.y, s.w, s.d, 0, s.h, { appearance: 'planter' });
      for (let index = 0; index < 5; index++) {
        const x = s.x + (index / 4 - 0.5) * s.w * 0.75;
        const y = s.y + Math.sin(index * 2.4) * s.d * 0.2;
        add(s, 'foliage', x, y, 0.9, 0.8, s.h, s.h + 1.2, { appearance: 'foliage', collidable: false });
      }
    } else {
      throw new Error(`Unknown castle structure type: ${s.type}`);
    }
  }
  for (const part of parts) {
    if (part.role !== 'roof') continue;
    part.vertices = [];
    for (const height of [part.z0, part.z1])
      for (const sideX of [-1, 1])
        for (const sideY of [-1, 1]) {
          part.vertices.push({ x: part.x + (sideX * part.w) / 2, y: part.y + (sideY * part.d) / 2, z: height });
        }
    for (const side of [-1, 1])
      part.vertices.push({ x: part.x + (side * part.w) / 2, y: part.y, z: part.z1 + CASTLE.roofPitch });
  }
  return { parts, covers, colliders, bounds: level.bounds, level };
}
