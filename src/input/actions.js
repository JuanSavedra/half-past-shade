// @ts-check
import { DEFAULT_BINDINGS, DEFAULT_INPUT_PREFS } from './bindings.js';

/** @import { Intent } from '../types.js' */
/** @import { BindingAction, BindingMap, InputPrefs } from './bindings.js' */

/**
 * @typedef {object} RawInputState
 * @property {{ down: ReadonlySet<string>, pressed?: ReadonlySet<string> }} keys
 *   down: codes currently held; pressed: codes with a non-repeat keydown since the previous snapshot.
 * @property {boolean} [focusLost] Window blur or hidden tab since the previous snapshot.
 * @property {import('./gamepad-state.js').GamepadRawState | null} [gamepad]
 * @typedef {{ timeLatched: -1 | 0 | 1, timeOwner?: -1 | 0 | 1,
 *   blockedAdvance?: boolean, blockedRewind?: boolean }} ActionMemory
 */

/** @type {ReadonlySet<string>} */
const NO_KEYS = new Set();

/** @returns {ActionMemory} */
export function createActionMemory() {
  return { timeLatched: 0, timeOwner: 0, blockedAdvance: false, blockedRewind: false };
}

/**
 * @param {ActionMemory} memory
 * @returns {ActionMemory}
 */
export function clearActionLatch(memory) {
  return { ...memory, ...createActionMemory() };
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
  const isDown = (action) => matches(action, down) || padMatches(action, false);
  /** @param {BindingAction} action */
  const wasPressed = (action) => matches(action, pressed) || padMatches(action, true);
  /** @param {BindingAction} action @param {boolean} edge */
  function padMatches(action, edge) {
    const pad = rawState.gamepad;
    return Boolean(
      pad &&
      bindings[action].some(
        (binding) =>
          binding.device === 'gamepad' &&
          ('button' in binding
            ? (edge ? pad.pressedButtons : pad.buttonsDown).has(binding.button)
            : (edge ? pad.pressedAxes : pad.axesDown).has(`${binding.axis}:${binding.direction}`)),
      ),
    );
  }
  /** @param {BindingAction} action */
  function strength(action) {
    return Math.max(
      Number(matches(action, down)),
      ...bindings[action].map((binding) => {
        const pad = rawState.gamepad;
        if (!pad || binding.device !== 'gamepad') return 0;
        return 'button' in binding
          ? Number(pad.buttonsDown.has(binding.button))
          : Math.max(0, (pad.axes[binding.axis] ?? 0) * binding.direction);
      }),
    );
  }

  const toggle = prefs.shiftMode === 'toggle';
  const advanceDown = isDown('timeAdvance');
  const rewindDown = isDown('timeRewind');
  // Fresh edges also observe a release/repress that happens entirely between two frames.
  let blockedAdvance = Boolean(prev.blockedAdvance && advanceDown && !(wasPressed('timeAdvance') && !rewindDown));
  let blockedRewind = Boolean(prev.blockedRewind && rewindDown && !(wasPressed('timeRewind') && !advanceDown));
  let timeOwner = prev.timeOwner ?? 0;
  if ((timeOwner === 1 && !advanceDown) || (timeOwner === -1 && !rewindDown)) timeOwner = 0;
  if (timeOwner === 1 && rewindDown) blockedRewind = true;
  else if (timeOwner === -1 && advanceDown) blockedAdvance = true;
  if (timeOwner === 0) {
    const advance = advanceDown && !blockedAdvance;
    const rewind = rewindDown && !blockedRewind;
    if (advance && rewind) {
      // No established owner: simultaneous input stays neutral until released.
      blockedAdvance = true;
      blockedRewind = true;
    } else if (advance) timeOwner = 1;
    else if (rewind) timeOwner = -1;
  }
  if (rawState.focusLost) {
    timeOwner = 0;
    blockedAdvance = advanceDown;
    blockedRewind = rewindDown;
  }
  /** @type {-1 | 0 | 1} */
  let timeLatched = 0;
  if (toggle && !rawState.focusLost) {
    timeLatched = prev.timeLatched;
    const advancePressed = wasPressed('timeAdvance') && !blockedAdvance && timeOwner !== -1;
    const rewindPressed = wasPressed('timeRewind') && !blockedRewind && timeOwner !== 1;
    if (wasPressed('timeAdvance') && wasPressed('timeRewind') && timeOwner === 0) timeLatched = 0;
    else if (advancePressed) timeLatched = timeLatched === 1 ? 0 : 1;
    else if (rewindPressed) timeLatched = timeLatched === -1 ? 0 : -1;
  }

  /** @type {-1 | 0 | 1} */
  const timeDirection = toggle ? timeLatched : timeOwner;
  const move = {
    x: strength('moveRight') - strength('moveLeft') || 0,
    y: strength('moveDown') - strength('moveUp') || 0,
  };

  return {
    move,
    timeDirection,
    interact: wasPressed('interact'),
    restart: wasPressed('restart'),
    pause: wasPressed('pause'),
    hint: wasPressed('hint'),
    debug: wasPressed('debug'),
    memory: { timeLatched, timeOwner, blockedAdvance, blockedRewind },
  };
}
