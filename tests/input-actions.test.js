import { describe, expect, it } from 'vitest';
import { clearActionLatch, createActionMemory, resolveActions } from '../src/input/actions.js';
import { boundKeyCodes, createBindings, DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS } from '../src/input/bindings.js';

function raw({ down = [], pressed = [], focusLost = false } = {}) {
  return { keys: { down: new Set(down), pressed: new Set(pressed) }, focusLost };
}

const TOGGLE = { shiftMode: 'toggle' };

describe('input action bindings', () => {
  it('opens hints only on a fresh H press and supports a remapped keyboard shortcut', () => {
    expect(resolveActions(raw({ down: ['KeyH'], pressed: ['KeyH'] })).hint).toBe(true);
    expect(resolveActions(raw({ down: ['KeyH'] })).hint).toBe(false);
    const bindings = createBindings({ hint: [{ device: 'keyboard', code: 'KeyQ' }] });
    expect(resolveActions(raw({ pressed: ['KeyH'] }), bindings).hint).toBe(false);
    expect(resolveActions(raw({ pressed: ['KeyQ'] }), bindings).hint).toBe(true);
  });

  it('opens hints from the controller north button only on a fresh press', () => {
    const gamepad = {
      buttonsDown: new Set([3]),
      pressedButtons: new Set([3]),
      axesDown: new Set(),
      pressedAxes: new Set(),
      axes: [],
    };
    expect(resolveActions({ ...raw(), gamepad }).hint).toBe(true);
    expect(resolveActions({ ...raw(), gamepad: { ...gamepad, pressedButtons: new Set() } }).hint).toBe(false);
    const bindings = createBindings({ hint: [{ device: 'gamepad', button: 2 }] });
    expect(resolveActions({ ...raw(), gamepad }, bindings).hint).toBe(false);
    expect(resolveActions({ ...raw(), gamepad: { ...gamepad, pressedButtons: new Set([2]) } }, bindings).hint).toBe(
      true,
    );
  });
  it.each([
    [['KeyW'], { x: 0, y: -1 }],
    [['ArrowUp'], { x: 0, y: -1 }],
    [['KeyS'], { x: 0, y: 1 }],
    [['ArrowDown'], { x: 0, y: 1 }],
    [['KeyA'], { x: -1, y: 0 }],
    [['ArrowLeft'], { x: -1, y: 0 }],
    [['KeyD'], { x: 1, y: 0 }],
    [['ArrowRight'], { x: 1, y: 0 }],
    [['KeyW', 'KeyD'], { x: 1, y: -1 }],
  ])('resolves WASD and arrow keys to screen-space move intent (%j)', (down, move) => {
    expect(resolveActions(raw({ down })).move).toEqual(move);
  });

  it('does not double movement for equivalent keys and cancels opposed keys', () => {
    expect(resolveActions(raw({ down: ['KeyW', 'ArrowUp'] })).move).toEqual({ x: 0, y: -1 });
    expect(resolveActions(raw({ down: ['KeyW', 'KeyS', 'KeyA', 'KeyD'] })).move).toEqual({ x: 0, y: 0 });
  });

  it('keeps time frozen and movement free without either Shift', () => {
    const actions = resolveActions(raw({ down: ['KeyA'] }));
    expect(actions.timeDirection).toBe(0);
    expect(actions.move).toEqual({ x: -1, y: 0 });
  });
});

describe('independent movement and time controls', () => {
  it.each([
    ['ShiftRight', -1],
    ['ShiftLeft', 1],
  ])('changes time with %s alone in direction %s', (code, direction) => {
    const actions = resolveActions(raw({ down: [code] }));
    expect(actions.timeDirection).toBe(direction);
    expect(actions.move).toEqual({ x: 0, y: 0 });
  });

  it.each(['ShiftRight', 'ShiftLeft'])('preserves every movement direction while holding %s', (shift) => {
    for (const codes of [
      ['KeyW'],
      ['KeyA'],
      ['KeyS'],
      ['KeyD'],
      ['ArrowUp'],
      ['ArrowLeft'],
      ['ArrowDown'],
      ['ArrowRight'],
      ['KeyW', 'KeyD'],
    ]) {
      const actions = resolveActions(raw({ down: [shift, ...codes] }));
      expect(actions.timeDirection).toBe(shift === 'ShiftRight' ? -1 : 1);
      expect(actions.move).toEqual(resolveActions(raw({ down: codes })).move);
    }
  });

  it('keeps a simultaneous press neutral until release instead of activating the remaining Shift', () => {
    const both = resolveActions(raw({ down: ['ShiftRight', 'ShiftLeft', 'KeyD'] }));
    expect(both.timeDirection).toBe(0);
    expect(both.move).toEqual({ x: 1, y: 0 });
    expect(
      resolveActions(raw({ down: ['ShiftRight'] }), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, both.memory).timeDirection,
    ).toBe(0);
    expect(
      resolveActions(raw({ down: ['ShiftLeft'] }), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, both.memory).timeDirection,
    ).toBe(0);
    expect(resolveActions(raw(), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, both.memory).timeDirection).toBe(0);
  });

  it.each(['hold', 'toggle'])('keeps the first held direction exclusive in %s mode in either order', (shiftMode) => {
    for (const [first, second, direction] of [
      ['ShiftLeft', 'ShiftRight', 1],
      ['ShiftRight', 'ShiftLeft', -1],
    ]) {
      const prefs = { shiftMode };
      const firstPress = resolveActions(raw({ down: [first], pressed: [first] }), DEFAULT_BINDINGS, prefs);
      const overlap = resolveActions(
        raw({ down: [first, second, 'KeyD'], pressed: [second] }),
        DEFAULT_BINDINGS,
        prefs,
        firstPress.memory,
      );
      expect(overlap.timeDirection).toBe(direction);
      expect(overlap.move).toEqual({ x: 1, y: 0 });
      const repeated = resolveActions(
        raw({ down: [first, second], pressed: [second] }),
        DEFAULT_BINDINGS,
        prefs,
        overlap.memory,
      );
      expect(repeated.timeDirection).toBe(direction);
      const remaining = resolveActions(raw({ down: [second] }), DEFAULT_BINDINGS, prefs, repeated.memory);
      expect(remaining.timeDirection).toBe(shiftMode === 'toggle' ? direction : 0);
      const neutral = resolveActions(raw(), DEFAULT_BINDINGS, prefs, remaining.memory);
      const fresh = resolveActions(raw({ down: [second], pressed: [second] }), DEFAULT_BINDINGS, prefs, neutral.memory);
      expect(fresh.timeDirection).toBe(-direction);
    }
  });

  it('applies the exclusion to remapped directions and resets it with the input latch', () => {
    const bindings = createBindings({
      timeAdvance: [{ device: 'keyboard', code: 'Space' }],
      timeRewind: [{ device: 'keyboard', code: 'KeyQ' }],
    });
    const advance = resolveActions(raw({ down: ['Space'] }), bindings);
    const both = resolveActions(raw({ down: ['Space', 'KeyQ'] }), bindings, DEFAULT_INPUT_PREFS, advance.memory);
    expect(both.timeDirection).toBe(1);
    const remaining = resolveActions(raw({ down: ['KeyQ'] }), bindings, DEFAULT_INPUT_PREFS, both.memory);
    expect(remaining.timeDirection).toBe(0);
    const reset = clearActionLatch(remaining.memory);
    expect(reset).toEqual(createActionMemory());
    expect(resolveActions(raw({ down: ['KeyQ'] }), bindings, DEFAULT_INPUT_PREFS, reset).timeDirection).toBe(-1);
  });

  it.each(['hold', 'toggle'])('accepts a genuine release/repress between frames in %s mode', (shiftMode) => {
    const prefs = { shiftMode };
    for (const [first, second, direction] of [
      ['ShiftLeft', 'ShiftRight', 1],
      ['ShiftRight', 'ShiftLeft', -1],
    ]) {
      const owner = resolveActions(raw({ down: [first], pressed: [first] }), DEFAULT_BINDINGS, prefs);
      const overlap = resolveActions(
        raw({ down: [first, second], pressed: [second] }),
        DEFAULT_BINDINGS,
        prefs,
        owner.memory,
      );
      expect(overlap.timeDirection).toBe(direction);
      const held = resolveActions(raw({ down: [second] }), DEFAULT_BINDINGS, prefs, overlap.memory);
      expect(held.timeDirection).toBe(shiftMode === 'hold' ? 0 : direction);
      const repressed = resolveActions(
        raw({ down: [second], pressed: [second] }),
        DEFAULT_BINDINGS,
        prefs,
        held.memory,
      );
      expect(repressed.timeDirection).toBe(-direction);
    }
  });
});

describe('input edge actions', () => {
  it('fires restart, debug, interact and pause only on a fresh press', () => {
    const held = ['KeyR', 'F1', 'KeyE', 'KeyP'];
    const fresh = resolveActions(raw({ down: held, pressed: held }));
    expect(fresh).toMatchObject({ restart: true, debug: true, interact: true, pause: true });
    const stillHeld = resolveActions(raw({ down: held }));
    expect(stillHeld).toMatchObject({ restart: false, debug: false, interact: false, pause: false });
  });

  it.each(['Escape', 'KeyP'])('maps both Escape and P to pause (%s)', (code) => {
    expect(resolveActions(raw({ down: [code], pressed: [code] })).pause).toBe(true);
  });

  it('fires restart even while time mode is active', () => {
    const actions = resolveActions(raw({ down: ['ShiftRight', 'KeyR'], pressed: ['KeyR'] }));
    expect(actions.restart).toBe(true);
    expect(actions.timeDirection).toBe(-1);
  });
});

describe('input hold and toggle modes', () => {
  it('defaults to hold mode', () => {
    expect(DEFAULT_INPUT_PREFS.shiftMode).toBe('hold');
    const pressed = resolveActions(raw({ down: ['ShiftRight'], pressed: ['ShiftRight'] }));
    expect(pressed.timeDirection).toBe(-1);
    expect(resolveActions(raw(), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, pressed.memory).timeDirection).toBe(0);
  });

  it.each([
    ['ShiftRight', -1],
    ['ShiftLeft', 1],
  ])('toggle mode latches %s without blocking movement', (code, direction) => {
    const latched = resolveActions(raw({ down: [code], pressed: [code] }), DEFAULT_BINDINGS, TOGGLE);
    expect(latched.timeDirection).toBe(direction);
    const released = resolveActions(raw({ down: ['KeyA'] }), DEFAULT_BINDINGS, TOGGLE, latched.memory);
    expect(released.timeDirection).toBe(direction);
    expect(released.move).toEqual({ x: -1, y: 0 });
  });

  it('toggle mode switches direction on the opposite Shift and cancels simultaneous presses', () => {
    const rewind = resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE);
    const advance = resolveActions(raw({ pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE, rewind.memory);
    expect(advance.timeDirection).toBe(1);
    const both = resolveActions(
      raw({ pressed: ['ShiftRight', 'ShiftLeft'] }),
      DEFAULT_BINDINGS,
      TOGGLE,
      advance.memory,
    );
    expect(both.timeDirection).toBe(0);
  });

  it('toggle mode releases the latch on the next press', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE);
    const unlatched = resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE, latched.memory);
    expect(unlatched.timeDirection).toBe(0);
    expect(resolveActions(raw({ down: ['KeyD'] }), DEFAULT_BINDINGS, TOGGLE, unlatched.memory).move).toEqual({
      x: 1,
      y: 0,
    });
  });

  it('toggle mode clears the latch on focus loss', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE);
    const afterBlur = resolveActions(raw({ focusLost: true }), DEFAULT_BINDINGS, TOGGLE, latched.memory);
    expect(afterBlur.timeDirection).toBe(0);
    expect(afterBlur.memory.timeLatched).toBe(0);
  });

  it('clearActionLatch stops latched time', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE);
    const cleared = clearActionLatch(latched.memory);
    expect(cleared).toEqual(createActionMemory());
    expect(latched.memory.timeLatched).toBe(-1);
    expect(resolveActions(raw(), DEFAULT_BINDINGS, TOGGLE, cleared).timeDirection).toBe(0);
  });

  it('switching from toggle to hold drops the latch', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE);
    const hold = resolveActions(raw(), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, latched.memory);
    expect(hold.timeDirection).toBe(0);
    expect(hold.memory.timeLatched).toBe(0);
  });
});

describe('input binding maps', () => {
  it('player overrides replace an action default bindings', () => {
    const bindings = createBindings({
      timeAdvance: [{ device: 'keyboard', code: 'Space' }],
      timeRewind: [{ device: 'keyboard', code: 'KeyQ' }],
    });
    expect(resolveActions(raw({ down: ['Space'] }), bindings).timeDirection).toBe(1);
    expect(resolveActions(raw({ down: ['KeyQ'] }), bindings).timeDirection).toBe(-1);
    expect(resolveActions(raw({ down: ['ShiftRight'] }), bindings).timeDirection).toBe(0);
    expect(resolveActions(raw({ down: ['ShiftLeft'] }), bindings).timeDirection).toBe(0);
    expect(bindings.moveUp).toEqual(DEFAULT_BINDINGS.moveUp);
  });

  it('ignores unknown actions and malformed bindings without throwing', () => {
    const malformed = [
      null,
      'KeyQ',
      { device: 'mouse', code: 'KeyQ' },
      { device: 'keyboard' },
      { device: 'keyboard', code: 7 },
      { device: 'gamepad', button: -1 },
      { device: 'gamepad', button: 1.5 },
      { device: 'gamepad', axis: 0, direction: 0 },
      { device: 'gamepad', axis: -1, direction: 1 },
    ];
    const valid = [
      { device: 'keyboard', code: 'KeyQ' },
      { device: 'gamepad', button: 0 },
      { device: 'gamepad', axis: 1, direction: -1 },
    ];
    let bindings;
    expect(() => {
      bindings = createBindings({ interact: [...malformed, ...valid], restart: [null], jump: [valid[0]] });
    }).not.toThrow();
    expect(bindings.interact).toEqual(valid);
    expect(bindings.restart).toEqual([]);
    expect(bindings).not.toHaveProperty('jump');
    expect(() => createBindings(null)).not.toThrow();
  });

  it('does not mutate default bindings or inputs', () => {
    const defaults = structuredClone(DEFAULT_BINDINGS);
    const overrides = { interact: [{ device: 'keyboard', code: 'KeyF' }] };
    const overridesCopy = structuredClone(overrides);
    const bindings = createBindings(overrides);
    expect(DEFAULT_BINDINGS).toEqual(defaults);
    expect(overrides).toEqual(overridesCopy);
    expect(Object.isFrozen(bindings)).toBe(true);
    expect(Object.isFrozen(bindings.interact)).toBe(true);
    expect(Object.isFrozen(DEFAULT_BINDINGS.moveUp[0])).toBe(true);

    const state = raw({ down: ['ShiftRight', 'KeyA'], pressed: ['ShiftRight'] });
    const memory = { timeLatched: 0 };
    resolveActions(state, bindings, TOGGLE, memory);
    expect(memory).toEqual({ timeLatched: 0 });
    expect([...state.keys.down]).toEqual(['ShiftRight', 'KeyA']);
    expect([...state.keys.pressed]).toEqual(['ShiftRight']);
  });

  it('ignores gamepad bindings when no gamepad state is present', () => {
    const bindings = createBindings({
      timeAdvance: [{ device: 'gamepad', button: 0 }],
      moveRight: [{ device: 'gamepad', axis: 0, direction: 1 }],
    });
    const actions = resolveActions(raw({ down: ['ShiftLeft', 'KeyD'] }), bindings);
    expect(actions.timeDirection).toBe(0);
    expect(actions.move).toEqual({ x: 0, y: 0 });
  });

  it('lists every bound keyboard code for the keyboard whitelist', () => {
    const codes = boundKeyCodes(DEFAULT_BINDINGS);
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      expect(codes).toContain(code);
    }
    for (const code of ['ShiftRight', 'ShiftLeft', 'KeyE', 'KeyR', 'Escape', 'KeyP', 'F1'])
      expect(codes).toContain(code);
    expect(boundKeyCodes(createBindings({ interact: [{ device: 'gamepad', button: 0 }] }))).not.toContain('KeyE');
  });
});

describe('input determinism', () => {
  it('returns equal actions for equal inputs', () => {
    const args = () => [
      raw({ down: ['ShiftRight', 'KeyA'], pressed: ['KeyR'] }),
      DEFAULT_BINDINGS,
      TOGGLE,
      { timeLatched: 1 },
    ];
    expect(resolveActions(...args())).toEqual(resolveActions(...args()));
  });
});
