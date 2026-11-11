import { describe, it, expect } from 'vitest';
import { applyRadialDeadZone, selectActivePad, readGamepad } from '../src/input/gamepad-state.js';
import { createGamepadSource } from '../src/input/gamepad.js';
import { resolveActions } from '../src/input/actions.js';
import { applyBindingOverrides, DEFAULT_BINDINGS } from '../src/input/bindings.js';
import { createMenuMemory, resolveMenuActions } from '../src/input/menu-actions.js';
import { stepPlayer, createPlayer } from '../src/player/movement.js';
import { PLAYER } from '../src/config.js';
const pad = (buttons = {}, axes = [0, 0, 0, 0], id = 'pad') => ({
  id,
  index: 0,
  connected: true,
  mapping: 'standard',
  buttons: Array.from({ length: 17 }, (_, i) => ({ value: buttons[i] ?? 0, pressed: false })),
  axes,
});
function input(buttons = {}, axes = [0, 0], keys = []) {
  const initial = readGamepad(pad(), null);
  return {
    keys: { down: new Set(keys), pressed: new Set() },
    gamepad: readGamepad(pad(buttons, axes), initial.memory).state,
  };
}
describe('controller input', () => {
  it('applies radial dead zones, scales continuously, and keeps diagonal direction', () => {
    expect(applyRadialDeadZone(0.1, 0.1)).toEqual({ x: 0, y: 0 });
    expect(applyRadialDeadZone(0.575, 0).x).toBeCloseTo(0.5);
    const diagonal = applyRadialDeadZone(1, 1);
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1);
    expect(diagonal.x).toBe(diagonal.y);
    expect(applyRadialDeadZone(NaN, Infinity)).toEqual({ x: 0, y: 0 });
    expect(applyRadialDeadZone(1, 0, 0.2, 0.1).x).toBe(1);
  });
  it('selects standard controllers first and falls back to connected nonstandard controllers', () => {
    const other = { ...pad(), mapping: '', id: 'other' };
    expect(selectActivePad([null, { ...pad(), connected: false }, other, pad()]).mapping).toBe('standard');
    expect(selectActivePad([other])).toBe(other);
    expect(selectActivePad([null])).toBe(null);
  });
  it('primes new controllers and emits only fresh threshold edges without mutating input', () => {
    const held = pad({ 0: 0.5, 7: 0.49 }, [1, 0]);
    const before = JSON.stringify(held);
    const first = readGamepad(held, null);
    expect(first.state.pressedButtons.size).toBe(0);
    expect(first.state.buttonsDown.has(0)).toBe(true);
    expect(first.state.buttonsDown.has(7)).toBe(false);
    const release = readGamepad(pad(), first.memory);
    const press = readGamepad(held, release.memory);
    expect([...press.state.pressedButtons]).toEqual([0]);
    expect(press.state.pressedAxes.has('0:1')).toBe(true);
    expect(readGamepad(held, press.memory).state.pressedButtons.size).toBe(0);
    expect(readGamepad({ ...held, id: 'replacement' }, press.memory).state.pressedAxes.size).toBe(0);
    expect(JSON.stringify(held)).toBe(before);
    expect(first.memory.buttonsDown.has(0)).toBe(true);
  });
  it('moves with analog strength and preserves movement while controlling time', () => {
    const raw = input({ 7: 1 }, [0.575, 0]);
    expect(resolveActions(raw).move.x).toBeCloseTo(0.5);
    expect(resolveActions(raw).timeDirection).toBe(1);
    expect(resolveActions(input({ 15: 1 })).move.x).toBe(1);
    expect(resolveActions(input({}, [1, 0], ['KeyD'])).move.x).toBe(1);
    expect(stepPlayer(createPlayer(), { x: 0.5, y: 0, timeMode: false }, 1, []).x).toBeCloseTo(PLAYER.speed);
  });
  it('uses independent time controls, freezes both directions, and respects overrides', () => {
    for (const button of [5, 7]) expect(resolveActions(input({ [button]: 1 })).timeDirection).toBe(1);
    for (const button of [4, 6]) expect(resolveActions(input({ [button]: 1 })).timeDirection).toBe(-1);
    expect(resolveActions(input({ 6: 1, 7: 1 })).timeDirection).toBe(0);
    expect(resolveActions(input({ 7: 0.49 })).timeDirection).toBe(0);
    expect(resolveActions(input({ 7: 1 }, [-1, 0])).timeDirection).toBe(1);
    const bindings = applyBindingOverrides({ timeAdvance: [{ device: 'gamepad', button: 3 }] });
    expect(resolveActions(input({ 3: 1 }), bindings).timeDirection).toBe(1);
  });
  it('fires discrete actions once and clears toggle on disconnect', () => {
    const raw = input({ 0: 1, 8: 1, 9: 1, 7: 1 });
    const actions = resolveActions(raw, DEFAULT_BINDINGS, { shiftMode: 'toggle' });
    expect([actions.interact, actions.restart, actions.pause]).toEqual([true, true, true]);
    expect(actions.timeDirection).toBe(1);
    const held = readGamepad(pad({ 0: 1, 8: 1, 9: 1, 7: 1 }), {
      id: 'pad',
      buttonsDown: raw.gamepad.buttonsDown,
      axesDown: raw.gamepad.axesDown,
    }).state;
    expect(resolveActions({ ...raw, gamepad: held }).interact).toBe(false);
    expect(
      resolveActions(
        { ...raw, gamepad: null, focusLost: true },
        DEFAULT_BINDINGS,
        { shiftMode: 'toggle' },
        actions.memory,
      ).timeDirection,
    ).toBe(0);
  });
  it('keeps the first direction exclusive across controller and keyboard input', () => {
    let padMemory = readGamepad(pad(), null).memory;
    const sample = (buttons = {}, keys = []) => {
      const next = readGamepad(pad(buttons), padMemory);
      padMemory = next.memory;
      return { keys: { down: new Set(keys), pressed: new Set() }, gamepad: next.state };
    };
    const first = resolveActions(sample({}, ['ShiftLeft']));
    const overlap = resolveActions(sample({ 6: 1 }, ['ShiftLeft']), DEFAULT_BINDINGS, undefined, first.memory);
    expect(overlap.timeDirection).toBe(1);
    const remaining = resolveActions(sample({ 6: 1 }), DEFAULT_BINDINGS, undefined, overlap.memory);
    expect(remaining.timeDirection).toBe(0);
    const neutral = resolveActions(sample(), DEFAULT_BINDINGS, undefined, remaining.memory);
    expect(resolveActions(sample({ 6: 1 }), DEFAULT_BINDINGS, undefined, neutral.memory).timeDirection).toBe(-1);
    const trigger = resolveActions(sample({ 6: 1 }));
    const opposite = resolveActions(sample({ 6: 1, 7: 1 }), DEFAULT_BINDINGS, undefined, trigger.memory);
    expect(opposite.timeDirection).toBe(-1);
    expect(resolveActions(sample({ 7: 1 }), DEFAULT_BINDINGS, undefined, opposite.memory).timeDirection).toBe(0);
  });
});
describe('controller polling source', () => {
  function fakeBrowser(initialPads = []) {
    const listeners = new Map();
    const browser = {
      pads: initialPads,
      reads: 0,
      getGamepads: () => {
        browser.reads += 1;
        return browser.pads;
      },
      target: {
        addEventListener: (type, listener) => listeners.set(type, listener),
        removeEventListener: (type) => listeners.delete(type),
      },
      emit: (type) => listeners.get(type)?.(),
    };
    return browser;
  }

  it('reads no hardware until a controller connects, then reports its loss once', () => {
    const browser = fakeBrowser();
    const source = createGamepadSource(browser);
    const readsAtCreation = browser.reads;
    expect(source.snapshot()).toEqual({ state: null, disconnected: false });
    expect(browser.reads).toBe(readsAtCreation);

    browser.pads = [pad({ 0: 1 })];
    browser.emit('gamepadconnected');
    expect(source.snapshot().state?.buttonsDown.has(0)).toBe(true);

    browser.pads = [null];
    browser.emit('gamepaddisconnected');
    expect(source.snapshot()).toEqual({ state: null, disconnected: true });
    const readsAfterLoss = browser.reads;
    expect(source.snapshot()).toEqual({ state: null, disconnected: false });
    expect(browser.reads).toBe(readsAfterLoss);
  });

  it('reads a controller the browser already exposes when the source is created', () => {
    const browser = fakeBrowser([pad({}, [1, 0, 0, 0])]);
    const source = createGamepadSource(browser);
    expect(source.snapshot().state?.axesDown.has('0:1')).toBe(true);
    browser.pads = [];
    expect(source.snapshot().disconnected).toBe(true);
  });
});
describe('controller menu navigation', () => {
  it('is neutral without a controller and uses fixed confirm/back buttons', () => {
    expect(resolveMenuActions(null, createMenuMemory(), 1).intent).toEqual({
      vertical: 0,
      horizontal: 0,
      confirm: false,
      back: false,
    });
    const result = resolveMenuActions(input({ 0: 1, 1: 1 }).gamepad, createMenuMemory(), 0.01);
    expect(result.intent.confirm).toBe(true);
    expect(result.intent.back).toBe(true);
  });
  it('repeats after a delay, clamps long frames, and resets on reversal', () => {
    const down = input({ 13: 1, 15: 1 }).gamepad;
    const first = resolveMenuActions(down, createMenuMemory(), 0);
    expect(first.intent.vertical).toBe(1);
    expect(first.intent.horizontal).toBe(1);
    const waiting = resolveMenuActions(down, first.memory, 0.2);
    expect(waiting.intent.vertical).toBe(0);
    const repeated = resolveMenuActions(down, waiting.memory, 0.16);
    expect(repeated.intent.vertical).toBe(1);
    const long = resolveMenuActions(down, repeated.memory, 10);
    expect(long.intent.vertical).toBe(1);
    expect(resolveMenuActions(down, long.memory, 0).intent.vertical).toBe(0);
    const reverse = resolveMenuActions(input({ 12: 1 }).gamepad, long.memory, 0);
    expect(reverse.intent.vertical).toBe(-1);
    expect(reverse.memory.vertical.heldSeconds).toBe(0);
  });
});
