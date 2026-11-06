import { COPY } from '../copy.js';

/**
 * Minimal fatal error screen: a message and a page reload button.
 * @param {HTMLElement} root
 * @param {{ message: string }} props
 * @returns {{ unmount(): void }}
 */
export function mountFatal(root, { message }) {
  const panel = document.createElement('section');
  panel.className = 'fatal-screen';
  panel.setAttribute('role', 'alert');
  const text = document.createElement('p');
  text.textContent = message;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = COPY.reload;
  const onClick = () => window.location.reload();
  button.addEventListener('click', onClick);
  panel.append(text, button);
  root.append(panel);
  button.focus({ preventScroll: true });
  return {
    unmount() {
      button.removeEventListener('click', onClick);
      panel.remove();
    },
  };
}
