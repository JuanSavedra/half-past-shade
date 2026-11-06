// @ts-check
/** Raw key state, independent of event targets and browser listeners. */
export function createKeyboardState() {
  /** @type {Set<string>} */
  const down = new Set();
  /** @type {Set<string>} */
  const pressed = new Set();
  let focusLost = false;
  return {
    /** @param {string} code @param {boolean} [repeat] */
    press(code, repeat = false) {
      // A held key cleared during a screen change stays released until a genuinely new press.
      if (repeat && !down.has(code)) return;
      down.add(code);
      if (!repeat) pressed.add(code);
    },
    /** @param {string} code */
    release(code) {
      down.delete(code);
    },
    clear() {
      down.clear();
      pressed.clear();
      focusLost = true;
    },
    snapshot() {
      const state = { keys: { down: new Set(down), pressed: new Set(pressed) }, focusLost, gamepad: null };
      pressed.clear();
      focusLost = false;
      return state;
    },
  };
}
