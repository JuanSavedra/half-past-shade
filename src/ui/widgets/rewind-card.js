import { COPY } from '../copy.js';
import { h, setText } from '../screens/dom.js';
import { findRewindPromptGate } from '../../game/rewind-prompt.js';
import { formatBindingText } from '../../input/binding-labels.js';

export const rewindCardWidget = {
  id: 'rewind-card',
  mount(container, ctx) {
    if (!findRewindPromptGate(ctx.level)) return null;
    let copy = COPY.rewindCard;
    const text = h('p');
    const element = h(
      'aside',
      { class: 'rewind-card panel', 'aria-live': 'polite', 'aria-label': copy.label, hidden: true },
      h('span', { class: 'rewind-card-mark', 'aria-hidden': 'true' }, copy.mark),
      h('h2', {}, copy.title),
      text,
    );
    function renderText() {
      const { bindings, shiftMode } = ctx.getControls();
      setText(text, formatBindingText(shiftMode === 'toggle' ? copy.toggleText : copy.text, bindings, COPY.bindings));
    }
    const off = ctx.onControlsChange(renderText);
    renderText();
    container.append(element);
    let visible = false;
    let disposed = false;
    return {
      refreshCopy() {
        copy = COPY.rewindCard;
        element.setAttribute('aria-label', copy.label);
        element.querySelector('h2').textContent = copy.title;
        renderText();
      },
      update(frame) {
        const next = frame.rewindPrompt?.status === 'visible';
        if (next === visible) return;
        visible = next;
        element.hidden = !visible;
        element.classList.toggle('is-visible', visible);
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        off();
        element.remove();
      },
    };
  },
};
