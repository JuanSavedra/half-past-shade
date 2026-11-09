import { describe, expect, it } from 'vitest';
import { createBindings } from '../src/input/bindings.js';
import { initialFocusIndex, nextFocusIndex, resolveMenuNav } from '../src/ui/screens/navigation.js';

const bindings = createBindings();
const raw = (...keys) => ({ keys: { pressed: new Set(keys), down: new Set(keys) } });

describe('menu actions', () => {
  it('resolves movement, interaction, and back from the same keyboard bindings as gameplay', () => {
    expect(resolveMenuNav(raw('KeyW', 'KeyA', 'KeyE'), bindings)).toEqual({
      vertical: -1,
      horizontal: -1,
      confirm: true,
      back: false,
    });
    expect(resolveMenuNav(raw('ArrowDown', 'ArrowRight', 'Escape'), bindings)).toEqual({
      vertical: 1,
      horizontal: 1,
      confirm: false,
      back: true,
    });
    expect(resolveMenuNav(raw('KeyP'), bindings).back).toBe(true);
  });

  it('cancels opposite directions and ignores held keys without a fresh press', () => {
    expect(resolveMenuNav(raw('KeyW', 'KeyS', 'KeyA', 'KeyD'), bindings)).toMatchObject({ vertical: 0, horizontal: 0 });
    expect(resolveMenuNav({ keys: { down: new Set(['KeyW', 'KeyE']) } }, bindings)).toEqual({
      vertical: 0,
      horizontal: 0,
      confirm: false,
      back: false,
    });
  });

  it('follows remapped actions instead of hardcoded keys', () => {
    const custom = createBindings({
      moveUp: [{ device: 'keyboard', code: 'KeyI' }],
      interact: [{ device: 'keyboard', code: 'KeyJ' }],
    });
    expect(resolveMenuNav(raw('KeyI', 'KeyJ'), custom)).toMatchObject({ vertical: -1, confirm: true });
    expect(resolveMenuNav(raw('KeyW', 'KeyE'), custom)).toMatchObject({ vertical: 0, confirm: false });
  });
});

describe('menu focus order', () => {
  const items = [
    { key: 'play', focusable: true },
    { key: 'hidden', focusable: false },
    { key: 'locked', focusable: true },
  ];
  it('wraps and skips non-focusable items in either direction', () => {
    expect(nextFocusIndex(items, 0, 1)).toBe(2);
    expect(nextFocusIndex(items, 2, 1)).toBe(0);
    expect(nextFocusIndex(items, 0, -1)).toBe(2);
    expect(nextFocusIndex(items, -1, 1)).toBe(0);
  });
  it('returns no focus when no item is focusable', () => {
    expect(nextFocusIndex([], -1, 1)).toBe(-1);
    expect(nextFocusIndex([{ focusable: false }], 0, -1)).toBe(-1);
  });
  it('remembers an available key and falls back to the first focusable item', () => {
    expect(initialFocusIndex(items, 'locked')).toBe(2);
    expect(initialFocusIndex(items, 'hidden')).toBe(0);
    expect(initialFocusIndex(items, 'missing')).toBe(0);
    expect(initialFocusIndex([])).toBe(-1);
  });
});
