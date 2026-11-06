import { h } from '../dom.js';
import { createMenuList } from '../menu-list.js';

export const screens = ['paused'];
export const presentation = { hud: 'inert' };

export function mount(root, props, api) {
  const copy = props.copy.pause;
  const panel = h(
    'div',
    { class: 'panel pause-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-heading' },
    h('h2', { id: 'pause-heading' }, copy.heading),
  );
  root.append(panel);
  let menu;
  let signature = '';
  function update(next) {
    const keys = [
      'resume',
      'restart',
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
    // Progressive hints will insert their item between Restart and Options.
    menu = createMenuList(
      panel,
      keys.map((key) => ({ key, label: copy[key], onActivate: () => api.dispatch({ type: events[key] }) })),
      { focusKey },
    );
    signature = keys.join(',');
    menu.focusInitial();
  }
  update(props);
  return {
    update,
    unmount() {
      menu.dispose();
      panel.remove();
    },
  };
}
