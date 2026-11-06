import { h } from '../dom.js';
import { createMenuList } from '../menu-list.js';
import { continueStageId, getActiveProfile } from '../../../game/progress.js';

// Keep existing-profile selection usable until PRO-05 replaces this panel with the castle map.
export const screens = ['levelSelect'];
export const presentation = { hud: 'hidden' };

export function mount(root, props, api) {
  const copy = props.copy.profile;
  const profile = getActiveProfile(props.save);
  const stageId = continueStageId(profile, props.order);
  const panel = h(
    'div',
    { class: 'panel', 'aria-labelledby': 'continue-title' },
    h('h2', { id: 'continue-title' }, copy.continueTitle),
    h('p', { class: 'profile-name' }, profile?.name ?? ''),
  );
  root.append(panel);
  const menu = createMenuList(
    panel,
    [
      {
        key: 'continue',
        label: copy.continue,
        disabled: stageId === null,
        onActivate: () => api.dispatch({ type: 'chooseStage', stageId }),
      },
      { key: 'back', label: copy.back, onActivate: () => api.dispatch({ type: 'back' }) },
    ],
    { focusKey: props.focusKey },
  );
  menu.focusInitial();
  return {
    update() {},
    unmount() {
      menu.dispose();
      panel.remove();
    },
  };
}
