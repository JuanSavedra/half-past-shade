import { describe, expect, it } from 'vitest';
import { createKeyboardState } from '../src/input/keyboard-state.js';

describe('raw keyboard state', () => {
  it('reports one edge per press while holding the key across snapshots', () => {
    const keyboard = createKeyboardState();
    keyboard.press('KeyW');
    const first = keyboard.snapshot();
    expect([...first.keys.pressed]).toEqual(['KeyW']);
    keyboard.press('KeyW', true);
    expect([...keyboard.snapshot().keys.pressed]).toEqual([]);
    expect([...keyboard.snapshot().keys.down]).toEqual(['KeyW']);
    keyboard.release('KeyW');
    expect(keyboard.snapshot().keys.down.size).toBe(0);
    expect([...first.keys.down]).toEqual(['KeyW']);
  });
  it('keeps a cleared menu key released through repeats until a new press', () => {
    const keyboard = createKeyboardState();
    keyboard.press('KeyW');
    keyboard.clear();
    for (let i = 0; i < 3; i++) {
      keyboard.press('KeyW', true);
      const snapshot = keyboard.snapshot();
      expect(snapshot.keys.down.size).toBe(0);
      expect(snapshot.keys.pressed.size).toBe(0);
    }
    keyboard.release('KeyW');
    keyboard.press('KeyW');
    expect([...keyboard.snapshot().keys.pressed]).toEqual(['KeyW']);
  });
  it('clears pending actions and reports focus loss to exactly one snapshot', () => {
    const keyboard = createKeyboardState();
    keyboard.press('KeyE');
    keyboard.clear();
    expect(keyboard.snapshot()).toEqual({
      keys: { down: new Set(), pressed: new Set() },
      focusLost: true,
      gamepad: null,
    });
    expect(keyboard.snapshot().focusLost).toBe(false);
  });
});
