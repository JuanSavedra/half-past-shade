/**
 * Discreet "restoring" notice shown while the WebGL context is lost.
 * @param {HTMLElement} root
 * @param {string} text
 */
export function createGraphicsNotice(root, text) {
  const element = document.createElement('div');
  element.className = 'graphics-notice';
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  element.hidden = true;
  element.textContent = text;
  root.append(element);
  return {
    setText(text) {
      element.textContent = text;
    },
    show() {
      element.hidden = false;
    },
    hide() {
      element.hidden = true;
    },
    dispose() {
      element.remove();
    },
  };
}
