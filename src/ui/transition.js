import { COPY } from './copy.js';

export function createStageTransition() {
  const root = document.createElement('div');
  root.className = 'stage-transition';
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  const label = document.createElement('p');
  label.textContent = COPY.ascending;
  const title = document.createElement('h2');
  root.append(label, title);
  document.body.append(root);
  let visible = false;
  return {
    show(name) {
      if (visible) return;
      visible = true;
      title.textContent = name;
      root.classList.add('is-visible');
    },
    hide() {
      if (!visible) return;
      visible = false;
      root.classList.remove('is-visible');
    },
    dispose() {
      root.remove();
    },
  };
}
