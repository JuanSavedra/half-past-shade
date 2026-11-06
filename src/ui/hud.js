import { COPY } from './copy.js';
import { createClockDisplay } from './clock.js';
import { flourish, mouseIcon } from './ornaments.js';
import { HUD_WIDGETS } from './hud-widgets.js';
import { h } from './screens/dom.js';
import { formatBinding } from '../input/binding-labels.js';

export function createHud(canvas) {
  const hud = document.createElement('div');
  hud.className = 'hud';
  hud.innerHTML = `
    <header class="heading">
      <p class="eyebrow">${COPY.title}</p>
      <h1 data-stage-subtitle></h1>
      <div class="heading-flourish">${flourish}</div>
      <p class="description" data-stage-area></p>
      <p class="chapter" data-stage-chapter></p>
    </header>
    <footer class="controls" aria-label="${COPY.controls}">
      <span class="control-ornament" aria-hidden="true">❧</span>
      <span><span class="key-group"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span><span class="alternate"> / ↑←↓→</span> ${COPY.move}</span>
      <span><kbd>${COPY.leftShift}</kbd> ${COPY.advanceTime}</span>
      <span><kbd>${COPY.rightShift}</kbd> ${COPY.rewindTime}</span>
      <span data-lamp-hint hidden><kbd>${COPY.interactKey}</kbd> ${COPY.toggleLamp}</span>
      <span><kbd>R</kbd> <span data-stage-reset></span></span>
      <span data-zoom-hint hidden>${mouseIcon} ${COPY.zoom}</span>
      <span class="control-ornament" aria-hidden="true">❧</span>
    </footer>`;
  document.body.append(hud);
  let pauseHandler = null;
  const pauseButton = h(
    'button',
    { type: 'button', class: 'hud-pause', tabindex: '-1', hidden: true },
    COPY.pause.hudButton,
  );
  const onPause = () => pauseHandler?.();
  pauseButton.addEventListener('click', onPause);
  hud.append(pauseButton);
  const field = (name) => hud.querySelector(`[data-${name}]`);
  const subtitle = field('stage-subtitle');
  const area = field('stage-area');
  const chapter = field('stage-chapter');
  const reset = field('stage-reset');
  const zoomHint = field('zoom-hint');
  const lampHint = field('lamp-hint');
  const clockDisplay = createClockDisplay(hud);
  let widgets = [];

  function unmountLevel() {
    for (const widget of widgets) widget.dispose();
    widgets = [];
  }

  return {
    setPauseHandler(handler) {
      pauseHandler = handler;
      pauseButton.hidden = !handler;
    },
    setPauseBindings(bindings) {
      const keys = bindings.pause
        .filter((binding) => binding.device === 'keyboard')
        .map((binding) => formatBinding(binding, COPY.bindings))
        .join(COPY.pause.keyJoin);
      pauseButton.setAttribute(
        'aria-label',
        COPY.pause.hudButtonLabel.replace('{keys}', keys || COPY.bindings.unbound),
      );
    },
    setPresentation({ visible, inert }) {
      hud.hidden = !visible;
      hud.inert = inert;
    },
    mountLevel(ctx) {
      unmountLevel();
      const { stageCopy } = ctx;
      subtitle.textContent = stageCopy.name;
      area.textContent = stageCopy.area;
      chapter.textContent = stageCopy.chapter;
      reset.textContent = stageCopy.reset;
      canvas.setAttribute('aria-label', stageCopy.canvas);
      zoomHint.hidden = ctx.cameraMode !== 'follow';
      lampHint.hidden = !(ctx.level.lamps?.length > 0);
      for (const widget of HUD_WIDGETS) {
        const instance = widget.mount(hud, ctx);
        if (instance) widgets.push(instance);
      }
    },
    unmountLevel,
    update(frame) {
      clockDisplay.update(frame.hour, frame.advancingTime);
      for (const widget of widgets) widget.update(frame);
    },
    dispose() {
      pauseHandler = null;
      pauseButton.removeEventListener('click', onPause);
      unmountLevel();
      hud.remove();
    },
  };
}
