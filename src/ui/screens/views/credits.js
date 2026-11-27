import { h, ornament } from '../dom.js';
import { AUDIO_CREDITS } from '../../credits-audio.js';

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
  const audioGroup = (category, heading) =>
    h(
      'section',
      { class: 'credits-audio-group', 'aria-labelledby': `credits-${category}-heading` },
      h('h3', { id: `credits-${category}-heading` }, heading),
      h(
        'ul',
        {},
        AUDIO_CREDITS.filter((sound) => sound.category === category).map((sound) =>
          h(
            'li',
            {},
            h('span', { class: 'credits-audio-name', lang: 'en-US' }, sound.name),
            h(
              'a',
              {
                href: sound.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                lang: 'en-US',
                'aria-label': `${sound.name} — ${sound.author} · Freesound`,
              },
              h('span', { class: 'credits-audio-author' }, sound.author),
              h('span', { class: 'credits-audio-source' }, 'Freesound ↗'),
            ),
          ),
        ),
      ),
    );
  const content = h(
    'div',
    { class: 'credits-content' },
    h(
      'div',
      { class: 'credits-names' },
      copy.names.map((name) => h('p', {}, name)),
    ),
    ornament('flourish'),
    h(
      'section',
      { class: 'credits-audio', 'aria-labelledby': 'credits-audio-heading' },
      h('h2', { id: 'credits-audio-heading' }, copy.audioHeading),
      audioGroup('music', copy.musicHeading),
      audioGroup('effects', copy.effectsHeading),
      audioGroup('ambience', copy.ambienceHeading),
    ),
    h(
      'footer',
      { class: 'credits-dedication', lang: 'pt-BR' },
      ornament('flourish'),
      h('p', { class: 'credits-jam' }, copy.jam),
    ),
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
      'header',
      { class: 'credits-heading', lang: 'pt-BR' },
      ornament('creditsSun'),
      h(
        'div',
        { class: 'credits-heading-title' },
        ornament('creditsLaurel'),
        h('h1', { id: 'credits-heading' }, copy.heading),
        ornament('creditsLaurel'),
      ),
    ),
    content,
    back,
  );
  root.append(panel);
  const onBack = () => api.dispatch({ type: 'back' });
  const onKeydown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) {
      const link = event.target.closest('a[href]');
      if (link) link.click();
      else api.dispatch({ type: 'confirm' });
    }
  };
  back.addEventListener('click', onBack);
  root.addEventListener('keydown', onKeydown);
  back.focus({ preventScroll: true });
  return {
    update() {},
    nav(nav) {
      if (nav.back) api.dispatch({ type: 'back' });
      else if (nav.confirm) {
        const active = document.activeElement;
        if (active instanceof HTMLAnchorElement && panel.contains(active)) active.click();
        else api.dispatch({ type: 'confirm' });
      } else if (nav.vertical) content.scrollBy({ top: nav.vertical * 64 });
      return true;
    },
    unmount() {
      back.removeEventListener('click', onBack);
      root.removeEventListener('keydown', onKeydown);
      panel.remove();
    },
  };
}
