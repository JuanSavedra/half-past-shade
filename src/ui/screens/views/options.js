import { h, ornament, setText } from '../dom.js';
import { initialFocusIndex, nextFocusIndex, resolveMenuNav } from '../navigation.js';
import { formatBinding } from '../../../input/binding-labels.js';
import { SETTINGS, CRT } from '../../../config.js';
import { resolveCrtEnabled } from '../../../fx/crt-settings.js';
import { mountRemapping } from '../remapping.js';
import { applyBindingOverrides } from '../../../input/bindings.js';
import { LANGUAGE_NAMES, LOCALES } from '../../../i18n.js';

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
  const languages = new Map();
  const categories = Object.keys(copy.tabs);
  const tabs = new Map();
  const pages = new Map();
  let activeTab = 'general';
  const panel = h(
    'div',
    { class: 'panel options-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'options-title' },
    h('header', { class: 'options-heading' }, ornament('castleMark'), h('h2', { id: 'options-title' }, copy.title)),
  );
  const tabList = h('div', {
    class: 'options-tabs',
    role: 'tablist',
    'aria-label': copy.tabsLabel,
    'aria-orientation': 'vertical',
  });
  const narrow = window.matchMedia('(max-width: 700px)');
  const syncOrientation = () => tabList.setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical');
  syncOrientation();
  narrow.addEventListener('change', syncOrientation);
  disposers.push(() => narrow.removeEventListener('change', syncOrientation));
  const content = h('div', { class: 'options-content' });
  const sidebar = h('aside', { class: 'options-sidebar' }, tabList, ornament('castleMap'));
  panel.append(h('div', { class: 'options-layout' }, sidebar, content));
  const icons = {
    general: 'titleOptions',
    audio: 'optionsAudio',
    controls: 'optionsControls',
    video: 'optionsVideo',
    accessibility: 'optionsAccessibility',
  };
  for (const category of categories) {
    const tab = h(
      'button',
      {
        type: 'button',
        class: 'menu-button options-tab',
        role: 'tab',
        id: `options-tab-${category}`,
        'aria-controls': `options-page-${category}`,
        dataset: { focusKey: `tab-${category}`, category },
      },
      ornament(icons[category]),
      h('span', {}, copy.tabs[category]),
    );
    const page = h('section', {
      class: 'options-page',
      role: 'tabpanel',
      id: `options-page-${category}`,
      'aria-labelledby': tab.id,
      dataset: { category },
    });
    tabs.set(category, tab);
    pages.set(category, page);
    tabList.append(tab);
    content.append(page);
    listen(tab, 'click', () => selectTab(category));
  }
  root.append(panel);
  let radioGroup;
  let timeLabel;
  let timeHint;

  function listen(element, type, listener) {
    element.addEventListener(type, listener);
    disposers.push(() => element.removeEventListener(type, listener));
  }
  function fieldset(label, category) {
    const field = h('fieldset', { class: 'options-group' }, h('legend', {}, label));
    pages.get(category).append(field);
    return field;
  }
  function row(key, element, focusTarget) {
    element.dataset.optionRow = key;
    rows.push({
      key,
      focusable: true,
      category: element.closest('[role="tabpanel"]')?.dataset.category ?? null,
      focus() {
        focusTarget().focus({ preventScroll: true });
        element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      },
    });
  }
  function button(attrs, label) {
    return h('button', { type: 'button', class: 'menu-button', ...attrs }, label);
  }

  const languageField = fieldset(copy.language, 'general');
  const languageGroup = h('div', {
    role: 'radiogroup',
    class: 'option-languages',
    'aria-label': copy.language,
  });
  for (const locale of LOCALES) {
    const control = button(
      { role: 'radio', lang: locale, dataset: { focusKey: `locale-${locale}` } },
      LANGUAGE_NAMES[locale],
    );
    listen(control, 'click', () => service.update({ locale }));
    languages.set(locale, control);
    languageGroup.append(control);
  }
  languageField.append(languageGroup);
  row('locale', languageGroup, () => languages.get(service.get().locale));

  if (SETTINGS.rows.shiftMode) {
    const field = fieldset(copy.controlsGroup, 'controls');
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
    const field = fieldset(copy.audioGroup, 'audio');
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
  if (SETTINGS.rows.hintNotice)
    toggle(fieldset(copy.hintsGroup, 'general'), 'hintNotice', copy.hintNotice, copy.hintNoticeHint);
  if (SETTINGS.rows.highContrast || SETTINGS.rows.crt) {
    if (SETTINGS.rows.highContrast)
      toggle(fieldset(copy.tabs.accessibility, 'accessibility'), 'highContrast', copy.highContrast);
    if (SETTINGS.rows.crt) toggle(fieldset(copy.displayGroup, 'video'), 'crt', copy.crt);
  }

  const remapping = mountRemapping(
    pages.get('controls'),
    service,
    copy.remapping,
    props.copy.bindings,
    api.announce,
    props.onInputFrame,
  );
  const bindingHeader = h(
    'div',
    { class: 'binding-header', 'aria-hidden': 'true' },
    h('span', {}, copy.bindingAction),
    h('span', {}, copy.remapping.keyboard),
    h('span', {}, copy.remapping.gamepad),
  );
  remapping.element.querySelector('.binding-row')?.before(bindingHeader);
  row('bindings', remapping.element, () => ({ focus: remapping.focus }));
  const back = button({ class: 'menu-button options-back', dataset: { focusKey: 'back' } }, copy.back);
  panel.append(h('footer', { class: 'options-footer' }, h('p', {}, copy.savedAutomatically), back));
  row('back', back, () => back);
  listen(back, 'click', () => api.dispatch({ type: 'back' }));

  function render() {
    currentProps = { ...currentProps, bindings: applyBindingOverrides(service.get().bindings) };
    const settings = service.get();
    for (const [locale, control] of languages) {
      const selected = locale === settings.locale;
      control.setAttribute('aria-checked', String(selected));
      control.tabIndex = selected ? 0 : -1;
    }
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
  function activeRows() {
    return rows.filter((item) => item.category === null || item.category === activeTab);
  }
  function selectTab(category, focus = true) {
    if (category !== activeTab) remapping.cancelCapture();
    activeTab = category;
    for (const [key, tab] of tabs) {
      const selected = key === category;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      pages.get(key).hidden = !selected;
    }
    if (focus) {
      tabs.get(category).focus({ preventScroll: true });
      tabs.get(category).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    content.scrollTop = 0;
  }
  function move(delta) {
    const key = document.activeElement.closest('[data-option-row]')?.dataset.optionRow;
    const available = activeRows();
    available[
      nextFocusIndex(
        available,
        available.findIndex((item) => item.key === key),
        delta,
      )
    ].focus();
  }
  function nav(nav) {
    if (remapping.capturing()) return true;
    if (document.activeElement.closest('[role="tablist"]')) {
      if (nav.back) return false;
      const direction = narrow.matches ? nav.horizontal : nav.vertical;
      if (direction)
        selectTab(categories[(categories.indexOf(activeTab) + direction + categories.length) % categories.length]);
      if ((!narrow.matches && nav.horizontal > 0) || (narrow.matches && nav.vertical > 0) || nav.confirm)
        activeRows()[0]?.focus();
      return true;
    }
    if (
      nav.horizontal < 0 &&
      !radioGroup?.contains(document.activeElement) &&
      !languageGroup.contains(document.activeElement) &&
      !document.activeElement.closest('.remapping') &&
      !(document.activeElement instanceof HTMLInputElement)
    ) {
      tabs.get(activeTab).focus({ preventScroll: true });
      return true;
    }
    if (document.activeElement.closest('.remapping') && nav.vertical) {
      const controls = [...pages.get(activeTab).querySelectorAll('button:not(:disabled),input')].filter(
        (e) => e.tabIndex >= 0,
      );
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
    if (nav.horizontal && languageGroup.contains(document.activeElement)) {
      const index = LOCALES.indexOf(service.get().locale);
      service.update({ locale: LOCALES[(index + nav.horizontal + LOCALES.length) % LOCALES.length] });
      return true;
    }
    return false;
  }
  listen(panel, 'keydown', (event) => {
    if (event.target.getAttribute('role') === 'tab' && ['Home', 'End'].includes(event.key)) {
      event.preventDefault();
      selectTab(event.key === 'Home' ? categories[0] : categories.at(-1));
      return;
    }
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
  const remembered = props.focusKey?.startsWith('locale-')
    ? 'locale'
    : props.focusKey?.startsWith('shift-')
      ? 'shift'
      : props.focusKey?.startsWith('binding-')
        ? 'bindings'
        : props.focusKey;
  const rememberedRow = rows.find((item) => item.key === remembered);
  const rememberedTab = remembered?.startsWith('tab-') ? remembered.slice(4) : rememberedRow?.category;
  selectTab(categories.includes(rememberedTab) ? rememberedTab : 'general', false);
  if (rememberedRow) activeRows()[initialFocusIndex(activeRows(), remembered)].focus();
  else tabs.get(activeTab).focus({ preventScroll: true });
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
