import { h, ornament, setText } from '../dom.js';
import { profileHeading } from '../profile-presentation.js';
import { firstEmptySlot } from '../../../game/progress.js';
import { defaultProfileName, isValidProfileName } from '../../../save/schema.js';

export const screens = ['profileCreate'];
export const presentation = { hud: 'hidden' };

export function mount(root, props, api) {
  const copy = props.copy.profile;
  const slot = props.state.profileSlot ?? firstEmptySlot(props.save);
  if (slot === null) {
    api.dispatch({ type: 'back' });
    return { update() {}, unmount() {} };
  }
  const input = h('input', {
    id: 'profile-name',
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'words',
    spellcheck: 'false',
    enterkeyhint: 'done',
    placeholder: defaultProfileName(slot),
    'aria-describedby': 'profile-name-hint profile-name-error',
  });
  input.value = defaultProfileName(slot);
  const error = h('p', { id: 'profile-name-error', class: 'profile-error', role: 'alert' });
  const start = h(
    'button',
    { type: 'submit', class: 'menu-button profile-start', dataset: { focusKey: 'start' } },
    ornament('profileBranch'),
    h('span', {}, copy.start),
    ornament('profileBranch'),
  );
  const back = h(
    'button',
    {
      type: 'button',
      class: 'menu-button profile-back',
      dataset: { focusKey: 'back' },
      on: { click: () => api.dispatch({ type: 'back' }) },
    },
    ornament('profileBack'),
    copy.back,
  );
  const form = h(
    'form',
    { novalidate: '' },
    h('label', { for: 'profile-name' }, copy.nameLabel),
    input,
    h('p', { id: 'profile-name-hint', class: 'screen-hint' }, copy.nameHint),
    error,
    h('div', { class: 'profile-actions' }, start, back),
    ornament('flourish'),
  );
  const notice = h('p', { class: 'save-notice', role: 'status' });
  const panel = h(
    'div',
    { class: 'panel profile-create-panel', 'aria-labelledby': 'profile-create-title' },
    profileHeading('profile-create-title', copy.createTitle),
    form,
    notice,
  );
  root.append(panel);
  let submitted = false;
  function clearError() {
    setText(error, '');
    input.removeAttribute('aria-invalid');
  }
  function submit(event) {
    event.preventDefault();
    if (submitted) return;
    if (!isValidProfileName(input.value)) {
      setText(error, copy.errors['too-long']);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    clearError();
    submitted = true;
    start.disabled = true;
    api.dispatch({ type: 'submitName', name: input.value });
  }
  function keydown(event) {
    if (event.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Backspace' && event.target !== input)) {
      event.preventDefault();
      event.stopPropagation();
      api.dispatch({ type: 'back' });
    }
  }
  form.addEventListener('submit', submit);
  input.addEventListener('input', clearError);
  root.addEventListener('keydown', keydown);
  input.focus();
  input.select();
  function update(next) {
    notice.hidden = next.persistent;
    setText(notice, next.persistent ? '' : next.copy.save.memoryOnly);
  }
  update(props);
  return {
    update,
    nav(nav) {
      if (nav.back) return false;
      if (nav.confirm && document.activeElement === input) {
        form.requestSubmit();
        return true;
      }
      if (nav.vertical) {
        const fields = [input, start, back];
        fields[(fields.indexOf(document.activeElement) + nav.vertical + fields.length) % fields.length].focus();
        return true;
      }
      return false;
    },
    unmount() {
      form.removeEventListener('submit', submit);
      input.removeEventListener('input', clearError);
      root.removeEventListener('keydown', keydown);
      panel.remove();
    },
  };
}
