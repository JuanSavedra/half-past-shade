import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { compileLevel } from '../src/level/compile.js';
import { normalizeRotation } from '../src/level/rotation.js';
import { moveCircle } from '../src/player/collision.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';

const bounds = { minX: -20, maxX: 20, minY: -20, maxY: 20 };
const overhead = { isDaytime: true, direction: { x: 0, y: -1, z: 1 } };
const compile = (...structures) => compileLevel({ bounds, structures });

describe('structure rotation', () => {
  it('normalizes right angles exactly, including negative and over-360 inputs', () => {
    expect(normalizeRotation(-90)).toEqual({ degrees: 270, quarterTurns: 3 });
    expect(normalizeRotation(450)).toEqual({ degrees: 90, quarterTurns: 1 });
    expect(normalizeRotation(360)).toEqual({ degrees: 0, quarterTurns: 0 });
    expect(normalizeRotation(90 + 1e-12)).toEqual({ degrees: 90, quarterTurns: 1 });
    expect(normalizeRotation(225)).toEqual({ degrees: 225, quarterTurns: null });
  });

  it('rotates a structure by 90 degrees with exact swapped colliders', () => {
    const wall = { id: 'curtain', type: 'wall', x: 2, y: 3, w: 4, d: 1, h: 2, rotationDegrees: 90 };
    const layout = compile(wall);
    expect(layout.colliders).toHaveLength(1);
    const [collider] = layout.colliders;
    expect(layout.parts).toContain(collider);
    expect(collider.x).toBe(2);
    expect(collider.y).toBe(3);
    expect(collider.w).toBe(1);
    expect(collider.d).toBe(4);
    expect(moveCircle({ x: 6, y: 4.5 }, { x: -6, y: 0 }, layout.colliders, PLAYER.radius).x).toBe(2.5 + PLAYER.radius);
  });

  it('rotates covers and pitched ridges with right-angle rotations', () => {
    const roof = { id: 'shed', type: 'roof', x: 2, y: 3, w: 4, d: 2, z0: 3, z1: 3.4, rotationDegrees: 270 };
    const layout = compile(roof);
    expect(layout.covers).toEqual([{ structureId: 'shed', x: 2, y: 3, w: 2, d: 4 }]);
    const ridge = layout.parts[0].vertices.slice(-2);
    expect(ridge.map(({ x, y }) => ({ x, y }))).toEqual([
      { x: 2, y: 5 },
      { x: 2, y: 1 },
    ]);
  });

  it('turns non-right rotations into collisionless scenery with exact rotated shadows', () => {
    const wall = { id: 'ring-wall', type: 'wall', x: 0, y: 0, w: 4, d: 0.6, h: 2 };
    const turned = compile({ ...wall, rotationDegrees: 45, collision: 'none' });
    expect(turned.colliders).toEqual([]);
    expect(turned.covers).toEqual([]);
    for (const part of turned.parts) {
      expect(part.yaw).toBeCloseTo(Math.PI / 4, 12);
      expect(part.collidable).toBe(false);
      expect(part.vertices.length).toBeGreaterThanOrEqual(8);
    }

    const shadows = createShadowField(turned.parts, bounds).update(overhead);
    const straightShadows = createShadowField(compile(wall).parts, bounds).update(overhead);
    expect(isPointInShadow({ x: 0, y: 1 }, shadows)).toBe(true);
    expect(isPointInShadow({ x: 1, y: 2.4 }, shadows)).toBe(true);
    expect(isPointInShadow({ x: 1, y: 2.4 }, straightShadows)).toBe(false);
    expect(isPointInShadow({ x: 1.8, y: 0.5 }, straightShadows)).toBe(true);
    expect(isPointInShadow({ x: 1.8, y: 0.5 }, shadows)).toBe(false);
    expect(moveCircle({ x: 0, y: -5 }, { x: 0, y: 10 }, turned.colliders, PLAYER.radius).y).toBe(5);

    const roof = { id: 'shed', type: 'roof', x: 0, y: 0, w: 4, d: 2, z0: 3, z1: 3.4 };
    const pitched = compile({ ...roof, rotationDegrees: 30, collision: 'none' }).parts[0];
    expect(pitched.vertices).toHaveLength(10);
    expect(pitched.vertices[8].x).toBeCloseTo(-2 * Math.cos(Math.PI / 6), 12);
    expect(pitched.vertices[8].y).toBeCloseTo(-2 * Math.sin(Math.PI / 6), 12);
  });
});
