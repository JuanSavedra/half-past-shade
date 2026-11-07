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
      <span><kbd data-binding="timeAdvance">${COPY.leftShift}</kbd> ${COPY.advanceTime}</span>
      <span><kbd data-binding="timeRewind">${COPY.rightShift}</kbd> ${COPY.rewindTime}</span>
      <span data-lamp-hint hidden><kbd data-binding="interact">${COPY.interactKey}</kbd> ${COPY.toggleLamp}</span>
      <span><kbd data-binding="restart">R</kbd> <span data-stage-reset></span></span>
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
  const endingGoal = h('p', { class: 'description ending-goal', hidden: true }, COPY.ending.lapGoal);
  const endingReturn = h(
    'button',
    { type: 'button', class: 'menu-button ending-return', hidden: true },
    COPY.ending.returnToTitle,
  );
  hud.querySelector('.heading').append(endingGoal, endingReturn);
  let endingMode = null,
    returnHandler = null;
  const onReturn = () => returnHandler?.();
  endingReturn.addEventListener('click', onReturn);
  const clockDisplay = createClockDisplay(hud);
  let widgets = [];
  let activeBindings;
  let activeStage;

  function unmountLevel() {
    clockDisplay.unmountStage();
    for (const widget of widgets) widget.dispose();
    widgets = [];
  }

  return {
    setEndingMode(mode, onComplete) {
      endingMode = mode;
      returnHandler = onComplete ?? null;
      hud.dataset.endingMode = mode ?? '';
      endingGoal.hidden = mode !== 'lap';
      endingReturn.hidden = mode !== 'complete';
      reset.textContent = mode === 'lap' ? COPY.ending.lapReset : (activeStage?.reset ?? '');
      area.textContent =
        mode === 'lap'
          ? COPY.ending.lapStatus
          : mode === 'complete'
            ? COPY.ending.reunionCard
            : (activeStage?.area ?? '');
      pauseButton.hidden = mode === 'complete' || !pauseHandler;
    },
    setPauseHandler(handler) {
      pauseHandler = handler;
      pauseButton.hidden = !handler;
    },
    setPauseBindings(bindings) {
      activeBindings = bindings;
      const label = (action) =>
        bindings[action]
          .filter((b) => b.device === 'keyboard')
          .map((b) => formatBinding(b, COPY.bindings))
          .join(COPY.pause.keyJoin) || COPY.bindings.unbound;
      for (const element of hud.querySelectorAll('[data-binding]'))
        element.textContent = label(element.dataset.binding);
      const movement = hud.querySelector('.key-group');
      movement.replaceChildren(
        ...['moveUp', 'moveDown', 'moveLeft', 'moveRight'].map((action) => h('kbd', {}, label(action))),
      );
      hud.querySelector('.alternate').hidden = true;
      if (activeStage)
        canvas.setAttribute(
          'aria-label',
          [
            activeStage.name,
            ...Object.keys(COPY.options.remapping.actions).map(
              (action) => COPY.options.remapping.actions[action] + ': ' + label(action),
            ),
          ].join('. '),
        );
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
      clockDisplay.mountStage(ctx.dial);
      subtitle.textContent = stageCopy.name;
      area.textContent = stageCopy.area;
      chapter.textContent = stageCopy.chapter;
      reset.textContent = stageCopy.reset;
      activeStage = stageCopy;
      this.setEndingMode(endingMode, returnHandler);
      if (activeBindings) this.setPauseBindings(activeBindings);
      zoomHint.hidden = ctx.cameraMode !== 'follow';
      lampHint.hidden = !(ctx.level.lamps?.length > 0);
      for (const widget of HUD_WIDGETS) {
        const instance = widget.mount(hud, ctx);
        if (instance) widgets.push(instance);
      }
    },
    unmountLevel,
    update(frame) {
      clockDisplay.update(frame.hour, frame.advancingTime, frame.events);
      for (const widget of widgets) widget.update(frame);
    },
    dispose() {
      pauseHandler = null;
      pauseButton.removeEventListener('click', onPause);
      endingReturn.removeEventListener('click', onReturn);
      unmountLevel();
      clockDisplay.dispose();
      hud.remove();
    },
  };
}
