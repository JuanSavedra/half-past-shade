import { describe, expect, it } from 'vitest';
import { resolveActions } from '../src/input/actions.js';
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

  it('releases both Shift keys when one keyup is lost while both were held', () => {
    const keyboard = createKeyboardState();
    keyboard.press('ShiftLeft');
    keyboard.press('ShiftRight');
    // The browser drops the ShiftLeft keyup and reports only ShiftRight, with Shift no longer down.
    keyboard.release('ShiftRight');
    keyboard.syncModifiers((modifier) => modifier !== 'Shift');
    const snapshot = keyboard.snapshot();
    expect(snapshot.keys.down.size).toBe(0);
    expect(resolveActions(snapshot).timeDirection).toBe(0);
  });
  it('does not stall time after both Shift keys are released together', () => {
    const keyboard = createKeyboardState();
    let memory;
    const step = () => {
      const intent = resolveActions(keyboard.snapshot(), undefined, undefined, memory);
      memory = intent.memory;
      return intent.timeDirection;
    };
    keyboard.press('ShiftLeft');
    step();
    keyboard.press('ShiftRight');
    step();
    keyboard.release('ShiftRight');
    keyboard.syncModifiers(() => false);
    for (let frame = 0; frame < 3; frame++) expect(step()).toBe(0);
  });
  it('keeps held modifier codes while the event still reports that modifier down', () => {
    const keyboard = createKeyboardState();
    keyboard.press('ShiftLeft');
    keyboard.press('ControlLeft');
    keyboard.press('KeyW');
    keyboard.syncModifiers((modifier) => modifier === 'Shift');
    expect([...keyboard.snapshot().keys.down].sort()).toEqual(['KeyW', 'ShiftLeft']);
  });
});
