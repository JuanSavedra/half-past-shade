import { boundKeyCodes } from './bindings.js';
import { createKeyboardState } from './keyboard-state.js';

/**
 * Raw keyboard source. Call snapshot() exactly once per frame.
 * @param {import('./bindings.js').BindingMap} bindings
 */
export function createKeyboard(bindings) {
  let gameCodes = boundKeyCodes(bindings);
  const state = createKeyboardState();
  const clear = state.clear;

  const editable = (target) => target?.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName);

  // Both Shift keys held together can lose one keyup (the browser reports only the last release), which left a time
  // key stuck down. Every key event re-reads the modifier state and releases a modifier the browser reports as up.
  const syncModifiers = (event) => {
    if (typeof event.getModifierState === 'function') state.syncModifiers((name) => event.getModifierState(name));
  };

  function keydown(event) {
    syncModifiers(event);
    if (editable(event.target)) return;
    if (!gameCodes.has(event.code)) return;
    event.preventDefault();
    state.press(event.code, event.repeat);
  }

  function keyup(event) {
    // Always release: focus may have moved into an editable field while the key was held.
    state.release(event.code);
    syncModifiers(event);
  }

  function visibilitychange() {
    if (document.hidden) clear();
  }

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', visibilitychange);

  return {
    setBindings(next) {
      gameCodes = boundKeyCodes(next);
      clear();
    },
    snapshot: state.snapshot,
    clear,
    dispose() {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', visibilitychange);
      clear();
    },
  };
}
