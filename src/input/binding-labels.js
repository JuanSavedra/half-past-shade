// @ts-check
/** @import { Binding } from './bindings.js' */
/**
 * @typedef {{ keys: Readonly<Record<string, string>>, buttons: Readonly<Record<number, string>>,
 *   axes: Readonly<Record<string, string>>, unknownKey: string, unknownButton: string,
 *   unknownAxis: string, unbound: string }} BindingNames
 */

/**
 * Shared label port for the pause HUD; remapping can reuse it without hard-coded key names in views.
 * @param {Binding} binding @param {BindingNames} names @param {ReadonlyMap<string, string> | null} [layoutMap]
 * @returns {string}
 */
export function formatBinding(binding, names, layoutMap = null) {
  if (binding.device === 'keyboard') {
    const character = layoutMap?.get(binding.code);
    if (character) return character.toUpperCase();
    return (
      names.keys[binding.code] ??
      (/^(Key[A-Z]|Digit[0-9])$/.test(binding.code)
        ? binding.code.replace(/^(Key|Digit)/, '')
        : names.unknownKey.replace('{code}', binding.code))
    );
  }
  if ('button' in binding)
    return names.buttons[binding.button] ?? names.unknownButton.replace('{n}', String(binding.button));
  return (
    names.axes[`${binding.axis}:${binding.direction}`] ??
    names.unknownAxis.replace('{n}', String(binding.axis)).replace('{direction}', binding.direction > 0 ? '+' : '-')
  );
}

/** @param {import('./bindings.js').BindingMap} bindings @param {import('./bindings.js').BindingAction} action
 * @param {'keyboard'|'gamepad'} device @param {BindingNames} names @param {ReadonlyMap<string,string>|null} [layoutMap] */
export function formatActionBinding(bindings, action, device, names, layoutMap = null) {
  const binding = bindings[action].find((entry) => entry.device === device);
  return binding ? formatBinding(binding, names, layoutMap) : names.unbound;
}

/**
 * Shared action tokens in player-facing copy; unknown tokens remain intact.
 * @param {string} text @param {import('./bindings.js').BindingMap} bindings @param {BindingNames} names
 * @param {{device?:'keyboard'|'gamepad', allSlots?:boolean, separator?:string}} [options]
 */
export function formatBindingText(
  text,
  bindings,
  names,
  { device = 'keyboard', allSlots = false, separator = ' / ' } = {},
) {
  return text.replace(/\{(\w+)\}/g, (token, key) => {
    if (!Object.hasOwn(bindings, key)) return token;
    const action = /** @type {import('./bindings.js').BindingAction} */ (key);
    if (!allSlots) return formatActionBinding(bindings, action, device, names);
    return (
      bindings[action]
        .filter((binding) => binding.device === device)
        .map((binding) => formatBinding(binding, names))
        .join(separator) || names.unbound
    );
  });
}
