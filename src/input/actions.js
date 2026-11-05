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
 * @typedef {{ timeLatched: -1 | 0 | 1 }} ActionMemory
 */

/** @type {ReadonlySet<string>} */
const NO_KEYS = new Set();

/** @returns {ActionMemory} */
export function createActionMemory() {
  return { timeLatched: 0 };
}

/**
 * @param {ActionMemory} memory
 * @returns {ActionMemory}
 */
export function clearActionLatch(memory) {
  return { ...memory, timeLatched: 0 };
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
  /** @type {-1 | 0 | 1} */
  let timeLatched = 0;
  if (toggle && !rawState.focusLost) {
    timeLatched = prev.timeLatched;
    const advancePressed = wasPressed('timeAdvance');
    const rewindPressed = wasPressed('timeRewind');
    if (advancePressed && rewindPressed) timeLatched = 0;
    else if (advancePressed) timeLatched = timeLatched === 1 ? 0 : 1;
    else if (rewindPressed) timeLatched = timeLatched === -1 ? 0 : -1;
  }

  /** @type {-1 | 0 | 1} */
  const timeDirection = toggle
    ? timeLatched
    : /** @type {-1 | 0 | 1} */ (Number(isDown('timeAdvance')) - Number(isDown('timeRewind')));
  const move = {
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
