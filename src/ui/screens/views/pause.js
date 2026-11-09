import { h, ornament } from '../dom.js';
import { createMenuList } from '../menu-list.js';
import { createHintCard } from '../../hint-card.js';

export const screens = ['paused'];
export const presentation = { hud: 'inert' };

export function mount(root, props, api) {
  const copy = props.copy.pause;
  const footer = h('div', { class: 'pause-footer', 'aria-hidden': 'true' }, ornament('flourish'));
  const panel = h(
    'div',
    { class: 'panel pause-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-heading' },
    ...['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) =>
      h('div', { class: `pause-corner ${corner}`, 'aria-hidden': 'true' }, ornament('creditsLaurel')),
    ),
    h(
      'header',
      { class: 'pause-heading' },
      ornament('pauseBanner'),
      h('h2', { id: 'pause-heading' }, copy.heading),
      ornament('flourish'),
    ),
    footer,
  );
  root.append(panel);
  let menu;
  let card = null;
  let currentProps = props;
  const heading = panel.querySelector('h2');
  function closeCard() {
    card?.dispose();
    card = null;
    panel.classList.remove('is-hint');
    heading.id = 'pause-heading';
    heading.textContent = copy.heading;
    menu.element.hidden = false;
    panel.setAttribute('aria-labelledby', 'pause-heading');
    menu.element.querySelector('[data-focus-key="hint"]')?.focus({ preventScroll: true });
  }
  function openCard() {
    if (!currentProps.hints || card) return;
    heading.id = 'hint-heading';
    heading.textContent = currentProps.copy.hints.title;
    panel.classList.add('is-hint');
    menu.element.hidden = true;
    panel.setAttribute('aria-labelledby', 'hint-heading');
    card = createHintCard(panel, {
      port: currentProps.hints,
      copy: currentProps.copy.hints,
      onBack: closeCard,
      showHeading: false,
    });
    panel.append(footer);
  }
  function keydown(event) {
    if (card && event.code === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      closeCard();
    }
  }
  panel.addEventListener('keydown', keydown);
  let signature = '';
  function update(next) {
    currentProps = next;
    const keys = [
      'resume',
      'restart',
      ...(next.hints ? ['hint'] : []),
      ...(next.hasView('options') ? ['options'] : []),
      ...(next.hasView('levelSelect') ? ['castleMap'] : []),
      'quitToTitle',
    ];
    if (signature === keys.join(',')) return;
    const focusKey = menu?.element.querySelector(':focus')?.dataset.focusKey ?? next.focusKey;
    menu?.dispose();
    const events = {
      resume: 'resume',
      restart: 'restart',
      options: 'options',
      castleMap: 'levels',
      quitToTitle: 'quit',
    };
    menu = createMenuList(
      panel,
      keys.map((key) => ({
        key,
        label: [ornament('creditsLaurel'), h('span', {}, copy[key]), ornament('creditsLaurel')],
        ariaLabel: copy[key],
        onActivate: () => (key === 'hint' ? openCard() : api.dispatch({ type: events[key] })),
      })),
      { focusKey },
    );
    panel.insertBefore(menu.element, footer);
    signature = keys.join(',');
    menu.focusInitial();
  }
  update(props);
  if (props.hints?.consumeOpenRequest()) openCard();
  return {
    update,
    nav: (nav) => (card ? card.nav(nav) : false),
    unmount() {
      card?.dispose();
      panel.removeEventListener('keydown', keydown);
      menu.dispose();
      panel.remove();
    },
  };
}
