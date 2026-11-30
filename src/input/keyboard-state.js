// @ts-check
/**
 * Physical key codes of each modifier, keyed by its `KeyboardEvent.getModifierState` name. Browsers can drop the
 * keyup of one side when both sides of a modifier are held together (both Shift keys on Windows, for example), so a
 * held modifier code is also released whenever a key event reports that modifier as up.
 */
export const MODIFIER_CODES = {
  Shift: ['ShiftLeft', 'ShiftRight'],
  Control: ['ControlLeft', 'ControlRight'],
  Alt: ['AltLeft', 'AltRight'],
  Meta: ['MetaLeft', 'MetaRight'],
};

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
    /**
     * Releases every held code of a modifier the event reports as up. A modifier still reported down keeps its codes,
     * since the event cannot tell which side is held.
     * @param {(modifier: string) => boolean} isModifierDown
     */
    syncModifiers(isModifierDown) {
      for (const [modifier, codes] of Object.entries(MODIFIER_CODES)) {
        if (isModifierDown(modifier)) continue;
        for (const code of codes) down.delete(code);
      }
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
