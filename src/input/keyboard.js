import { boundKeyCodes } from './bindings.js';

/**
 * Raw keyboard source. Call snapshot() exactly once per frame.
 * @param {import('./bindings.js').BindingMap} bindings
 */
export function createKeyboard(bindings) {
  const gameCodes = boundKeyCodes(bindings);
  const down = new Set();
  const pressed = new Set();
  let focusLost = false;

  function keydown(event) {
    if (!gameCodes.has(event.code)) return;
    event.preventDefault();
    down.add(event.code);
    if (!event.repeat) pressed.add(event.code);
  }

  function keyup(event) {
    down.delete(event.code);
  }

  function clear() {
    down.clear();
    pressed.clear();
    focusLost = true;
  }

  function visibilitychange() {
    if (document.hidden) clear();
  }

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', visibilitychange);

  return {
    snapshot() {
      const state = { keys: { down: new Set(down), pressed: new Set(pressed) }, focusLost, gamepad: null };
      pressed.clear();
      focusLost = false;
      return state;
    },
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
