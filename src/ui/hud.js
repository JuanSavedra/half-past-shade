import { COPY } from './copy.js';
import { createClockDisplay } from './clock.js';
import { castleMark, flourish, mouseIcon } from './ornaments.js';

export function createHud(canvas, { sceneId, fixedCamera } = {}) {
  const sceneCopy = { ...COPY, ...COPY.scenes[sceneId] };
  const tutorialCopy = sceneCopy.tutorial;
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
    <div class="status"><span class="status-mark">${castleMark}</span><span data-status></span></div>
    <footer class="controls" aria-label="${COPY.controls}">
      <span class="control-ornament" aria-hidden="true">❧</span>
      <span><span class="key-group"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span class="alternate"> / ↑←↓→</span> ${COPY.move}</span>
      <span><kbd>${COPY.leftShift}</kbd> ${COPY.hold}</span>
      <span><kbd>R</kbd> ${sceneCopy.reset}</span>
      ${fixedCamera ? '' : `<span>${mouseIcon} ${COPY.zoom}</span>`}
      <span class="control-ornament" aria-hidden="true">❧</span>
    </footer>
    ${sceneId !== 'castle-courtyard' ? `<aside class="tutorial" aria-label="${tutorialCopy.label}" aria-live="polite"><span class="tutorial-number" data-tutorial-number></span><div><h2 data-tutorial-title></h2><p data-tutorial-text></p></div></aside>` : ''}`;
  document.body.append(hud);
  const status = hud.querySelector('[data-status]');
  const clockDisplay = createClockDisplay(hud);
  const tutorialPanel = hud.querySelector('.tutorial');
  let previousTutorial;

  return {
    update(state, clock, advancing, phase, tutorial) {
      clockDisplay.update(clock, advancing);
      const message = phase === 'complete' ? sceneCopy.complete : phase === 'dying' ? COPY.dying : advancing ? COPY.advancingTime
        : state.timeMode ? COPY.timeMode : state.moving ? COPY.moving : COPY.idle;
      if (status.textContent !== message) status.textContent = message;
      hud.classList.toggle('is-holding', state.timeMode);
      hud.classList.toggle('is-dying', phase === 'dying');
      if (tutorialPanel && tutorial?.stage !== previousTutorial) {
        previousTutorial = tutorial.stage;
        const copy = tutorialCopy[tutorial.stage];
        tutorialPanel.querySelector('[data-tutorial-number]').textContent = copy.number;
        tutorialPanel.querySelector('[data-tutorial-title]').textContent = copy.title;
        tutorialPanel.querySelector('[data-tutorial-text]').textContent = copy.text;
        tutorialPanel.classList.toggle('is-complete', tutorial.stage === 'complete');
      }
    },
    dispose() {
      hud.remove();
    },
  };
}
