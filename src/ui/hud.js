import { COPY } from './copy.js';
import { createClockDisplay } from './clock.js';
import { flourish, mouseIcon } from './ornaments.js';

export function createHud(canvas, { sceneId, fixedCamera } = {}) {
  const sceneCopy = { ...COPY, ...COPY.scenes[sceneId] };
  canvas.setAttribute('aria-label', sceneCopy.canvas);
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <header class="heading">
      <p class="eyebrow">${COPY.title}</p>
      <h1>${sceneCopy.subtitle}</h1>
      <div class="heading-flourish">${flourish}</div>
      <p class="description">${sceneCopy.area}</p>
      <p class="chapter">${sceneCopy.chapter}</p>
    </header>
    <footer class="controls" aria-label="${COPY.controls}">
      <span class="control-ornament" aria-hidden="true">❧</span>
      <span><span class="key-group"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span class="alternate"> / ↑←↓→</span> ${COPY.move}</span>
      <span><kbd>${COPY.leftShift}</kbd> ${COPY.hold}</span>
      <span><kbd>R</kbd> ${sceneCopy.reset}</span>
      ${fixedCamera ? '' : `<span>${mouseIcon} ${COPY.zoom}</span>`}
      <span class="control-ornament" aria-hidden="true">❧</span>
    </footer>`;
  document.body.append(hud);
  const clockDisplay = createClockDisplay(hud);

  return {
    update: clockDisplay.update,
    dispose() {
      hud.remove();
    },
  };
}
