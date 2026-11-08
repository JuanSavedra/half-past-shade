import { h, ornament } from '../dom.js';

export const screens = ['credits'];
export const presentation = { hud: 'hidden' };

export function mount(root, props, api) {
  const copy = props.copy.credits;
  const back = h(
    'button',
    { type: 'button', class: 'menu-button credits-back', dataset: { focusKey: 'back' } },
    ornament('profileBack'),
    h('span', {}, copy.back),
  );
  const panel = h(
    'div',
    {
      class: 'panel credits-panel',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'credits-heading',
    },
    h(
      'div',
      { class: 'credits-content', lang: 'pt-BR' },
      h(
        'header',
        { class: 'credits-heading' },
        ornament('creditsSun'),
        h(
          'div',
          { class: 'credits-heading-title' },
          ornament('creditsLaurel'),
          h('h1', { id: 'credits-heading' }, copy.heading),
          ornament('creditsLaurel'),
        ),
      ),
      h(
        'div',
        { class: 'credits-names' },
        copy.names.map((name) => h('p', {}, name)),
      ),
      ornament('flourish'),
      h('p', { class: 'credits-jam' }, copy.jam),
    ),
    back,
  );
  root.append(panel);
  const onBack = () => api.dispatch({ type: 'back' });
  const onKeydown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) api.dispatch({ type: 'confirm' });
  };
  back.addEventListener('click', onBack);
  root.addEventListener('keydown', onKeydown);
  back.focus({ preventScroll: true });
  return {
    update() {},
    nav(nav) {
      if (nav.back || nav.confirm) api.dispatch({ type: nav.back ? 'back' : 'confirm' });
      else if (nav.vertical) root.scrollBy({ top: nav.vertical * 64 });
      return true;
    },
    unmount() {
      back.removeEventListener('click', onBack);
      root.removeEventListener('keydown', onKeydown);
      panel.remove();
    },
  };
}
