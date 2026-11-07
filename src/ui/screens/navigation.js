// @ts-check
/** @import { BindingMap, BindingAction } from '../../input/bindings.js' */
/** @import { RawInputState } from '../../input/actions.js' */
/** @typedef {{ vertical: -1 | 0 | 1, horizontal: -1 | 0 | 1, confirm: boolean, back: boolean }} MenuNav */

/** @param {RawInputState} raw @param {BindingMap} bindings @returns {MenuNav} */
export function resolveMenuNav(raw, bindings) {
  /** @param {BindingAction} action */
  const pressed = (action) =>
    bindings[action].some((binding) => binding.device === 'keyboard' && raw.keys.pressed?.has(binding.code));
  return {
    vertical: /** @type {-1 | 0 | 1} */ (Number(pressed('moveDown')) - Number(pressed('moveUp'))),
    horizontal: /** @type {-1 | 0 | 1} */ (Number(pressed('moveRight')) - Number(pressed('moveLeft'))),
    confirm: pressed('interact'),
    back: pressed('pause'),
  };
}

/** @param {readonly { focusable: boolean }[]} items @param {number} current @param {-1 | 1} delta */
export function nextFocusIndex(items, current, delta) {
  if (!items.length) return -1;
  let index = current < 0 || current >= items.length ? (delta === 1 ? -1 : 0) : current;
  for (let count = 0; count < items.length; count++) {
    index = (index + delta + items.length) % items.length;
    if (items[index].focusable) return index;
  }
  return -1;
}

/** @param {readonly { focusable: boolean, key: string }[]} items @param {string | null} [focusKey] */
export function initialFocusIndex(items, focusKey) {
  const remembered = items.findIndex((item) => item.focusable && item.key === focusKey);
  return remembered < 0 ? nextFocusIndex(items, -1, 1) : remembered;
}
