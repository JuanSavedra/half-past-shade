import { describe, it, expect } from 'vitest';
import {
  DEFAULT_BINDINGS,
  assignBinding,
  clearBinding,
  applyBindingOverrides,
  toBindingOverrides,
  findConflicts,
} from '../src/input/bindings.js';
import { keyEventToBinding, detectGamepadCapture } from '../src/input/capture.js';
const key = (code) => ({ device: 'keyboard', code });
describe('control remapping safety', () => {
  it('does not let new hint defaults steal controls from existing saved actions', () => {
    const bindings = applyBindingOverrides({ restart: [key('KeyH'), { device: 'gamepad', button: 3 }] });
    expect(bindings.restart).toEqual([key('KeyH'), { device: 'gamepad', button: 3 }]);
    expect(bindings.hint).toEqual([]);
  });
  it('swaps conflicting keys without mutating defaults or losing unrelated bindings', () => {
    const result = assignBinding(DEFAULT_BINDINGS, 'interact', 'keyboard', 0, key('KeyA'));
    expect(result.ok).toBe(true);
    expect(result.bindings.interact.filter((b) => b.device === 'keyboard')).toEqual([key('KeyA')]);
    expect(result.bindings.interact.filter((b) => b.device === 'gamepad')).toEqual(
      DEFAULT_BINDINGS.interact.filter((b) => b.device === 'gamepad'),
    );
    expect(result.bindings.moveLeft.filter((b) => b.device === 'keyboard')).toEqual([key('KeyE'), key('ArrowLeft')]);
    expect(DEFAULT_BINDINGS.moveLeft[0]).toEqual(key('KeyA'));
    expect(findConflicts(result.bindings)).toEqual([]);
    expect(applyBindingOverrides(toBindingOverrides(result.bindings))).toEqual(result.bindings);
  });
  it('keeps Escape and F1 available and refuses reserved, blocked and invalid assignments', () => {
    for (const code of ['Escape', 'F1', 'Tab', 'ControlLeft'])
      expect(assignBinding(DEFAULT_BINDINGS, 'interact', 'keyboard', 0, key(code)).ok).toBe(false);
    expect(clearBinding(DEFAULT_BINDINGS, 'pause', 'keyboard', 0).ok).toBe(false);
    expect(assignBinding(DEFAULT_BINDINGS, 'pause', 'keyboard', 0, key('KeyK')).ok).toBe(false);
    const loaded = applyBindingOverrides({ pause: [], debug: [key('KeyZ')], interact: [key('Escape'), key('F1')] });
    expect(loaded.pause).toContainEqual(key('Escape'));
    expect(loaded.debug).toEqual(DEFAULT_BINDINGS.debug);
  });
  it('allows independent advance and rewind remaps and sanitizes inherited conflicts', () => {
    const loaded = applyBindingOverrides({
      moveUp: [key('KeyK')],
      interact: [key('KeyK')],
      timeRewind: [key('ShiftRight')],
    });
    expect(findConflicts(loaded)).toEqual([]);
    expect(loaded.timeRewind).toEqual([key('ShiftRight')]);
    expect(
      assignBinding(DEFAULT_BINDINGS, 'interact', 'keyboard', 1, key('KeyK')).bindings.interact.filter(
        (b) => b.device === 'keyboard',
      ),
    ).toHaveLength(2);
  });
  it('captures physical presses once and requires a gamepad threshold crossing', () => {
    expect(keyEventToBinding({ code: 'KeyK', repeat: true })).toBe(null);
    expect(keyEventToBinding({ code: 'KeyK' })).toEqual(key('KeyK'));
    expect(detectGamepadCapture(null, { buttons: [1], axes: [] })).toBe(null);
    expect(detectGamepadCapture({ buttons: [0], axes: [0] }, { buttons: [1], axes: [1] })).toEqual({
      device: 'gamepad',
      button: 0,
    });
  });
});
