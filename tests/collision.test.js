import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { moveCircle } from '../src/player/collision.js';
import { createPlayer, stepPlayer } from '../src/player/movement.js';
import { buildStructures } from '../src/world/structures.js';

describe('circle movement against rectangular structures', () => {
  const block = { x: 0, y: 0, w: 2, d: 2 };

  it.each([
    { axis: 'x', sign: -1 }, { axis: 'x', sign: 1 },
    { axis: 'y', sign: -1 }, { axis: 'y', sign: 1 },
  ])('stops the full radius at the $sign side of the $axis axis', ({ axis, sign }) => {
    const start = { x: 0, y: 0, [axis]: sign * 5 };
    const displacement = { x: 0, y: 0, [axis]: -sign * 10 };
    const result = moveCircle(start, displacement, [block], PLAYER.radius);
    expect(result[axis]).toBeCloseTo(sign * (1 + PLAYER.radius));
  });

  it('slides along a wall while blocking only the movement toward it', () => {
    const wall = { x: 2, y: 0, w: 1, d: 20 };
    const result = stepPlayer(createPlayer(), { x: 1, y: 1, timeMode: false }, 1, [wall]);
    expect(result.x).toBeCloseTo(1.5 - PLAYER.radius);
    expect(result.y).toBeCloseTo(PLAYER.speed / Math.sqrt(2));
    expect(result.moving).toBe(true);
  });

  it('allows the circle around a corner without treating it as a square', () => {
    const result = moveCircle({ x: -3, y: 1.4 }, { x: 6, y: 0 }, [block], PLAYER.radius);
    expect(result.x).toBeGreaterThan(-1 - PLAYER.radius);
    expect(Math.hypot(result.x + 1, result.y - 1)).toBeCloseTo(PLAYER.radius);
  });

  it('allows movement tangent to the obstacle without an invisible extra margin', () => {
    const result = moveCircle({ x: -3, y: 1 + PLAYER.radius }, { x: 6, y: 0 }, [block], PLAYER.radius);
    expect(result.x).toBe(3);
  });

  it('does not tunnel through a thin wall during a long frame', () => {
    const wall = { x: 2, y: 0, w: 0.1, d: 10 };
    const result = stepPlayer(createPlayer(), { x: 1, y: 0, timeMode: false }, 10, [wall]);
    expect(result.x).toBeCloseTo(1.95 - PLAYER.radius);
  });

  it('stops at the nearest obstacle regardless of collider order', () => {
    const near = { x: 3, y: 0, w: 1, d: 4 };
    const far = { x: 6, y: 0, w: 1, d: 4 };
    const start = { x: 0, y: 0 };
    const displacement = { x: 10, y: 0 };
    expect(moveCircle(start, displacement, [far, near], PLAYER.radius))
      .toEqual(moveCircle(start, displacement, [near, far], PLAYER.radius));
    expect(moveCircle(start, displacement, [far, near], PLAYER.radius).x).toBeCloseTo(2.5 - PLAYER.radius);
  });

  it('stops walking animation and traveled distance when fully blocked', () => {
    const state = { ...createPlayer(), x: -1 - PLAYER.radius, distance: 5, moving: true };
    const result = stepPlayer(state, { x: 1, y: 0, timeMode: false }, 1, [block]);
    expect(result.x).toBe(state.x);
    expect(result.distance).toBe(state.distance);
    expect(result.moving).toBe(false);
  });

  it('does not creep through a rounded corner while input remains held', () => {
    let state = { ...createPlayer(), x: -3, y: 1.4 };
    for (let frame = 0; frame < 300; frame++) {
      state = stepPlayer(state, { x: 1, y: 0, timeMode: false }, 1 / 60, [block]);
    }
    expect(state.x).toBeLessThan(-1);
    expect(Math.hypot(state.x + 1, state.y - 1)).toBeCloseTo(PLAYER.radius);
  });
});

describe('covered structure passage rules', () => {
  it.each(['canopy', 'tunnel'])('allows entry, walking underneath, and exit at either end of a %s', (type) => {
    const { colliders } = buildStructures([
      { id: 'shelter', type, x: 0, y: 0, w: 5, d: 8, clearance: 3.6 },
    ]);
    const start = { ...createPlayer(), y: -6 };
    const forward = stepPlayer(start, { x: 0, y: 1, timeMode: false }, 12 / PLAYER.speed, colliders);
    expect(forward.y).toBeCloseTo(6);
    const backward = stepPlayer(forward, { x: 0, y: -1, timeMode: false }, 12 / PLAYER.speed, colliders);
    expect(backward.y).toBeCloseTo(-6);
  });

  it('blocks the tunnel side walls while leaving its center corridor open', () => {
    const { colliders } = buildStructures([
      { id: 'passage', type: 'tunnel', x: 0, y: 0, w: 5, d: 8, clearance: 3.6 },
    ]);
    const result = moveCircle({ x: -5, y: 0 }, { x: 10, y: 0 }, colliders, PLAYER.radius);
    expect(result.x).toBeCloseTo(-2.5 - PLAYER.radius);
  });

  it('blocks canopy supports while leaving the space between them open', () => {
    const { colliders } = buildStructures([
      { id: 'canopy', type: 'canopy', x: 0, y: 0, w: 5, d: 8, clearance: 3.6 },
    ]);
    const post = colliders[0];
    const result = moveCircle({ x: post.x, y: -6 }, { x: 0, y: 12 }, colliders, PLAYER.radius);
    expect(result.y).toBeCloseTo(-4 - PLAYER.radius);
  });
});
