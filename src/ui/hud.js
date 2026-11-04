import { COPY } from './copy.js';
import { createClockDisplay } from './clock.js';

export function createHud(canvas) {
  canvas.setAttribute('aria-label', COPY.canvas);
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <header class="heading">
      <p class="eyebrow">${COPY.title}</p>
      <h1>${COPY.subtitle}</h1>
      <p class="description">${COPY.area}</p>
    </header>
    <div class="status"><span class="status-dot"></span><span data-status></span></div>
    <footer class="controls" aria-label="${COPY.controls}">
      <span><kbd>WASD</kbd><span class="alternate"> / ↑←↓→</span> ${COPY.move}</span>
      <span><kbd>${COPY.leftShift}</kbd> ${COPY.hold}</span>
      <span><kbd>R</kbd> ${COPY.reset}</span>
      <span><kbd>Scroll</kbd> ${COPY.zoom}</span>
    </footer>`;
  document.body.append(hud);
  const status = hud.querySelector('[data-status]');
  const clockDisplay = createClockDisplay(hud);

  return {
    update(state, clock, advancing, phase) {
      clockDisplay.update(clock, advancing);
      const message = phase === 'dying' ? COPY.dying : advancing ? COPY.advancingTime
        : state.timeMode ? COPY.timeMode : state.moving ? COPY.moving : COPY.idle;
      if (status.textContent !== message) status.textContent = message;
      hud.classList.toggle('is-holding', state.timeMode);
    },
    dispose() {
      hud.remove();
    },
  };
}
