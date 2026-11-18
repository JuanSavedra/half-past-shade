import { COPY } from '../copy.js';
import { h, ornament, setText } from '../screens/dom.js';
import { formatActionBinding } from '../../input/binding-labels.js';

export const hintButtonWidget = {
  id: 'hint-button',
  mount(container, ctx) {
    if (!ctx.hintsPort) return null;
    const label = h('span');
    const shortcut = h('kbd', { 'aria-hidden': 'true' });
    const button = h(
      'button',
      { type: 'button', class: 'hint-button', hidden: true },
      ornament('castleMark'),
      label,
      shortcut,
    );
    const onClick = () => ctx.requestHint();
    const onKeydown = (event) => {
      // Preserve native button activation even when gameplay remaps Enter or Space.
      if (event.code === 'Enter' || event.code === 'Space') event.stopPropagation();
    };
    button.addEventListener('click', onClick);
    button.addEventListener('keydown', onKeydown);
    container.append(button);
    let offered = false;
    let lastBindings, lastDevice, lastCopy;
    function renderLabel() {
      const { bindings, inputDevice = 'keyboard' } = ctx.getControls();
      if (bindings === lastBindings && inputDevice === lastDevice && COPY === lastCopy) return;
      lastBindings = bindings;
      lastDevice = inputDevice;
      lastCopy = COPY;
      const binding = formatActionBinding(bindings, 'hint', inputDevice, COPY.bindings);
      setText(label, offered ? COPY.hints.available : COPY.hints.title);
      setText(shortcut, binding);
      shortcut.hidden = binding === COPY.bindings.unbound;
      button.setAttribute('aria-label', shortcut.hidden ? COPY.hints.openHint : `${COPY.hints.openHint} (${binding})`);
    }
    renderLabel();
    return {
      refreshCopy() {
        lastCopy = null;
        renderLabel();
      },
      update(frame) {
        button.hidden = frame.session.phase === 'complete';
        const next = Boolean(
          frame.hints?.offered && frame.session.phase === 'alive' && ctx.hintsPort.isNoticeEnabled(),
        );
        if (next !== offered) {
          offered = next;
          button.dataset.offered = String(offered);
          lastCopy = null;
          if (offered) ctx.announce?.(COPY.hints.availableAria);
        }
        renderLabel();
      },
      dispose() {
        button.removeEventListener('click', onClick);
        button.removeEventListener('keydown', onKeydown);
        button.remove();
      },
    };
  },
};
