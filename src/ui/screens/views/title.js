import { h, ornament } from '../dom.js';
import { createMenuList } from '../menu-list.js';

export const screens = ['title'];
export const presentation = { hud: 'hidden' };

export function mount(root, props, api) {
  const { copy } = props;
  const panel = h(
    'div',
    { class: 'panel title-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'title-heading' },
    ornament('titleSun'),
    h('h1', { id: 'title-heading' }, copy.title),
    ornament('flourish'),
  );
  root.append(panel);
  const targets = { levels: 'levelSelect', options: 'options', profiles: 'profiles', credits: 'credits' };
  let menu;
  let signature = '';
  function update(next) {
    const keys = ['play', ...Object.keys(targets).filter((key) => next.hasView(targets[key]))];
    if (signature === keys.join(',')) return;
    const focusKey = menu?.element.querySelector(':focus')?.dataset.focusKey ?? next.focusKey;
    menu?.dispose();
    menu = createMenuList(
      panel,
      keys.map((key) => ({
        key,
        label: [ornament(`title${key[0].toUpperCase()}${key.slice(1)}`), h('span', {}, copy.menu[key])],
        ariaLabel: copy.menu[key],
        className: key === 'play' ? 'title-play' : '',
        onActivate: () => {
          api.gesture.fire();
          api.dispatch({ type: key });
        },
      })),
      { focusKey },
    );
    signature = keys.join(',');
    menu.focusInitial();
  }
  update(props);
  return {
    update,
    nav: (nav) => nav.back,
    unmount() {
      menu.dispose();
      panel.remove();
    },
  };
}
