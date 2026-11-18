// @ts-check

/**
 * @typedef {'moveUp'|'moveDown'|'moveLeft'|'moveRight'|'timeAdvance'|'timeRewind'|'interact'|'restart'|'pause'|'hint'|'debug'} BindingAction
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
  'hint',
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
  hint: ['KeyH'],
  debug: ['F1'],
};

/** @type {Partial<Record<BindingAction, Binding[]>>} */
const DEFAULT_PAD_BINDINGS = {
  moveUp: [
    { device: 'gamepad', button: 12 },
    { device: 'gamepad', axis: 1, direction: -1 },
  ],
  moveDown: [
    { device: 'gamepad', button: 13 },
    { device: 'gamepad', axis: 1, direction: 1 },
  ],
  moveLeft: [
    { device: 'gamepad', button: 14 },
    { device: 'gamepad', axis: 0, direction: -1 },
  ],
  moveRight: [
    { device: 'gamepad', button: 15 },
    { device: 'gamepad', axis: 0, direction: 1 },
  ],
  timeAdvance: [
    { device: 'gamepad', button: 7 },
    { device: 'gamepad', button: 5 },
  ],
  timeRewind: [
    { device: 'gamepad', button: 6 },
    { device: 'gamepad', button: 4 },
  ],
  interact: [{ device: 'gamepad', button: 0 }],
  restart: [{ device: 'gamepad', button: 8 }],
  pause: [{ device: 'gamepad', button: 9 }],
  hint: [{ device: 'gamepad', button: 3 }],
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
        [
          ...DEFAULT_KEY_CODES[action].map((code) => ({ device: 'keyboard', code })),
          ...(DEFAULT_PAD_BINDINGS[action] ?? []),
        ],
      ]),
    )
  ),
);

/** @type {Readonly<InputPrefs>} */
export const DEFAULT_INPUT_PREFS = Object.freeze({ shiftMode: 'hold' });

export const GAMEPAD_BUTTON = Object.freeze({
  south: 0,
  east: 1,
  west: 2,
  north: 3,
  leftBumper: 4,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  back: 8,
  start: 9,
  leftStick: 10,
  rightStick: 11,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
});
export const GAMEPAD_AXIS = Object.freeze({ leftX: 0, leftY: 1, rightX: 2, rightY: 3 });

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
 * @param {Partial<Record<BindingAction, readonly unknown[]>>} [overrides]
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

/** @type {readonly BindingAction[]} */
export const REMAPPABLE_ACTIONS = Object.freeze(BINDING_ACTIONS.filter((action) => action !== 'debug'));
export const MAX_BINDINGS_PER_DEVICE = 2;
export const BLOCKED_KEY_CODES = new Set([
  '',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight',
  'ContextMenu',
  'Tab',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'PrintScreen',
  'F1',
  'F5',
  'F11',
  'F12',
  'Fn',
  'FnLock',
  'Unidentified',
]);
/** @param {Readonly<Binding>} binding */
export function bindingId(binding) {
  return binding.device === 'keyboard'
    ? `keyboard:${binding.code}`
    : 'button' in binding
      ? `gamepad:button:${binding.button}`
      : `gamepad:axis:${binding.axis}:${binding.direction}`;
}
/** @param {BindingAction} action @param {Readonly<Binding>} binding */
export function isReservedBinding(action, binding) {
  return action === 'pause' && (bindingId(binding) === 'keyboard:Escape' || bindingId(binding) === 'gamepad:button:9');
}
/** @param {BindingMap} bindings @param {BindingAction} action @param {'keyboard'|'gamepad'} device */
export function bindingsForDevice(bindings, action, device) {
  return bindings[action].filter((binding) => binding.device === device);
}
/** @param {BindingAction} action @param {Binding} binding */
export function validateBinding(action, binding) {
  if (!REMAPPABLE_ACTIONS.includes(action)) return { ok: false, reason: 'not-remappable' };
  const parsed = sanitizeBinding(binding);
  if (parsed?.device === 'gamepad' && ('button' in parsed ? parsed.button > 31 : parsed.axis > 7))
    return { ok: false, reason: 'malformed' };
  if (!parsed || (parsed.device === 'keyboard' && !parsed.code)) return { ok: false, reason: 'malformed' };
  if (parsed.device === 'keyboard' && BLOCKED_KEY_CODES.has(parsed.code)) return { ok: false, reason: 'blocked' };
  if (action !== 'pause' && isReservedBinding('pause', parsed)) return { ok: false, reason: 'reserved' };
  return { ok: true, reason: '' };
}
/** @param {BindingMap} bindings @param {BindingAction} action @param {Readonly<Binding>} binding */
export function findConflictsFor(bindings, action, binding) {
  return BINDING_ACTIONS.filter(
    (other) => other !== action && bindings[other].some((entry) => bindingId(entry) === bindingId(binding)),
  );
}
/** @param {BindingMap} bindings */
export function findConflicts(bindings) {
  const ids = new Set();
  return BINDING_ACTIONS.flatMap((action) =>
    bindings[action].flatMap((binding) => {
      const id = bindingId(binding);
      if (ids.has(id)) return [];
      ids.add(id);
      const conflicts = findConflictsFor(bindings, action, binding);
      return conflicts.length ? [{ id, binding, actions: [action, ...conflicts] }] : [];
    }),
  ).sort((a, b) => a.id.localeCompare(b.id));
}
/** @param {BindingMap} bindings @param {'keyboard'|'gamepad'} device */
export function unboundActions(bindings, device) {
  return REMAPPABLE_ACTIONS.filter((action) => !bindingsForDevice(bindings, action, device).length);
}
/** @param {BindingMap} bindings @param {BindingAction} action @param {'keyboard'|'gamepad'} device @param {number} slot @param {Binding} binding */
export function assignBinding(bindings, action, device, slot, binding) {
  const valid = validateBinding(action, binding);
  if (!valid.ok) return { ...valid, bindings };
  if (binding.device !== device) return { ok: false, reason: 'wrong-device', bindings };
  if (!Number.isInteger(slot) || slot < 0 || slot >= 2) return { ok: false, reason: 'bad-slot', bindings };
  const list = bindingsForDevice(bindings, action, device);
  const previous = list[slot];
  if (previous && isReservedBinding(action, previous) && bindingId(previous) !== bindingId(binding))
    return { ok: false, reason: 'reserved', bindings };
  const map = Object.fromEntries(BINDING_ACTIONS.map((key) => [key, [...bindings[key]]]));
  const duplicate = list.some((entry) => bindingId(entry) === bindingId(binding));
  const next = list.filter((entry) => bindingId(entry) !== bindingId(binding));
  if (slot < next.length) next[slot] = binding;
  else next.push(binding);
  map[action] = [...bindings[action].filter((entry) => entry.device !== device), ...next];
  map[action].sort((a, b) => Number(a.device === 'gamepad') - Number(b.device === 'gamepad'));
  const displaced = [];
  for (const other of findConflictsFor(bindings, action, binding)) {
    const index = map[other].findIndex((entry) => bindingId(entry) === bindingId(binding));
    map[other].splice(index, 1);
    const replacement =
      !duplicate &&
      previous &&
      validateBinding(other, previous).ok &&
      !BINDING_ACTIONS.some(
        (key) => key !== other && map[key].some((entry) => bindingId(entry) === bindingId(previous)),
      )
        ? previous
        : null;
    if (replacement) map[other].splice(index, 0, replacement);
    displaced.push({ action: other, binding, replacement });
  }
  const result = createBindings(map);
  return { ok: true, reason: '', bindings: result, displaced, unbound: unboundActions(result, device) };
}
/** @param {BindingMap} bindings @param {BindingAction} action @param {'keyboard'|'gamepad'} device @param {number} slot */
export function clearBinding(bindings, action, device, slot) {
  const entry = bindingsForDevice(bindings, action, device)[slot];
  if (!REMAPPABLE_ACTIONS.includes(action) || !entry || isReservedBinding(action, entry))
    return { ok: false, bindings };
  return {
    ok: true,
    bindings: createBindings({ ...bindings, [action]: bindings[action].filter((candidate) => candidate !== entry) }),
  };
}
/** @param {BindingMap} bindings */
export function toBindingOverrides(bindings) {
  return Object.fromEntries(
    REMAPPABLE_ACTIONS.filter(
      (action) => JSON.stringify(bindings[action]) !== JSON.stringify(DEFAULT_BINDINGS[action]),
    ).map((action) => [action, bindings[action].map((entry) => ({ ...entry }))]),
  );
}
/** @param {unknown} raw */
export function applyBindingOverrides(raw) {
  const source = raw && typeof raw === 'object' ? /** @type {Record<string, unknown>} */ (raw) : {};
  let result = DEFAULT_BINDINGS;
  for (const action of REMAPPABLE_ACTIONS) {
    const entries = source[action];
    if (!Array.isArray(entries)) continue;
    const seen = new Set();
    const valid = entries
      .map(sanitizeBinding)
      .filter(
        (entry) =>
          entry && validateBinding(action, entry).ok && !seen.has(bindingId(entry)) && seen.add(bindingId(entry)),
      );
    result = createBindings({
      ...result,
      [action]: ['keyboard', 'gamepad'].flatMap((device) =>
        valid.filter((entry) => entry?.device === device).slice(0, 2),
      ),
    });
  }
  const pause = result.pause.filter((entry) => bindingId(entry) !== 'keyboard:Escape');
  result = createBindings({
    ...result,
    pause: [
      { device: 'keyboard', code: 'Escape' },
      ...pause.filter((entry) => entry.device === 'keyboard').slice(0, 1),
      { device: 'gamepad', button: 9 },
      ...pause.filter((entry) => entry.device === 'gamepad' && bindingId(entry) !== 'gamepad:button:9').slice(0, 1),
    ],
  });
  const used = new Set();
  return createBindings(
    Object.fromEntries(
      BINDING_ACTIONS.map((action) => [
        action,
        result[action].filter((entry) => {
          const id = bindingId(entry);
          if (used.has(id)) return false;
          used.add(id);
          return true;
        }),
      ]),
    ),
  );
}

/** @param {unknown} raw */
export function sanitizeBindingOverrides(raw) {
  return toBindingOverrides(applyBindingOverrides(raw));
}
