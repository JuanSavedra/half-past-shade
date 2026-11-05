import { describe, expect, it } from 'vitest';
import { PLAYER, WORLD } from '../src/config.js';
import { resolveActions } from '../src/input/actions.js';
import { cameraRelativeMovement, createPlayer, stepPlayer } from '../src/player/movement.js';

function keyboardMovement(codes) {
  const actions = resolveActions({ keys: { down: new Set(codes), pressed: new Set() } });
  return { ...cameraRelativeMovement(actions.move), timeMode: actions.timeDirection !== 0 };
}

describe('player movement', () => {
  it('keeps diagonal speed equal to cardinal speed', () => {
    const start = createPlayer();
    const cardinal = stepPlayer(start, { x: 1, y: 0, timeMode: false }, 1);
    const diagonal = stepPlayer(start, { x: 1, y: 1, timeMode: false }, 1);
    expect(Math.hypot(cardinal.x, cardinal.y)).toBeCloseTo(PLAYER.speed);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(PLAYER.speed);
  });

  it('produces the same displacement across frame rates', () => {
    const input = { x: -1, y: 1, timeMode: false };
    function simulate(frameCount) {
      let state = createPlayer();
      for (let frame = 0; frame < frameCount; frame++) state = stepPlayer(state, input, 1 / frameCount);
      return state;
    }
    const slow = simulate(30);
    const fast = simulate(144);
    expect(slow.x).toBeCloseTo(fast.x);
    expect(slow.y).toBeCloseTo(fast.y);
    expect(slow.distance).toBeCloseTo(fast.distance);
  });

  it.each(['ShiftLeft', 'ShiftRight'])('walks at normal speed and updates facing while %s is held', (shift) => {
    const state = { ...createPlayer(), x: 8, y: -3, distance: 12, moving: true };
    const next = stepPlayer(state, keyboardMovement([shift, 'KeyD']), 1);
    const walking = stepPlayer(state, keyboardMovement(['KeyD']), 1);
    expect(next).toEqual({ ...walking, timeMode: true });
    expect(next.x - state.x).toBeCloseTo(PLAYER.speed);
    expect(next.heading).toBeCloseTo(Math.PI / 2);
  });

  it('stops immediately when movement input is released', () => {
    const moving = stepPlayer(createPlayer(), keyboardMovement(['KeyD']), 0.2);
    const stopped = stepPlayer(moving, keyboardMovement([]), 0.2);
    expect(stopped).toEqual({ ...moving, moving: false });
  });

  it('does not double movement when equivalent keys are pressed together', () => {
    expect(keyboardMovement(['KeyW', 'ArrowUp'])).toEqual(keyboardMovement(['KeyW']));
    const opposed = keyboardMovement(['KeyW', 'KeyS', 'KeyA', 'KeyD']);
    expect(Math.hypot(opposed.x, opposed.y)).toBe(0);
  });

  it('maps the up arrow to the camera forward direction', () => {
    const input = cameraRelativeMovement({ x: 0, y: -1 }, Math.PI / 2);
    expect(input.x).toBeCloseTo(-1);
    expect(input.y).toBeCloseTo(0);
  });

  it.each([-1, 1])('keeps the full player radius inside the ground at the %s edge', (sign) => {
    const limit = WORLD.size / 2 - PLAYER.radius;
    const state = { ...createPlayer(), x: sign * (limit - 0.1), y: sign * (limit - 0.1) };
    const input = { x: sign, y: sign, timeMode: false };
    const atEdge = stepPlayer(state, input, 1);
    expect(atEdge.x).toBe(sign * limit);
    expect(atEdge.y).toBe(sign * limit);
    const blocked = stepPlayer(atEdge, input, 1);
    expect(blocked.moving).toBe(false);
    expect(blocked.distance).toBe(atEdge.distance);
  });

  it('creates an independent initial state for reset without mutating previous state', () => {
    const initial = createPlayer();
    const moved = stepPlayer(initial, keyboardMovement(['KeyD']), 1);
    expect(initial.x).toBe(PLAYER.start.x);
    expect(moved.x).not.toBe(initial.x);
    const reset = createPlayer();
    expect(reset).toEqual(initial);
    expect(reset).not.toBe(initial);
  });
});
