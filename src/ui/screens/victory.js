import { COPY } from '../copy.js';

/**
 * Victory card over the frozen, completed stage. Enter, Space, and clicks on its focused button confirm.
 * @param {HTMLElement} root
 * @param {{ persistent: boolean, stageCopy: { name: string } }} props
 * @param {(event: { type: 'confirm' }) => void} dispatch
 * @returns {{ update(next?: unknown): void, unmount(): void }}
 */
export function mountVictory(root, props, dispatch) {
  const panel = document.createElement('section');
  panel.className = 'victory-card';
  panel.setAttribute('aria-labelledby', 'victory-heading');
  const heading = document.createElement('h2');
  heading.id = 'victory-heading';
  heading.textContent = COPY.victory.heading;
  const name = document.createElement('p');
  name.className = 'victory-stage';
  name.textContent = props.stageCopy.name;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'victory-continue';
  const buttonText = document.createElement('span');
  buttonText.textContent = COPY.victory.continue;
  const hint = document.createElement('kbd');
  hint.textContent = COPY.victory.continueHint;
  button.append(buttonText, hint);
  const onClick = () => dispatch({ type: 'confirm' });
  button.addEventListener('click', onClick);
  // Native Enter/Space activation must not also reach the game's keyboard handler.
  const onKeydown = (/** @type {KeyboardEvent} */ event) => event.stopPropagation();
  button.addEventListener('keydown', onKeydown);
  panel.append(heading, name, button);
  if (!props.persistent) {
    const warning = document.createElement('p');
    warning.className = 'victory-save-warning';
    warning.textContent = COPY.save.memoryOnly;
    panel.append(warning);
  }
  root.append(panel);
  button.focus({ preventScroll: true });
  return {
    update() {},
    unmount() {
      button.removeEventListener('click', onClick);
      button.removeEventListener('keydown', onKeydown);
      panel.remove();
    },
  };
}
