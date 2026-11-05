import { describe, expect, it } from 'vitest';
import { clearActionLatch, createActionMemory, resolveActions } from '../src/input/actions.js';
import { boundKeyCodes, createBindings, DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS } from '../src/input/bindings.js';

function raw({ down = [], pressed = [], focusLost = false } = {}) {
  return { keys: { down: new Set(down), pressed: new Set(pressed) }, focusLost };
}

const TOGGLE = { shiftMode: 'toggle' };

describe('input action bindings', () => {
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

  it('keeps time frozen and movement free without left Shift', () => {
    const actions = resolveActions(raw({ down: ['KeyA'] }));
    expect(actions.timeDirection).toBe(0);
    expect(actions.move).toEqual({ x: -1, y: 0 });
  });

  it('does not treat right Shift as a time or freeze binding', () => {
    const actions = resolveActions(raw({ down: ['ShiftRight', 'KeyD'], pressed: ['ShiftRight'] }));
    expect(actions.timeDirection).toBe(0);
    expect(actions.move.x).toBe(1);
    expect(resolveActions(raw({ pressed: ['ShiftRight'] }), DEFAULT_BINDINGS, TOGGLE).timeDirection).toBe(0);
  });
});

describe('input time mode and rewind', () => {
  it('advances time with left Shift alone and zeroes movement', () => {
    const actions = resolveActions(raw({ down: ['ShiftLeft'] }));
    expect(actions.timeDirection).toBe(1);
    expect(actions.move).toEqual({ x: 0, y: 0 });
  });

  it.each(['KeyA', 'ArrowLeft'])('rewinds with left Shift plus A or left arrow (%s)', (code) => {
    const actions = resolveActions(raw({ down: ['ShiftLeft', code] }));
    expect(actions.timeDirection).toBe(-1);
    expect(actions.move).toEqual({ x: 0, y: 0 });
  });

  it('gives rewind priority over D or right arrow while in time mode', () => {
    expect(resolveActions(raw({ down: ['ShiftLeft', 'KeyA', 'KeyD'] })).timeDirection).toBe(-1);
    expect(resolveActions(raw({ down: ['ShiftLeft', 'ArrowLeft', 'ArrowRight'] })).timeDirection).toBe(-1);
  });

  it.each(['KeyW', 'KeyS', 'KeyD', 'ArrowRight'])(
    'keeps advancing with left Shift plus W, S, D or right arrow (%s)',
    (code) => {
      const actions = resolveActions(raw({ down: ['ShiftLeft', code] }));
      expect(actions.timeDirection).toBe(1);
      expect(actions.move).toEqual({ x: 0, y: 0 });
    },
  );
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
    const actions = resolveActions(raw({ down: ['ShiftLeft', 'KeyR'], pressed: ['KeyR'] }));
    expect(actions.restart).toBe(true);
    expect(actions.timeDirection).toBe(1);
  });
});

describe('input hold and toggle modes', () => {
  it('defaults to hold mode', () => {
    expect(DEFAULT_INPUT_PREFS.shiftMode).toBe('hold');
    const pressed = resolveActions(raw({ down: ['ShiftLeft'], pressed: ['ShiftLeft'] }));
    expect(pressed.timeDirection).toBe(1);
    expect(resolveActions(raw(), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, pressed.memory).timeDirection).toBe(0);
  });

  it('toggle mode latches time on press and keeps it without holding Shift', () => {
    const latched = resolveActions(raw({ down: ['ShiftLeft'], pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE);
    expect(latched.timeDirection).toBe(1);
    const released = resolveActions(raw(), DEFAULT_BINDINGS, TOGGLE, latched.memory);
    expect(released.timeDirection).toBe(1);
    expect(released.move).toEqual({ x: 0, y: 0 });
    expect(resolveActions(raw({ down: ['KeyA'] }), DEFAULT_BINDINGS, TOGGLE, released.memory).timeDirection).toBe(-1);
  });

  it('toggle mode releases the latch on the next press', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE);
    const unlatched = resolveActions(raw({ pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE, latched.memory);
    expect(unlatched.timeDirection).toBe(0);
    expect(resolveActions(raw({ down: ['KeyD'] }), DEFAULT_BINDINGS, TOGGLE, unlatched.memory).move).toEqual({
      x: 1,
      y: 0,
    });
  });

  it('toggle mode clears the latch on focus loss', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE);
    const afterBlur = resolveActions(raw({ focusLost: true }), DEFAULT_BINDINGS, TOGGLE, latched.memory);
    expect(afterBlur.timeDirection).toBe(0);
    expect(afterBlur.memory.timeLatched).toBe(false);
  });

  it('clearActionLatch stops latched time', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE);
    const cleared = clearActionLatch(latched.memory);
    expect(cleared).toEqual(createActionMemory());
    expect(latched.memory.timeLatched).toBe(true);
    expect(resolveActions(raw(), DEFAULT_BINDINGS, TOGGLE, cleared).timeDirection).toBe(0);
  });

  it('switching from toggle to hold drops the latch', () => {
    const latched = resolveActions(raw({ pressed: ['ShiftLeft'] }), DEFAULT_BINDINGS, TOGGLE);
    const hold = resolveActions(raw(), DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS, latched.memory);
    expect(hold.timeDirection).toBe(0);
    expect(hold.memory.timeLatched).toBe(false);
  });
});

describe('input binding maps', () => {
  it('player overrides replace an action default bindings', () => {
    const bindings = createBindings({ timeMode: [{ device: 'keyboard', code: 'Space' }] });
    expect(resolveActions(raw({ down: ['Space'] }), bindings).timeDirection).toBe(1);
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

    const state = raw({ down: ['ShiftLeft', 'KeyA'], pressed: ['ShiftLeft'] });
    const memory = { timeLatched: false };
    resolveActions(state, bindings, TOGGLE, memory);
    expect(memory).toEqual({ timeLatched: false });
    expect([...state.keys.down]).toEqual(['ShiftLeft', 'KeyA']);
    expect([...state.keys.pressed]).toEqual(['ShiftLeft']);
  });

  it('ignores gamepad bindings when no gamepad state is present', () => {
    const bindings = createBindings({
      timeMode: [{ device: 'gamepad', button: 0 }],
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
    for (const code of ['ShiftLeft', 'KeyE', 'KeyR', 'Escape', 'KeyP', 'F1']) expect(codes).toContain(code);
    expect(codes).not.toContain('ShiftRight');
    expect(boundKeyCodes(createBindings({ interact: [{ device: 'gamepad', button: 0 }] }))).not.toContain('KeyE');
  });
});

describe('input determinism', () => {
  it('returns equal actions for equal inputs', () => {
    const args = () => [
      raw({ down: ['ShiftLeft', 'KeyA'], pressed: ['KeyR'] }),
      DEFAULT_BINDINGS,
      TOGGLE,
      { timeLatched: true },
    ];
    expect(resolveActions(...args())).toEqual(resolveActions(...args()));
  });
});
