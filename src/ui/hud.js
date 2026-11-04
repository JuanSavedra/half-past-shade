import { COPY } from './copy.js';
import { createClockDisplay } from './clock.js';
import { castleMark, flourish, mouseIcon } from './ornaments.js';

export function createHud(canvas) {
  canvas.setAttribute('aria-label', COPY.canvas);
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <header class="heading">
      <p class="eyebrow">${COPY.title}</p>
      <h1>${COPY.subtitle}</h1>
      <div class="heading-flourish">${flourish}</div>
      <p class="description">${COPY.area}</p>
      <p class="chapter">${COPY.chapter}</p>
    </header>
    <div class="status"><span class="status-mark">${castleMark}</span><span data-status></span></div>
    <footer class="controls" aria-label="${COPY.controls}">
      <span class="control-ornament" aria-hidden="true">❧</span>
      <span><span class="key-group"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span class="alternate"> / ↑←↓→</span> ${COPY.move}</span>
      <span><kbd>${COPY.leftShift}</kbd> ${COPY.hold}</span>
      <span><kbd>R</kbd> ${COPY.reset}</span>
      <span>${mouseIcon} ${COPY.zoom}</span>
      <span class="control-ornament" aria-hidden="true">❧</span>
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
      hud.classList.toggle('is-dying', phase === 'dying');
    },
    dispose() {
      hud.remove();
    },
  };
}
