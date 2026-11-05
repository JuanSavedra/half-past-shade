// @ts-check
import { DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS } from './bindings.js';

/** @import { Intent } from '../types.js' */
/** @import { BindingAction, BindingMap, InputPrefs } from './bindings.js' */

/**
 * @typedef {object} RawInputState
 * @property {{ down: ReadonlySet<string>, pressed?: ReadonlySet<string> }} keys
 *   down: codes currently held; pressed: codes with a non-repeat keydown since the previous snapshot.
 * @property {boolean} [focusLost] Window blur or hidden tab since the previous snapshot.
 * @property {null} [gamepad] Reserved for gamepad state; gamepad bindings are ignored while absent.
 * @typedef {{ timeLatched: boolean }} ActionMemory
 */

/** @type {ReadonlySet<string>} */
const NO_KEYS = new Set();

/** @returns {ActionMemory} */
export function createActionMemory() {
  return { timeLatched: false };
}

/**
 * @param {ActionMemory} memory
 * @returns {ActionMemory}
 */
export function clearActionLatch(memory) {
  return { ...memory, timeLatched: false };
}

/**
 * Resolves raw device state into game intent. Pure: equal inputs give equal outputs.
 * `memory` is internal state to pass back as `prev` on the next frame.
 * @param {RawInputState} rawState
 * @param {BindingMap} [bindings]
 * @param {Readonly<InputPrefs>} [prefs]
 * @param {ActionMemory} [prev]
 * @returns {Intent & { memory: ActionMemory }}
 */
export function resolveActions(
  rawState,
  bindings = DEFAULT_BINDINGS,
  prefs = DEFAULT_INPUT_PREFS,
  prev = createActionMemory(),
) {
  const down = rawState.keys.down;
  const pressed = rawState.keys.pressed ?? NO_KEYS;

  /**
   * @param {BindingAction} action
   * @param {ReadonlySet<string>} codes
   */
  const matches = (action, codes) =>
    (bindings[action] ?? []).some((binding) => binding.device === 'keyboard' && codes.has(binding.code));
  /** @param {BindingAction} action */
  const isDown = (action) => matches(action, down);
  /** @param {BindingAction} action */
  const wasPressed = (action) => matches(action, pressed);

  const toggle = prefs.shiftMode === 'toggle';
  let timeLatched = false;
  if (toggle) {
    timeLatched = rawState.focusLost ? false : prev.timeLatched;
    if (wasPressed('timeMode')) timeLatched = !timeLatched;
  }

  const timeActive = toggle ? timeLatched : isDown('timeMode');
  /** @type {-1 | 0 | 1} */
  const timeDirection = !timeActive ? 0 : isDown('timeRewind') ? -1 : 1;
  const move = timeActive
    ? { x: 0, y: 0 }
    : {
        x: Number(isDown('moveRight')) - Number(isDown('moveLeft')) || 0,
        y: Number(isDown('moveDown')) - Number(isDown('moveUp')) || 0,
      };

  return {
    move,
    timeDirection,
    interact: wasPressed('interact'),
    restart: wasPressed('restart'),
    pause: wasPressed('pause'),
    debug: wasPressed('debug'),
    memory: { timeLatched },
  };
}
