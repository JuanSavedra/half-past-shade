// @ts-check

/**
 * @typedef {'moveUp'|'moveDown'|'moveLeft'|'moveRight'|'timeAdvance'|'timeRewind'|'interact'|'restart'|'pause'|'debug'} BindingAction
 * @typedef {{ device: 'keyboard', code: string }
 *         | { device: 'gamepad', button: number }
 *         | { device: 'gamepad', axis: number, direction: -1 | 1 }} Binding
 * @typedef {Readonly<Record<BindingAction, ReadonlyArray<Readonly<Binding>>>>} BindingMap
 * @typedef {{ shiftMode: 'hold' | 'toggle' }} InputPrefs
 */

/** @type {ReadonlyArray<BindingAction>} */
export const BINDING_ACTIONS = Object.freeze([
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'timeAdvance',
  'timeRewind',
  'interact',
  'restart',
  'pause',
  'debug',
]);

/** @type {Record<BindingAction, string[]>} */
const DEFAULT_KEY_CODES = {
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  timeAdvance: ['ShiftLeft'],
  timeRewind: ['ShiftRight'],
  interact: ['KeyE'],
  restart: ['KeyR'],
  pause: ['Escape', 'KeyP'],
  debug: ['F1'],
};

/**
 * @param {Record<BindingAction, ReadonlyArray<Binding>>} map
 * @returns {BindingMap}
 */
function freezeMap(map) {
  for (const action of BINDING_ACTIONS) {
    map[action] = Object.freeze(map[action].map((binding) => Object.freeze({ ...binding })));
  }
  return Object.freeze(map);
}

/** @type {BindingMap} */
export const DEFAULT_BINDINGS = freezeMap(
  /** @type {Record<BindingAction, Binding[]>} */ (
    Object.fromEntries(
      BINDING_ACTIONS.map((action) => [
        action,
        DEFAULT_KEY_CODES[action].map((code) => ({ device: 'keyboard', code })),
      ]),
    )
  ),
);

/** @type {Readonly<InputPrefs>} */
export const DEFAULT_INPUT_PREFS = Object.freeze({ shiftMode: 'hold' });

/** @param {unknown} value */
const isIndex = (value) => Number.isInteger(value) && /** @type {number} */ (value) >= 0;

/**
 * @param {unknown} candidate
 * @returns {Binding | null}
 */
function sanitizeBinding(candidate) {
  if (!candidate || typeof candidate !== 'object') return null;
  const binding = /** @type {Record<string, unknown>} */ (candidate);
  if (binding.device === 'keyboard') {
    return typeof binding.code === 'string' ? { device: 'keyboard', code: binding.code } : null;
  }
  if (binding.device === 'gamepad') {
    if (isIndex(binding.button)) return { device: 'gamepad', button: /** @type {number} */ (binding.button) };
    if (isIndex(binding.axis) && (binding.direction === -1 || binding.direction === 1)) {
      return { device: 'gamepad', axis: /** @type {number} */ (binding.axis), direction: binding.direction };
    }
  }
  return null;
}

/**
 * Builds a frozen binding map. Each array in `overrides` replaces that action's defaults;
 * unknown actions and malformed bindings are ignored so stale saved data cannot break input.
 * @param {Partial<Record<BindingAction, unknown[]>>} [overrides]
 * @returns {BindingMap}
 */
export function createBindings(overrides = {}) {
  const source = overrides && typeof overrides === 'object' ? overrides : {};
  /** @type {Record<BindingAction, Binding[]>} */
  const map = /** @type {Record<BindingAction, Binding[]>} */ ({});
  for (const action of BINDING_ACTIONS) {
    const override = Object.hasOwn(source, action) ? source[action] : undefined;
    map[action] = Array.isArray(override)
      ? override.map(sanitizeBinding).filter((binding) => binding !== null)
      : [...DEFAULT_BINDINGS[action]];
  }
  return freezeMap(map);
}

/**
 * @param {BindingMap} bindings
 * @returns {Set<string>} Every keyboard code bound to any action.
 */
export function boundKeyCodes(bindings) {
  const codes = new Set();
  for (const action of BINDING_ACTIONS) {
    for (const binding of bindings[action] ?? []) {
      if (binding.device === 'keyboard') codes.add(binding.code);
    }
  }
  return codes;
}
