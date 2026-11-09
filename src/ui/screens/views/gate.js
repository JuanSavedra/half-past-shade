import { h, ornament } from '../dom.js';

export const screens = ['boot'];
export const presentation = { hud: 'hidden' };

export function mount(root, { copy }, api) {
  let activated = false;
  const button = h(
    'button',
    { type: 'button', class: 'menu-button gate-button', 'aria-label': copy.gate.label, dataset: { focusKey: 'start' } },
    copy.gate.prompt,
  );
  const panel = h(
    'div',
    { class: 'panel gate-panel' },
    h('p', { class: 'screen-eyebrow' }, copy.gate.eyebrow),
    h('h1', { id: 'gate-title' }, copy.title),
    ornament('flourish'),
    button,
    h('p', { class: 'screen-hint' }, copy.gate.hint),
  );
  const veil = h(
    'div',
    { class: 'gate', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gate-title' },
    panel,
  );
  root.append(veil);
  function activate() {
    if (activated) return;
    activated = true;
    button.disabled = true;
    api.gesture.fire();
    api.focusGame();
    api.dispatch({ type: 'activate' });
  }
  const pointerdown = (event) => {
    if (event.button === 0 && event.isPrimary && event.pointerType !== 'touch') {
      event.preventDefault();
      activate();
    }
  };
  const click = (event) => {
    if (event.button === 0) activate();
  };
  veil.addEventListener('pointerdown', pointerdown);
  veil.addEventListener('click', click);
  button.focus({ preventScroll: true });
  return {
    update() {},
    nav(nav) {
      if (nav.confirm) activate();
      return true;
    },
    unmount() {
      veil.removeEventListener('pointerdown', pointerdown);
      veil.removeEventListener('click', click);
      veil.remove();
    },
  };
}
