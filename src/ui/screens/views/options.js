import { h, setText } from '../dom.js';
import { initialFocusIndex, nextFocusIndex, resolveMenuNav } from '../navigation.js';
import { formatBinding } from '../../../input/binding-labels.js';
import { SETTINGS, CRT } from '../../../config.js';
import { resolveCrtEnabled } from '../../../fx/crt-settings.js';
import { mountRemapping } from '../remapping.js';
import { applyBindingOverrides } from '../../../input/bindings.js';

export const screens = ['options'];
export const presentation = { hud: 'hidden' };

export function mount(root, props, api) {
  let currentProps = props;
  const service = props.settingsService;
  const copy = props.copy.options;
  const rows = [];
  const disposers = [];
  const radios = new Map();
  const sliders = new Map();
  const switches = new Map();
  const panel = h(
    'div',
    { class: 'panel options-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'options-title' },
    h('h2', { id: 'options-title' }, copy.title),
  );
  root.append(panel);
  let radioGroup;
  let timeLabel;
  let timeHint;

  function listen(element, type, listener) {
    element.addEventListener(type, listener);
    disposers.push(() => element.removeEventListener(type, listener));
  }
  function fieldset(label) {
    const field = h('fieldset', { class: 'options-group' }, h('legend', {}, label));
    panel.append(field);
    return field;
  }
  function row(key, element, focusTarget) {
    element.dataset.optionRow = key;
    rows.push({
      key,
      focusable: true,
      focus() {
        focusTarget().focus({ preventScroll: true });
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
    });
  }
  function button(attrs, label) {
    return h('button', { type: 'button', class: 'menu-button', ...attrs }, label);
  }

  if (SETTINGS.rows.shiftMode) {
    const field = fieldset(copy.controlsGroup);
    timeLabel = h('p', { id: 'options-time-label', class: 'option-label' });
    timeHint = h('p', { id: 'options-time-hint', class: 'option-hint' });
    radioGroup = h('div', {
      role: 'radiogroup',
      class: 'option-radio-group',
      'aria-labelledby': 'options-time-label',
      'aria-describedby': 'options-time-hint',
    });
    for (const [mode, label] of [
      ['hold', copy.shiftHold],
      ['toggle', copy.shiftToggle],
    ]) {
      const radio = button({ role: 'radio', dataset: { focusKey: `shift-${mode}` } }, label);
      listen(radio, 'click', () => service.update({ shiftMode: mode }));
      radios.set(mode, radio);
      radioGroup.append(radio);
    }
    const control = h('div', {}, timeLabel, radioGroup, timeHint);
    field.append(control);
    row('shift', control, () => radios.get(service.get().shiftMode));
  }

  if (SETTINGS.rows.volume) {
    const field = fieldset(copy.audioGroup);
    for (const [key, label] of [
      ['master', copy.masterVolume],
      ['music', copy.musicVolume],
      ['sfx', copy.sfxVolume],
      ['ambience', copy.ambienceVolume],
    ]) {
      const id = `option-volume-${key}`;
      const input = h('input', {
        type: 'range',
        id,
        min: '0',
        max: '100',
        step: SETTINGS.volumeStepPercent,
        dataset: { focusKey: id },
      });
      const output = h('output', { for: id });
      const control = h('div', { class: 'option-volume' }, h('label', { for: id }, label), output, input);
      field.append(control);
      row(id, control, () => input);
      sliders.set(key, { input, output });
      listen(input, 'input', () => service.update({ volumes: { [key]: Number(input.value) / 100 } }));
    }
  }

  function toggle(field, key, label, hint) {
    const state = h('span', { class: 'option-value', 'aria-hidden': 'true' });
    const control = button(
      { role: 'switch', dataset: { focusKey: key }, 'aria-describedby': hint ? `option-${key}-hint` : null },
      [h('span', {}, label), state],
    );
    const wrapper = h('div', {}, control);
    if (hint) wrapper.append(h('p', { id: `option-${key}-hint`, class: 'option-hint' }, hint));
    field.append(wrapper);
    row(key, wrapper, () => control);
    switches.set(key, { control, state });
    listen(control, 'click', () => service.update({ [key]: !switchValue(service.get(), key) }));
  }
  function switchValue(settings, key) {
    return key === 'crt'
      ? resolveCrtEnabled({ setting: settings.crt, buildDefault: CRT.enabledByDefault })
      : (settings[key] ?? false);
  }
  if (SETTINGS.rows.hintNotice) toggle(fieldset(copy.hintsGroup), 'hintNotice', copy.hintNotice, copy.hintNoticeHint);
  if (SETTINGS.rows.highContrast || SETTINGS.rows.crt) {
    const field = fieldset(copy.displayGroup);
    if (SETTINGS.rows.highContrast) toggle(field, 'highContrast', copy.highContrast);
    if (SETTINGS.rows.crt) toggle(field, 'crt', copy.crt);
  }

  const remapping = mountRemapping(
    panel,
    service,
    copy.remapping,
    props.copy.bindings,
    api.announce,
    props.onInputFrame,
  );
  row('bindings', remapping.element, () => ({ focus: remapping.focus }));
  const back = button({ class: 'menu-button options-back', dataset: { focusKey: 'back' } }, copy.back);
  panel.append(back);
  row('back', back, () => back);
  listen(back, 'click', () => api.dispatch({ type: 'back' }));

  function render() {
    currentProps = { ...currentProps, bindings: applyBindingOverrides(service.get().bindings) };
    const settings = service.get();
    if (radioGroup) {
      const label = (action) => {
        const binding = currentProps.bindings[action].find((entry) => entry.device === 'keyboard');
        return binding ? formatBinding(binding, currentProps.copy.bindings) : currentProps.copy.bindings.unbound;
      };
      const interpolate = (text) =>
        text.replace('{advance}', label('timeAdvance')).replace('{rewind}', label('timeRewind'));
      setText(timeLabel, interpolate(copy.shiftMode));
      setText(timeHint, interpolate(settings.shiftMode === 'toggle' ? copy.shiftToggleHint : copy.shiftHoldHint));
      for (const [mode, radio] of radios) {
        radio.setAttribute('aria-checked', String(mode === settings.shiftMode));
        radio.tabIndex = mode === settings.shiftMode ? 0 : -1;
      }
      if (radioGroup.contains(document.activeElement)) radios.get(settings.shiftMode).focus({ preventScroll: true });
    }
    for (const [key, { input, output }] of sliders) {
      const percent = Math.round(settings.volumes[key] * 100);
      if (input.value !== String(percent)) input.value = String(percent);
      setText(output, copy.percent.replace('{value}', String(percent)));
    }
    for (const [key, { control, state }] of switches) {
      const on = switchValue(settings, key);
      control.setAttribute('aria-checked', String(on));
      setText(state, on ? copy.on : copy.off);
    }
  }
  function move(delta) {
    const key = document.activeElement.closest('[data-option-row]')?.dataset.optionRow;
    rows[
      nextFocusIndex(
        rows,
        rows.findIndex((item) => item.key === key),
        delta,
      )
    ].focus();
  }
  function nav(nav) {
    if (remapping.capturing()) return true;
    if (document.activeElement.closest('.remapping') && nav.vertical) {
      const controls = [...panel.querySelectorAll('button:not(:disabled),input')].filter((e) => e.tabIndex >= 0);
      controls[(controls.indexOf(document.activeElement) + nav.vertical + controls.length) % controls.length].focus();
      return true;
    }
    if (nav.back) return false;
    if (nav.vertical) {
      move(nav.vertical);
      return true;
    }
    if (nav.horizontal && radioGroup?.contains(document.activeElement)) {
      service.update({ shiftMode: service.get().shiftMode === 'hold' ? 'toggle' : 'hold' });
      radios.get(service.get().shiftMode).focus({ preventScroll: true });
      return true;
    }
    return false;
  }
  listen(panel, 'keydown', (event) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      api.dispatch({ type: 'back' });
      return;
    }
    // The shared keyboard source leaves editable controls alone. Ranges forward only menu navigation;
    // left/right arrows retain native slider behavior, and Tab retains its native focus order.
    if (event.target instanceof HTMLInputElement && event.target.type === 'range') {
      const intent = resolveMenuNav(
        { keys: { down: new Set(), pressed: new Set([event.code]) } },
        currentProps.bindings,
      );
      if (intent.back || intent.vertical) {
        event.preventDefault();
        event.stopPropagation();
        if (intent.back) api.dispatch({ type: 'back' });
        else nav(intent);
      } else if (intent.horizontal && !['ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
        event.target.value = String(Number(event.target.value) + intent.horizontal * SETTINGS.volumeStepPercent);
        event.target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  });

  const unsubscribe = service.subscribe(render);
  render();
  const remembered = props.focusKey?.startsWith('shift-') ? 'shift' : props.focusKey;
  rows[initialFocusIndex(rows, remembered)].focus();
  return {
    update(next) {
      currentProps = next;
      render();
    },
    nav,
    unmount() {
      remapping.dispose();
      unsubscribe();
      for (const dispose of disposers) dispose();
      panel.remove();
    },
  };
}
