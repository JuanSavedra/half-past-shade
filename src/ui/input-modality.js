/** Tracks visible navigation focus independently of hover and native DOM focus. */
export function createUiInputModality(root = document.documentElement, events = document) {
  let mode = 'pointer';
  let marked = null;
  const previousMode = root.getAttribute('data-ui-input');
  const previousPointer = root.getAttribute('data-ui-pointer');
  root.dataset.uiInput = mode;
  root.dataset.uiPointer = 'mouse';

  function syncFocus() {
    const active = events.activeElement;
    const next =
      mode !== 'pointer' &&
      active instanceof HTMLElement &&
      active.matches('button, a[href], input, select, textarea, [tabindex]') &&
      !active.matches(':disabled')
        ? active
        : null;
    if (next === marked) return;
    marked?.removeAttribute('data-ui-focus');
    marked = next;
    marked?.setAttribute('data-ui-focus', '');
  }
  function setMode(next) {
    if (next !== mode) {
      mode = next;
      root.dataset.uiInput = mode;
    }
    syncFocus();
  }
  function pointer(event) {
    const type = event.pointerType || 'mouse';
    if (root.dataset.uiPointer !== type) root.dataset.uiPointer = type;
    setMode('pointer');
  }
  function keyboard(event) {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
    setMode('keyboard');
  }
  function blur() {
    marked?.removeAttribute('data-ui-focus');
    marked = null;
  }
  events.addEventListener('pointermove', pointer, { passive: true, capture: true });
  events.addEventListener('pointerdown', pointer, { passive: true, capture: true });
  events.addEventListener('keydown', keyboard, true);
  events.addEventListener('focusin', syncFocus);
  events.addEventListener('focusout', blur);
  return {
    setMode,
    dispose() {
      events.removeEventListener('pointermove', pointer, true);
      events.removeEventListener('pointerdown', pointer, true);
      events.removeEventListener('keydown', keyboard, true);
      events.removeEventListener('focusin', syncFocus);
      events.removeEventListener('focusout', blur);
      blur();
      if (previousMode === null) root.removeAttribute('data-ui-input');
      else root.setAttribute('data-ui-input', previousMode);
      if (previousPointer === null) root.removeAttribute('data-ui-pointer');
      else root.setAttribute('data-ui-pointer', previousPointer);
    },
  };
}
