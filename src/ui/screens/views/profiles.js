import { h, ornament, setText } from '../dom.js';
import { profileHeading, profileFooter } from '../profile-presentation.js';
import { createMenuList } from '../menu-list.js';
import { openConfirmDialog } from '../../confirm-dialog.js';
import { countCompletedStages, listProfiles } from '../../../game/progress.js';
import { profileIdOf, slotOfProfileId } from '../../../app/save-effects.js';

export const screens = ['profiles'];
export const presentation = { hud: 'hidden' };
const format = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));

export function mount(root, props, api) {
  const copy = props.copy.profile;
  const dateFormat = new Intl.DateTimeFormat(props.copy.locale, { dateStyle: 'medium' });
  const list = h('ol', { class: 'profile-slots' });
  const notice = h('p', { class: 'save-notice', role: 'status' });
  const panel = h(
    'div',
    { class: 'panel profiles-panel', role: 'region', 'aria-labelledby': 'profiles-title' },
    profileHeading('profiles-title', copy.slotsTitle),
    list,
  );
  const back = h(
    'button',
    {
      type: 'button',
      class: 'menu-button profile-back',
      dataset: { focusKey: 'back', profileRow: '3' },
      on: { click: () => api.dispatch({ type: 'back' }) },
    },
    ornament('profileBack'),
    copy.back,
  );
  panel.append(profileFooter(back), notice);
  root.append(panel);
  let menus = [];
  let save = null;
  let dialog = null;
  let confirming = null;

  function focus(key) {
    const buttons = [...panel.querySelectorAll('button')];
    const primaryKey = key?.replace('-delete', '-primary');
    (
      buttons.find((button) => button.dataset.focusKey === key) ??
      buttons.find((button) => button.dataset.focusKey === primaryKey) ??
      buttons[0]
    )?.focus({ preventScroll: true });
  }

  function update(next) {
    const previousConfirm = confirming;
    const requestedConfirm = next.state.confirm?.kind === 'deleteProfile' ? next.state.confirm.profileId : null;
    let focusKey = panel.contains(document.activeElement) ? document.activeElement.dataset.focusKey : next.focusKey;
    if (dialog && requestedConfirm !== confirming) {
      dialog.close();
      dialog = null;
      focusKey = `slot-${slotOfProfileId(confirming)}-delete`;
    }
    if (save !== next.save) {
      for (const menu of menus) menu.dispose();
      menus = [];
      list.replaceChildren();
      save = next.save;
      for (const { slot, profile } of listProfiles(save)) {
        const label = format(copy.slotLabel, { n: slot + 1 });
        const row = h(
          'li',
          {
            class: 'profile-slot',
            dataset: {
              profileRow: String(slot),
              occupied: String(Boolean(profile)),
              current: String(Boolean(profile && save.activeSlot === slot)),
            },
          },
          h('p', { class: 'slot-label' }, label),
          ornament('profileScenery'),
        );
        const summary = h('span', { class: 'profile-summary' });
        const details = h('span', { class: 'profile-details' });
        summary.append(
          h('span', { class: 'profile-avatar' }, ornament(profile ? 'profileCreature' : 'profilePlus')),
          details,
        );
        if (profile) {
          const name = h('span', { class: 'profile-name' }, profile.name);
          details.append(
            h('span', { class: 'profile-name-line' }, name),
            h(
              'span',
              { class: 'profile-progress' },
              format(copy.stagesCompleted, {
                done: countCompletedStages(profile, next.order),
                total: next.order.length,
              }),
            ),
            h(
              'span',
              { class: 'profile-date' },
              Number.isFinite(Date.parse(profile.lastPlayedAt))
                ? format(copy.lastPlayed, { date: dateFormat.format(new Date(profile.lastPlayedAt)) })
                : copy.neverPlayed,
            ),
          );
          if (save.activeSlot === slot)
            name.after(h('span', { class: 'profile-current' }, ornament('profileCrown'), copy.current));
        } else
          details.append(
            h('span', { class: 'profile-name' }, copy.newProfile),
            h('span', { class: 'profile-date' }, copy.emptySlot),
          );
        const items = [
          {
            key: `slot-${slot}-primary`,
            className: 'profile-primary',
            label: summary,
            ariaLabel: profile ? format(copy.select, { name: profile.name }) : `${label}: ${copy.newProfile}`,
            onActivate: () =>
              api.dispatch(
                profile
                  ? { type: 'selectProfile', profileId: profileIdOf(slot) }
                  : { type: 'newProfile', slotIndex: slot },
              ),
          },
        ];
        if (profile)
          items.push({
            key: `slot-${slot}-delete`,
            label: [ornament('profileTrash'), h('span', {}, copy.delete)],
            className: 'profile-delete',
            ariaLabel: format(copy.deleteAria, { n: slot + 1 }),
            onActivate: () => api.dispatch({ type: 'deleteProfile', profileId: profileIdOf(slot) }),
          });
        menus.push(createMenuList(row, items, { role: 'group', roving: false }));
        list.append(row);
      }
      const preferred = save.activeSlot ?? save.slots.findIndex((profile) => profile !== null);
      focus(focusKey ?? `slot-${Math.max(0, preferred)}-primary`);
    }
    notice.hidden = next.persistent;
    setText(notice, next.persistent ? '' : next.copy.save.memoryOnly);
    confirming = requestedConfirm;
    if (confirming && !dialog) {
      const slot = slotOfProfileId(confirming);
      const profile = slot === null ? null : save.slots[slot];
      if (profile)
        dialog = openConfirmDialog(
          root,
          {
            title: copy.confirmDeleteTitle,
            body: format(copy.confirmDeleteBody, { name: profile.name }),
            confirmLabel: copy.confirmDelete,
            cancelLabel: copy.cancel,
            destructive: true,
          },
          {
            onConfirm: () => api.dispatch({ type: 'confirmYes' }),
            onCancel: () => api.dispatch({ type: 'confirmNo' }),
          },
        );
    }
    if (previousConfirm && !confirming) {
      focus(focusKey);
      if (!save.slots[slotOfProfileId(previousConfirm)]) api.announce(copy.deleted);
    }
  }
  function keydown(event) {
    if (event.key === 'Backspace' && !dialog) {
      event.preventDefault();
      api.dispatch({ type: 'back' });
    }
  }
  root.addEventListener('keydown', keydown);
  update(props);
  return {
    update,
    nav(nav) {
      if (dialog) return dialog.nav(nav);
      if (nav.back || nav.confirm) return false;
      const rows = [...list.children, back];
      const row = document.activeElement.closest('[data-profile-row]');
      const index = Math.max(0, rows.indexOf(row));
      if (nav.vertical) {
        const target = rows[(index + nav.vertical + rows.length) % rows.length];
        (target === back ? back : target.querySelector('button')).focus();
      } else if (nav.horizontal && row && row !== back) {
        const buttons = [...row.querySelectorAll('button')];
        buttons[(buttons.indexOf(document.activeElement) + nav.horizontal + buttons.length) % buttons.length].focus();
      }
      return true;
    },
    unmount() {
      dialog?.close();
      for (const menu of menus) menu.dispose();
      root.removeEventListener('keydown', keydown);
      panel.remove();
    },
  };
}
