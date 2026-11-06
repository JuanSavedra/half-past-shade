import { h } from './dom.js';
import { initialFocusIndex, nextFocusIndex } from './navigation.js';

const menus = new WeakMap();
export const menuFor = (element) => menus.get(element);

/** A roving tab stop; disabled actions stay focusable and never activate. */
export function createMenuList(container, items, { focusKey = null, role = 'menu', roving = true } = {}) {
  const visible = items.filter((item) => !item.hidden);
  const focusable = visible.map((item) => ({ ...item, focusable: true }));
  const element = h('div', { class: 'menu', role });
  let current = initialFocusIndex(focusable, focusKey);
  const disposers = [];
  const buttons = visible.map((item, index) => {
    const button = h(
      'button',
      {
        type: 'button',
        role: role === 'menu' ? 'menuitem' : null,
        class: `menu-button ${item.className ?? ''}`.trim(),
        'aria-label': item.ariaLabel,
        dataset: { focusKey: item.key },
        tabindex: !roving || index === current ? '0' : '-1',
        'aria-disabled': item.disabled ? 'true' : 'false',
      },
      item.label,
    );
    const onFocus = () => {
      current = index;
      if (roving) for (const candidate of buttons) candidate.tabIndex = candidate === button ? 0 : -1;
    };
    const onPointer = (event) => {
      if (event.pointerType !== 'touch') button.focus({ preventScroll: true });
    };
    const onClick = () => {
      if (!item.disabled) item.onActivate();
    };
    button.addEventListener('focus', onFocus);
    button.addEventListener('pointerenter', onPointer);
    button.addEventListener('click', onClick);
    disposers.push(() => {
      button.removeEventListener('focus', onFocus);
      button.removeEventListener('pointerenter', onPointer);
      button.removeEventListener('click', onClick);
    });
    element.append(button);
    return button;
  });
  container.append(element);
  const menu = {
    element,
    focusInitial() {
      buttons[current]?.focus({ preventScroll: true });
    },
    move(delta) {
      current = nextFocusIndex(focusable, current, delta);
      if (current < 0) return false;
      buttons[current].focus({ preventScroll: true });
      return true;
    },
    activateFocused() {
      if (current < 0 || visible[current].disabled) return false;
      buttons[current].click();
      return true;
    },
    dispose() {
      for (const dispose of disposers) dispose();
      menus.delete(element);
      element.remove();
    },
  };
  menus.set(element, menu);
  return menu;
}
