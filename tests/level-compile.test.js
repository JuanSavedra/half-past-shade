import { describe, expect, it } from 'vitest';
import { CASTLE, PLAYER } from '../src/config.js';
import { compileLevel } from '../src/level/compile.js';
import { buildKit } from '../src/level/kit.js';
import { moveCircle } from '../src/player/collision.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';
import { clipPolygonToBounds, projectDirectionalShadow } from '../src/shadow/geometry.js';
import firstShade from './fixtures/levels/01-first-shade.json';
import forestEntrance from './fixtures/levels/02-forest-entrance.json';
import castleCourtyard from './fixtures/levels/castle-courtyard.json';

const GEOMETRY_KEYS = ['structureId', 'role', 'x', 'y', 'w', 'd', 'z0', 'z1'];
const pick = (part) => Object.fromEntries(GEOMETRY_KEYS.map((key) => [key, part[key]]));
const serialize = ({ parts, colliders, covers }) =>
  [
    ...parts.map((part) => `part ${JSON.stringify(part)}`),
    ...colliders.map((collider) => `collider ${JSON.stringify(pick(collider))}`),
    ...covers.map((cover) => `cover ${JSON.stringify(cover)}`),
  ].join('\n');

describe('level compilation', () => {
  it('compiles the first shade island into the same parts, colliders and covers as before the refactor', async () => {
    await expect(serialize(compileLevel(firstShade))).toMatchFileSnapshot('./__snapshots__/first-shade.compiled.txt');
  });

  it('compiles the forest entrance into the same parts, colliders and covers as before the refactor', async () => {
    await expect(serialize(compileLevel(forestEntrance))).toMatchFileSnapshot(
      './__snapshots__/forest-entrance.compiled.txt',
    );
  });

  it('compiles the castle courtyard into the same parts, colliders and covers as before the refactor', async () => {
    await expect(serialize(compileLevel(castleCourtyard))).toMatchFileSnapshot(
      './__snapshots__/castle-courtyard.compiled.txt',
    );
  });

  const bounds = { minX: -20, maxX: 20, minY: -20, maxY: 20 };
  const tunnel = { id: 'passage', type: 'tunnel', x: 0, y: 0, w: 6, d: 4, clearance: 3 };

  it('rotates colliders and covers together with a structure rotated 90 degrees', () => {
    const straight = compileLevel({ bounds, structures: [tunnel] });
    const turned = compileLevel({ bounds, structures: [{ ...tunnel, rotationDegrees: 90 }] });

    expect(turned.colliders).toHaveLength(2);
    for (const collider of turned.colliders) {
      expect(turned.parts).toContain(collider);
      expect(Math.abs(collider.x)).toBeCloseTo(0, 9);
      expect(Math.abs(collider.y)).toBeCloseTo(2.7, 9);
      expect(collider.w).toBe(4);
      expect(collider.d).toBeCloseTo(0.6, 9);
    }
    expect(turned.covers).toHaveLength(1);
    expect(turned.covers[0]).toMatchObject({ w: 4, d: 6 });
    expect(turned.covers[0].x).toBeCloseTo(0, 9);
    expect(turned.covers[0].y).toBeCloseTo(0, 9);

    const alongX = { x: -8, y: 0 };
    const crossX = { x: 16, y: 0 };
    expect(moveCircle(alongX, crossX, straight.colliders, PLAYER.radius).x).toBeLessThan(-2);
    expect(moveCircle(alongX, crossX, turned.colliders, PLAYER.radius).x).toBeCloseTo(8, 9);
  });

  it('keeps width and depth for a structure rotated 180 degrees', () => {
    const wall = { id: 'curtain', type: 'wall', x: 2, y: 1, w: 4, d: 1, h: 2 };
    const stairs = { id: 'flight', type: 'stairs', x: 2, y: 1, w: 3, d: 4, h: 2, steps: 4 };
    const plain = compileLevel({ bounds, structures: [wall, stairs] });
    const turned = compileLevel({
      bounds,
      structures: [wall, stairs].map((structure) => ({ ...structure, rotationDegrees: 180 })),
    });

    expect(turned.colliders).toHaveLength(plain.colliders.length);
    turned.colliders.forEach((collider, index) => {
      const original = plain.colliders[index];
      expect(collider.w).toBe(original.w);
      expect(collider.d).toBe(original.d);
      expect(collider.x).toBeCloseTo(2 * 2 - original.x, 9);
      expect(collider.y).toBeCloseTo(2 * 1 - original.y, 9);
    });
  });

  it('drops pitched vertices from cave and vault roofs so they cast prism shadows', () => {
    const roof = { id: 'shelter', type: 'roof', x: 0, y: 0, w: 4, d: 2, z0: 3, z1: 3.4 };
    const sun = { isDaytime: true, direction: { x: 0.3, y: 0.5, z: 0.8 } };
    const footprint = [
      { x: -2, y: -1 },
      { x: 2, y: -1 },
      { x: 2, y: 1 },
      { x: -2, y: 1 },
    ];
    const prism = clipPolygonToBounds(projectDirectionalShadow(footprint, 3, 3.4, sun.direction), bounds);
    const shadowOf = (layout) => createShadowField(layout.parts, bounds).update(sun)[0].polygon;
    const pitched = compileLevel({ bounds, structures: [roof] });
    expect(pitched.parts[0].vertices).toBeDefined();
    expect(shadowOf(pitched)).not.toEqual(prism);

    for (const appearance of ['cave', 'vault']) {
      const flagged = compileLevel({ bounds, structures: [{ ...roof, appearance }] });
      const [part] = flagged.parts;
      expect(part.vertices).toBeUndefined();
      expect(part).toMatchObject({ x: 0, y: 0, w: 4, d: 2, z0: 3, z1: 3.4 });
      expect(shadowOf(flagged)).toEqual(prism);
    }
  });

  it('keeps the geometry of non-roof cave parts unchanged', () => {
    const arch = { id: 'mouth', type: 'arch', x: 1, y: 2, w: 7, d: 0.9, spring: 2.2, radius: 2.7, ring: 0.65 };
    const plain = compileLevel({ bounds, structures: [arch] });
    const cave = compileLevel({ bounds, structures: [{ ...arch, appearance: 'cave' }] });
    expect(cave.parts).toEqual(plain.parts);
    expect(cave.colliders).toEqual(plain.colliders);
  });

  it('leaves no lit seam between adjacent arch ring segments', () => {
    const arch = { id: 'span', type: 'arch', x: 0, y: 0, w: 6.4, d: 0.85, spring: 2.6, radius: 2.5, ring: 0.55 };
    const ring = compileLevel({ bounds, structures: [arch] }).parts.filter((part) => part.role === 'arch');
    // Sun rays parallel to the joint between wedges 3 and 4, the only rays that could pass through a gap there.
    const joint = (4 / CASTLE.archSegments) * Math.PI;
    const length = Math.hypot(Math.cos(joint), 0.6, Math.sin(joint));
    const direction = { x: Math.cos(joint) / length, y: 0.6 / length, z: Math.sin(joint) / length };
    const shadows = createShadowField(ring, bounds).update({ isDaytime: true, direction });
    // Ground line across the joint's shadow, at the projected middle of the ring.
    const jointX = -arch.spring / Math.tan(joint);
    const height = arch.spring + (arch.radius + arch.ring / 2) * Math.sin(joint);
    const y = (-direction.y / direction.z) * height;
    const shaded = [];
    for (let x = jointX - 1; x <= jointX + 1; x += 0.005) shaded.push(isPointInShadow({ x, y }, shadows));
    const first = shaded.indexOf(true);
    const last = shaded.lastIndexOf(true);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(last - first).toBeGreaterThan(100);
    expect(shaded.slice(first, last + 1).every(Boolean)).toBe(true);
  });

  it('throws a clear error for an unknown structure type', () => {
    expect(() => compileLevel({ bounds, structures: [{ id: 'span', type: 'bridge', x: 0, y: 0 }] })).toThrow(
      'Unknown structure type: bridge',
    );
  });

  it('rejects a kit module that does not export keys, validate and compile', () => {
    const piece = { keys: ['w'], validate() {}, compile: () => ({ parts: [], colliders: [], covers: [] }) };
    expect(Object.keys(buildKit({ './kit/round-table.js': piece }))).toEqual(['round-table']);
    expect(() => buildKit({ './kit/well.js': { keys: ['w'], validate() {} } })).toThrow(
      'Kit piece "well" must export keys, validate and compile',
    );
    expect(() => buildKit({ './kit/well.js': { ...piece, keys: 'w' } })).toThrow('Kit piece "well"');
  });
});
