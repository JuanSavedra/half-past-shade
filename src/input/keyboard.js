const movementCodes = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
  'KeyR',
  'F1',
]);

export function createKeyboard(onAction) {
  const keys = new Set();

  function keydown(event) {
    if (!movementCodes.has(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
    if (!event.repeat && (event.code === 'KeyR' || event.code === 'F1')) {
      onAction(event.code);
    }
  }

  function keyup(event) {
    keys.delete(event.code);
  }

  function clear() {
    keys.clear();
  }

  function visibilitychange() {
    if (document.hidden) clear();
  }

  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', visibilitychange);

  return {
    keys,
    clear,
    dispose() {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', visibilitychange);
      clear();
    },
  };
}
