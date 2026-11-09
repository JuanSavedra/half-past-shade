import { COPY } from '../copy.js';
import { h, ornament } from './dom.js';

/**
 * Celebration over the frozen, completed stage. Only Enter or explicit button activation confirms.
 * @param {HTMLElement} root
 * @param {{ persistent: boolean, stageCopy: { name: string } }} props
 * @param {(event: { type: 'confirm' }) => void} dispatch
 * @returns {{ update(next?: unknown): void, unmount(): void }}
 */
export function mountVictory(root, props, dispatch) {
  const panel = document.createElement('section');
  panel.className = 'victory-card';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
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
  // Consume gameplay keys; Space must not trigger native button activation.
  const onKeydown = (/** @type {KeyboardEvent} */ event) => {
    event.stopPropagation();
    if (event.code === 'Space' || event.key === 'Enter') event.preventDefault();
    if (event.key === 'Enter' && !event.repeat) dispatch({ type: 'confirm' });
  };
  document.addEventListener('keydown', onKeydown);
  panel.append(
    h(
      'div',
      { class: 'victory-crest', 'aria-hidden': 'true' },
      ornament('creditsLaurel'),
      ornament('creditsSun'),
      ornament('creditsLaurel'),
    ),
    heading,
    name,
    ornament('flourish'),
    button,
  );
  if (!props.persistent) {
    const warning = document.createElement('p');
    warning.className = 'victory-save-warning';
    warning.textContent = COPY.save.memoryOnly;
    panel.append(warning);
  }
  const confetti = h('div', { class: 'victory-confetti', 'aria-hidden': 'true' });
  const colors = ['#e8b853', '#f9e4a8', '#a44d61', '#d98b54', '#788958'];
  for (let i = 0; i < 72; i += 1) {
    const piece = h('i');
    piece.style.cssText = `--x:${(i * 37) % 101}%;--drift:${((i * 53) % 241) - 120}px;--delay:${(i % 18) * 0.075}s;--fall:${4 + (i % 7) * 0.4}s;--spin:${360 + (i % 5) * 180}deg;--color:${colors[i % colors.length]};--size:${6 + (i % 5)}px`;
    confetti.append(piece);
  }
  const onVisibility = () => {
    confetti.classList.toggle('is-paused', document.hidden);
  };
  document.addEventListener('visibilitychange', onVisibility);
  onVisibility();
  root.append(confetti, panel);
  button.focus({ preventScroll: true });
  return {
    update() {},
    unmount() {
      button.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKeydown);
      document.removeEventListener('visibilitychange', onVisibility);
      confetti.remove();
      panel.remove();
    },
  };
}
