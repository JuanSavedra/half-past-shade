import { COPY } from './copy.js';
import { createClockDisplay } from './clock.js';
import { HUD_WIDGETS } from './hud-widgets.js';
import { h } from './screens/dom.js';
import { formatBinding } from '../input/binding-labels.js';
import { resolveStageCopy } from './stage-copy.js';
import { levelRegistry } from '../level/registry.js';

export function createHud(canvas) {
  const hud = document.createElement('div');
  hud.className = 'hud';
  // A compact parchment plaque cut from the clock dial's material: the campaign number on a hanging wine pennant,
  // the chapter, and the stage name. The area note folds into the plaque on the player's first move or time change
  // (never on a timer) and stays open during the immunity lap, where it carries the lap goal.
  hud.innerHTML = `
    <header class="heading">
      <span class="heading-pennant" aria-hidden="true" data-stage-number></span>
      <p class="chapter" data-stage-chapter></p>
      <h1 data-stage-subtitle></h1>
      <div class="heading-note"><div class="heading-note-body"><p class="description" data-stage-area></p></div></div>
    </header>`;
  document.body.append(hud);
  const field = (name) => hud.querySelector(`[data-${name}]`);
  const heading = hud.querySelector('.heading');
  const number = field('stage-number');
  const subtitle = field('stage-subtitle');
  const area = field('stage-area');
  const chapter = field('stage-chapter');
  const endingGoal = h('p', { class: 'description ending-goal', hidden: true }, COPY.ending.lapGoal);
  hud.querySelector('.heading-note-body').append(endingGoal);
  let endingMode = null;
  /** Start position of the loaded stage; the note settles once the creature leaves it or time moves. */
  let origin = null;
  function setSettled(settled) {
    heading.classList.toggle('is-settled', settled);
  }
  const clockDisplay = createClockDisplay(hud);
  let widgets = [];
  let activeBindings;
  let activeStage;
  let activeContext;

  function unmountLevel() {
    activeContext = null;
    origin = null;
    setSettled(false);
    clockDisplay.unmountStage();
    for (const widget of widgets) widget.dispose();
    widgets = [];
  }

  return {
    refreshCopy() {
      endingGoal.textContent = COPY.ending.lapGoal;
      if (!activeContext) return;
      activeStage = resolveStageCopy(activeContext.levelId);
      subtitle.textContent = activeStage.name;
      chapter.textContent = activeStage.chapter;
      this.setEndingMode(endingMode);
      if (activeBindings) this.setBindings(activeBindings);
      clockDisplay.refreshCopy(activeContext.dial.time);
      for (const widget of widgets) widget.refreshCopy?.();
    },
    setEndingMode(mode) {
      endingMode = mode;
      hud.dataset.endingMode = mode ?? '';
      endingGoal.hidden = mode !== 'lap';
      area.textContent = mode === 'lap' ? COPY.ending.lapStatus : (activeStage?.area ?? '');
    },
    setBindings(bindings) {
      activeBindings = bindings;
      const label = (action) =>
        bindings[action]
          .filter((b) => b.device === 'keyboard')
          .map((b) => formatBinding(b, COPY.bindings))
          .join(COPY.pause.keyJoin) || COPY.bindings.unbound;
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
    },
    setPresentation({ visible, inert }) {
      hud.hidden = !visible;
      hud.inert = inert;
    },
    mountLevel(ctx) {
      unmountLevel();
      activeContext = ctx;
      const { stageCopy } = ctx;
      clockDisplay.mountStage(ctx.dial);
      const stageNumber = levelRegistry.getEntry(ctx.levelId)?.number ?? null;
      number.textContent = stageNumber === null ? '' : String(stageNumber);
      heading.classList.toggle('has-number', stageNumber !== null);
      subtitle.textContent = stageCopy.name;
      area.textContent = stageCopy.area;
      chapter.textContent = stageCopy.chapter;
      activeStage = stageCopy;
      this.setEndingMode(endingMode);
      if (activeBindings) this.setBindings(activeBindings);
      for (const widget of HUD_WIDGETS) {
        const instance = widget.mount(hud, ctx);
        if (instance) widgets.push(instance);
      }
    },
    unmountLevel,
    update(frame) {
      clockDisplay.update(frame.hour, frame.advancingTime, frame.events);
      if (activeContext && frame.session && !heading.classList.contains('is-settled')) {
        const { x, y } = frame.session.player;
        if (!origin) origin = { x, y };
        else if (frame.advancingTime || x !== origin.x || y !== origin.y) setSettled(true);
      }
      for (const widget of widgets) widget.update(frame);
    },
    dispose() {
      unmountLevel();
      clockDisplay.dispose();
      hud.remove();
    },
  };
}
