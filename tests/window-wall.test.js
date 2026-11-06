import { describe, expect, it } from 'vitest';
import { PLAYER, SHADOW_GEOMETRY } from '../src/config.js';
import { compileLevel } from '../src/level/compile.js';
import { compile as compileWindowWall, openingBox, wallAxis } from '../src/level/kit/window-wall.js';
import { validateLevel } from '../src/level/validate.js';
import { moveCircle } from '../src/player/collision.js';
import { clipPolygonToBounds, pointInPolygon, projectDirectionalShadow } from '../src/shadow/geometry.js';

const EPS = SHADOW_GEOMETRY.epsilon;
const BOUNDS = { minX: -10, maxX: 10, minY: -10, maxY: 10 };

/** Reference wall: 6 long on x, 0.6 thick, 4 tall, one centered opening 2 wide from z 0.5 to z 3. */
const H1 = Object.freeze({
  id: 'w',
  type: 'window-wall',
  x: 0,
  y: 0,
  w: 6,
  d: 0.6,
  h: 4,
  openings: [{ offset: 0, width: 2, sill: 0.5, lintel: 3 }],
});

/** @param {number} x @param {number} y @param {number} z Unit vector toward the light. */
const toward = (x, y, z) => {
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
};
/** Light from the north at 45°: a prism at height z shifts its shadow +z along y. */
const NORTH_45 = toward(0, -1, 1);
/** Grazing light at the sun's 8° minimum elevation, slightly from the side. */
const elevation8 = (() => {
  const angle = (8 * Math.PI) / 180;
  const side = Math.hypot(0.3, 1);
  return toward((0.3 / side) * Math.cos(angle), (-1 / side) * Math.cos(angle), Math.sin(angle));
})();
const DIRECTIONS = [NORTH_45, toward(0.35, -1, 0.9), elevation8];

/** Footprint rectangle of a box-like item. */
const footprint = ({ x, y, w, d }) => [
  { x: x - w / 2, y: y - d / 2 },
  { x: x + w / 2, y: y - d / 2 },
  { x: x + w / 2, y: y + d / 2 },
  { x: x - w / 2, y: y + d / 2 },
];

/** True when no prism shades the point, using only shadow/geometry.js (as the shadow query does). */
function isLit(point, prisms, direction, bounds = BOUNDS) {
  return !prisms.some((prism) => {
    const polygon = clipPolygonToBounds(
      projectDirectionalShadow(footprint(prism), prism.z0, prism.z1, direction),
      bounds,
    );
    return polygon.length >= 3 && pointInPolygon(point, polygon);
  });
}

/** Lit flags over a grid offset from round numbers so no sample lands exactly on a shadow edge. */
function litGrid(prisms, direction, { minX = -4, maxX = 4, minY = -4, maxY = 8, step = 0.1 } = {}) {
  const flags = [];
  for (let x = minX + 0.0137; x <= maxX; x += step)
    for (let y = minY + 0.0071; y <= maxY; y += step) flags.push(isLit({ x, y }, prisms, direction));
  return flags;
}

const solidOf = (wall) => ({ x: wall.x, y: wall.y, w: wall.w, d: wall.d, z0: 0, z1: wall.h });
const partsOf = (wall) => compileWindowWall(wall).parts;
const openingBoxes = (wall) => wall.openings.map((_, index) => openingBox(wall, index));

/** Minimal valid stage around one or more structures; the creature starts under a roof in a corner. */
const stage = (structures) => ({
  schemaVersion: 1,
  id: 'test-window-wall-yard',
  theme: 'castle',
  bounds: BOUNDS,
  start: { x: -8, y: 8 },
  time: { min: 8, max: 16 },
  rules: { lethalLight: true },
  structures: [{ id: 'start-roof', type: 'roof', x: -8, y: 8, w: 3, d: 3, z0: 0.3, z1: 0.6 }, ...structures],
});
const wallErrors = (wall) =>
  validateLevel(stage([wall]))
    .errors.filter((error) => error.path.startsWith('structures[1]'))
    .map((error) => `${error.path}: ${error.message}`);

describe('window-wall beams', () => {
  it('lets light through the opening between the sill and lintel shadows', () => {
    const parts = partsOf(H1);
    expect(isLit({ x: 0, y: 1.75 }, parts, NORTH_45)).toBe(true);
    expect(isLit({ x: 0, y: 0.6 }, parts, NORTH_45)).toBe(false); // sill shadow: y -0.3..0.8
    expect(isLit({ x: 0, y: 3.5 }, parts, NORTH_45)).toBe(false); // lintel shadow: y 2.7..4.3
    expect(isLit({ x: 0, y: 4.6 }, parts, NORTH_45)).toBe(true); // beyond the wall shadow
  });

  it('keeps the ground behind the piers in shadow', () => {
    const parts = partsOf(H1);
    expect(isLit({ x: 2, y: 1.75 }, parts, NORTH_45)).toBe(false);
    expect(isLit({ x: -2, y: 1.75 }, parts, NORTH_45)).toBe(false);
  });

  it('places the opening by offset along the long axis for both orientations', () => {
    const opening = { offset: 1.5, width: 2, sill: 0.5, lintel: 3 };
    const horizontal = { ...H1, openings: [opening] };
    expect(wallAxis(horizontal)).toBe('x');
    expect(isLit({ x: 1.5, y: 1.75 }, partsOf(horizontal), NORTH_45)).toBe(true);
    expect(isLit({ x: 0, y: 1.75 }, partsOf(horizontal), NORTH_45)).toBe(false);

    const vertical = { ...horizontal, w: 0.6, d: 6 };
    const west45 = toward(-1, 0, 1);
    expect(wallAxis(vertical)).toBe('y');
    expect(isLit({ x: 1.75, y: 1.5 }, partsOf(vertical), west45)).toBe(true);
    expect(isLit({ x: 1.75, y: 0 }, partsOf(vertical), west45)).toBe(false);
  });

  it('blocks oblique light steeper than width over thickness', () => {
    const thick = { ...H1, d: 2, openings: [{ offset: 0, width: 1, sill: 0.5, lintel: 3 }] };
    const grid = { minX: -4, maxX: 4, minY: 1.05, maxY: 8 };
    const solid = [solidOf(thick)];
    // Lateral run 1 per unit of depth: crossing the 2-unit thickness moves the ray 2 > 1 (the opening width).
    const steep = toward(1, -1, 1.4);
    expect(litGrid(partsOf(thick), steep, grid)).toEqual(litGrid(solid, steep, grid));
    // Control: nearly frontal light does pass, so the comparison above is not vacuous.
    const frontal = toward(0.1, -1, 1);
    expect(litGrid(partsOf(thick), frontal, grid)).not.toEqual(litGrid(solid, frontal, grid));
  });

  it('treats every part as an occluder for any light direction', () => {
    // Parts plus the opening box as a solid prism must shade exactly like the solid wall: no seams between pieces.
    for (const direction of DIRECTIONS) {
      expect(litGrid([...partsOf(H1), ...openingBoxes(H1)], direction)).toEqual(litGrid([solidOf(H1)], direction));
    }
  });
});

describe('window-wall parts and collider', () => {
  it('emits a single collider covering the whole wall footprint and no collidable parts', () => {
    const { parts, colliders, covers } = compileWindowWall(H1);
    expect(colliders).toHaveLength(1);
    expect(colliders[0]).toMatchObject({ structureId: 'w', x: 0, y: 0, w: 6, d: 0.6 });
    expect(parts.length).toBeGreaterThan(0);
    expect(parts.every((part) => part.collidable === false)).toBe(true);
    expect(parts.some((part) => part.role === 'merlon')).toBe(false);
    expect(covers).toEqual([]);
    // compileLevel keeps exactly that collider for the structure.
    const compiled = compileLevel({ bounds: BOUNDS, structures: [H1] });
    expect(compiled.colliders).toEqual(colliders);
  });

  it('does not let the creature walk through an opening', () => {
    const { colliders } = compileWindowWall(H1);
    // Straight through the opening center, and through a floor-level opening.
    const stopped = moveCircle({ x: 0, y: -2 }, { x: 0, y: 6 }, colliders, PLAYER.radius);
    expect(stopped.y).toBeCloseTo(-0.3 - PLAYER.radius, 9);
    const door = { ...H1, openings: [{ offset: 0, width: 2, sill: 0, lintel: 3 }] };
    const blocked = moveCircle({ x: 0, y: 2 }, { x: 0, y: -4 }, compileWindowWall(door).colliders, PLAYER.radius);
    expect(blocked.y).toBeCloseTo(0.3 + PLAYER.radius, 9);
  });

  it('omits zero-size pieces when an opening touches the wall end, the floor or the top', () => {
    const edge = { ...H1, openings: [{ offset: 2, width: 2, sill: 0, lintel: 4 }] };
    const { parts } = compileWindowWall(edge);
    for (const part of parts) {
      expect(part.w).toBeGreaterThan(EPS);
      expect(part.d).toBeGreaterThan(EPS);
      expect(part.z1 - part.z0).toBeGreaterThan(EPS);
    }
    const piers = parts.filter((part) => part.role === 'window-pier');
    expect(parts.filter((part) => part.role !== 'window-pier')).toEqual([]);
    expect(piers.reduce((sum, part) => sum + part.w, 0) + 2).toBeCloseTo(edge.w, 9);

    // Two touching openings leave no pier between them and still partition the wall.
    const twin = {
      ...H1,
      openings: [
        { offset: 1, width: 2, sill: 1, lintel: 2.5 },
        { offset: -1, width: 2, sill: 0.5, lintel: 3 },
      ],
    };
    const twinParts = partsOf(twin);
    expect(twinParts.filter((part) => part.role === 'window-pier').map((part) => part.w)).toEqual([1, 1]);
    for (const direction of DIRECTIONS) {
      expect(litGrid([...twinParts, ...openingBoxes(twin)], direction)).toEqual(litGrid([solidOf(twin)], direction));
    }
  });

  it('openingBox spans the full thickness from sill to lintel in JSON order', () => {
    const wall = {
      ...H1,
      openings: [
        { offset: 1.5, width: 1, sill: 1, lintel: 2 },
        { offset: -1.5, width: 1, sill: 0.5, lintel: 3 },
      ],
    };
    expect(openingBox(wall, 0)).toEqual({ x: 1.5, y: 0, w: 1, d: 0.6, z0: 1, z1: 2 });
    expect(openingBox(wall, 1)).toEqual({ x: -1.5, y: 0, w: 1, d: 0.6, z0: 0.5, z1: 3 });
    expect(openingBox({ ...wall, w: 0.6, d: 6 }, 0)).toEqual({ x: 0, y: 1.5, w: 0.6, d: 1, z0: 1, z1: 2 });
    expect(() => openingBox(wall, 2)).toThrow();
    expect(() => openingBox(wall, 0.5)).toThrow();
  });
});

describe('window-wall validation', () => {
  it('accepts a valid window-wall', () => {
    expect(validateLevel(stage([H1]))).toEqual({ ok: true, errors: [] });
  });

  it('reports readable errors for invalid openings', () => {
    const withOpenings = (openings) => wallErrors({ ...H1, openings });
    const base = { offset: 0, width: 2, sill: 0.5, lintel: 3 };
    expect(withOpenings([{ ...base, offset: 2.5 }])).toContainEqual(
      expect.stringMatching(/openings\[0\].*opening extends beyond the wall/),
    );
    expect(
      withOpenings([
        { ...base, offset: -2 },
        { ...base, offset: 1 },
        { ...base, offset: -1.2, width: 0.5 },
      ]),
    ).toContainEqual(expect.stringContaining('openings[2] overlaps openings[0]'));
    expect(withOpenings([{ ...base, sill: 3 }])).toContainEqual(
      expect.stringMatching(/openings\[0\]\.lintel.*lintel must be greater than sill/),
    );
    expect(withOpenings([{ ...base, lintel: 4.5 }])).toContainEqual(
      expect.stringMatching(/openings\[0\]\.lintel.*lintel must be <= h/),
    );
    expect(withOpenings([{ ...base, sill: -0.1 }])).toContainEqual(expect.stringMatching(/openings\[0\]\.sill.*>= 0/));
    expect(withOpenings([{ ...base, width: 0 }])).toContainEqual(expect.stringMatching(/openings\[0\]\.width.*> 0/));
    expect(withOpenings([{ ...base, height: 2 }])).toContainEqual(expect.stringContaining('unknown key "height"'));
    expect(withOpenings([])).toContainEqual(expect.stringContaining('openings must be a non-empty array'));
    expect(wallErrors({ ...H1, openings: undefined })).toContainEqual(
      expect.stringContaining('openings must be a non-empty array'),
    );
    // Touching openings are fine.
    expect(
      withOpenings([
        { ...base, offset: -1 },
        { ...base, offset: 1 },
      ]),
    ).toEqual([]);
  });

  it('rejects square walls and rotation', () => {
    expect(wallErrors({ ...H1, w: 4, d: 4 })).toContainEqual(expect.stringContaining('w and d must differ'));
    expect(wallErrors({ ...H1, rotationDegrees: 90 })).toContainEqual(
      expect.stringContaining('window-wall does not rotate'),
    );
  });

  it('reports window-wall errors through validateLevel with the structure path', () => {
    const { ok, errors } = validateLevel(stage([{ ...H1, openings: [{ offset: 0, width: 2, sill: 3, lintel: 1 }] }]));
    expect(ok).toBe(false);
    expect(errors).toContainEqual({
      path: 'structures[1].openings[0].lintel',
      message: expect.stringMatching(/^"w": openings\[0\]: lintel must be greater than sill/),
    });
  });
});
