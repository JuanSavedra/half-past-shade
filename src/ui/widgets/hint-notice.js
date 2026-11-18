import { COPY } from '../copy.js';
import { h, ornament } from '../screens/dom.js';

export const hintNoticeWidget = {
  id: 'hint-notice',
  mount(container, ctx) {
    if (!ctx.stageCopy.hints?.length || !ctx.hintsPort) return null;
    const label = h('span', {}, COPY.hints.available);
    const button = h(
      'button',
      {
        type: 'button',
        class: 'hint-notice',
        hidden: true,
        tabindex: '-1',
        'aria-label': COPY.hints.openHint,
      },
      ornament('castleMark'),
      label,
    );
    const live = ctx.announce ? null : h('span', { class: 'visually-hidden', 'aria-live': 'polite' });
    container.append(button);
    if (live) container.append(live);
    const onClick = () => {
      ctx.hintsPort.requestOpen();
      ctx.requestPause();
    };
    button.addEventListener('click', onClick);
    let visible = false;
    return {
      refreshCopy() {
        button.setAttribute('aria-label', COPY.hints.openHint);
        label.textContent = COPY.hints.available;
      },
      update(frame) {
        const next = Boolean(
          frame.hints?.offered && frame.session.phase === 'alive' && ctx.hintsPort.isNoticeEnabled(),
        );
        if (next === visible) return;
        visible = next;
        button.hidden = !visible;
        if (visible) {
          if (ctx.announce) ctx.announce(COPY.hints.availableAria);
          else live.textContent = COPY.hints.availableAria;
        } else if (live) live.textContent = '';
      },
      dispose() {
        button.removeEventListener('click', onClick);
        button.remove();
        live?.remove();
      },
    };
  },
};
