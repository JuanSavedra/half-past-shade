import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { buildCastleLayout } from '../src/world/castle-layout.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';
import { projectDirectionalShadow, projectDirectionalVertices } from '../src/shadow/geometry.js';
import { createPlayer, stepPlayer } from '../src/player/movement.js';
import { moveCircle } from '../src/player/collision.js';

const bounds = { minX: -10, maxX: 10, minY: -10, maxY: 10 };
const arch = { id: 'archway', type: 'arch', x: 0, y: 0, w: 6, d: 1, spring: 3, radius: 2, ring: 0.5 };

describe('castle structure mechanics', () => {
  it('keeps an arch opening passable while its piers block movement', () => {
    const layout = buildCastleLayout({ bounds, structures: [arch] });
    const through = moveCircle({ x: 0, y: -5 }, { x: 0, y: 10 }, layout.colliders, PLAYER.radius);
    expect(through.y).toBe(5);
    const blocked = moveCircle({ x: 2.5, y: -5 }, { x: 0, y: 10 }, layout.colliders, PLAYER.radius);
    expect(blocked.y).toBeLessThan(-0.5);
  });

  it('projects individual arch stones without filling the empty opening with shadow', () => {
    const layout = buildCastleLayout({ bounds, structures: [arch] });
    const shadows = createShadowField(layout.parts, bounds).update({
      isDaytime: true,
      direction: { x: 0, y: 1, z: 1 },
    });
    expect(isPointInShadow({ x: 0, y: 0 }, shadows)).toBe(false);
    expect(isPointInShadow({ x: 0, y: -3 }, shadows)).toBe(false);
    expect(isPointInShadow({ x: 0, y: -5.1 }, shadows)).toBe(true);
  });

  it('blocks low furniture while leaving a high roof passable underneath', () => {
    const layout = buildCastleLayout({
      bounds,
      structures: [
        { id: 'table', type: 'table', x: 0, y: 0, w: 4, d: 2, h: 1.5 },
        { id: 'roof', type: 'roof', x: 0, y: 6, w: 4, d: 2, z0: 5, z1: 5.4 },
      ],
    });
    expect(moveCircle({ x: 0, y: -4 }, { x: 0, y: 8 }, layout.colliders, PLAYER.radius).y).toBeLessThan(-1);
    expect(moveCircle({ x: -4, y: 6 }, { x: 8, y: 0 }, layout.colliders, PLAYER.radius).x).toBe(4);
  });

  it('keeps the full player circle inside rectangular level bounds', () => {
    const rectangle = { minX: -3, maxX: 5, minY: -2, maxY: 7 };
    let state = stepPlayer(createPlayer(), { x: 1, y: 1, timeMode: false }, 10, [], rectangle);
    expect(state.x).toBeCloseTo(5 - PLAYER.radius);
    expect(state.y).toBeCloseTo(7 - PLAYER.radius);
    state = stepPlayer(state, { x: -1, y: -1, timeMode: false }, 10, [], rectangle);
    expect(state.x).toBeCloseTo(-3 + PLAYER.radius);
    expect(state.y).toBeCloseTo(-2 + PLAYER.radius);
  });
});

describe('directional projection of convex castle volumes', () => {
  it('matches prism projection when supplied the same eight box vertices', () => {
    const footprint = [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
      { x: 1, y: 1 },
      { x: -1, y: 1 },
    ];
    const vertices = [2, 4].flatMap((z) => footprint.map((point) => ({ ...point, z })));
    const direction = { x: 1, y: 0.5, z: 1 };
    expect(projectDirectionalVertices(vertices, direction)).toEqual(
      projectDirectionalShadow(footprint, 2, 4, direction),
    );
  });

  it('includes a pitched roof ridge in the projected shadow', () => {
    const layout = buildCastleLayout({
      bounds,
      structures: [{ id: 'roof', type: 'roof', x: 0, y: 0, w: 4, d: 2, z0: 4, z1: 4.3 }],
    });
    const part = layout.parts[0];
    const shadow = projectDirectionalVertices(part.vertices, { x: 1, y: 0, z: 1 });
    expect(Math.min(...shadow.map((point) => point.x))).toBeLessThan(-2 - part.z1);
  });

  it('does not project a convex volume with horizontal or downward sunlight', () => {
    const vertices = [
      { x: 0, y: 0, z: 1 },
      { x: 1, y: 0, z: 2 },
      { x: 0, y: 1, z: 3 },
    ];
    expect(projectDirectionalVertices(vertices, { x: 1, y: 0, z: 0 })).toEqual([]);
    expect(projectDirectionalVertices(vertices, { x: 1, y: 0, z: -1 })).toEqual([]);
  });
});
