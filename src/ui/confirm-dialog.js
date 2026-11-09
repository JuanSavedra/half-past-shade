import { h, ornament } from './screens/dom.js';
import { profileHeading } from './screens/profile-presentation.js';

let dialogId = 0;

/** In-game modal with safe text, Cancel first, bounded focus, and explicit cleanup. */
export function openConfirmDialog(root, copy, { onConfirm, onCancel }) {
  const id = `confirm-${++dialogId}`;
  const previousFocus = document.activeElement;
  const siblings = [...root.children].map((element) => ({ element, inert: element.inert }));
  for (const { element } of siblings) element.inert = true;
  const cancel = h(
    'button',
    { type: 'button', class: 'menu-button confirm-cancel' },
    ornament('profileBack'),
    copy.cancelLabel,
  );
  const confirm = h(
    'button',
    { type: 'button', class: `menu-button${copy.destructive ? ' destructive' : ''}` },
    ...(copy.destructive ? [ornament('profileTrash')] : []),
    copy.confirmLabel,
  );
  const overlay = h(
    'div',
    { class: 'confirm-overlay' },
    h(
      'div',
      {
        class: 'panel confirm-dialog',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-labelledby': `${id}-title`,
        'aria-describedby': `${id}-body`,
      },
      profileHeading(`${id}-title`, copy.title),
      h('p', { id: `${id}-body` }, copy.body),
      h('div', { class: 'confirm-actions' }, cancel, confirm),
    ),
  );
  let answered = false;
  let closed = false;
  const answer = (handler) => {
    if (answered || closed) return;
    answered = true;
    handler();
  };
  const cancelClick = () => answer(onCancel);
  const confirmClick = () => answer(onConfirm);
  cancel.addEventListener('click', cancelClick);
  confirm.addEventListener('click', confirmClick);
  function keydown(event) {
    if (event.key === 'Tab') {
      event.preventDefault();
      (document.activeElement === cancel ? confirm : cancel).focus();
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      cancelClick();
    }
  }
  overlay.addEventListener('keydown', keydown);
  root.append(overlay);
  cancel.focus();
  return {
    nav(nav) {
      if (nav.back) cancelClick();
      else if (nav.vertical || nav.horizontal) (document.activeElement === cancel ? confirm : cancel).focus();
      else if (nav.confirm) (document.activeElement === confirm ? confirm : cancel).click();
      return true;
    },
    close() {
      if (closed) return;
      closed = true;
      cancel.removeEventListener('click', cancelClick);
      confirm.removeEventListener('click', confirmClick);
      overlay.removeEventListener('keydown', keydown);
      overlay.remove();
      for (const { element, inert } of siblings) element.inert = inert;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    },
  };
}
