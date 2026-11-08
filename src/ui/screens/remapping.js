import { h, setText } from './dom.js';
import {
  REMAPPABLE_ACTIONS,
  applyBindingOverrides,
  assignBinding,
  clearBinding,
  bindingsForDevice,
  isReservedBinding,
  toBindingOverrides,
  unboundActions,
} from '../../input/bindings.js';
import { keyEventToBinding, detectGamepadCapture } from '../../input/capture.js';
import { formatBinding } from '../../input/binding-labels.js';

export function mountRemapping(container, service, copy, names, announce, onFrame) {
  const field = h('fieldset', { class: 'options-group remapping' }, h('legend', {}, copy.title));
  const warning = h('p', { class: 'option-hint' });
  field.append(warning);
  container.append(field);
  const slots = [];
  let capture = null;
  let previous = null;
  let capturePadId = null;
  let swallow = null;
  let armed = false;
  const map = () => applyBindingOverrides(service.get().bindings);
  function finish() {
    capture = null;
    previous = null;
    capturePadId = null;
    render();
  }
  function apply(result) {
    if (!result.ok) {
      announce(copy.invalid);
      return;
    }
    service.update({ bindings: toBindingOverrides(result.bindings) });
    finish();
    announce(copy.applied);
  }
  function accept(binding) {
    if (!capture) return;
    const result = assignBinding(map(), capture.action, capture.device, capture.slot, binding);
    if (result.ok) {
      swallow = binding.device === 'keyboard' ? binding.code : null;
      apply(result);
    } else announce(copy.invalid);
  }
  function poll(raw) {
    if (!capture || capture.device !== 'gamepad') return;
    const pad = raw.gamepad;
    const next = pad ? { buttons: [...pad.buttons], axes: [...pad.axes] } : null;
    if (pad && capturePadId !== pad.id) {
      capturePadId = pad.id;
      previous = next;
      return;
    }
    if (previous && !next) {
      finish();
      return;
    }
    const binding = detectGamepadCapture(previous, next);
    previous = next;
    if (binding) {
      if ('button' in binding && binding.button === 9) finish();
      else accept(binding);
    }
  }
  function render() {
    const bindings = map();
    setText(
      warning,
      unboundActions(bindings, 'keyboard')
        .map((a) => copy.actions[a])
        .join(', '),
    );
    for (const item of slots) {
      const binding = bindingsForDevice(bindings, item.action, item.device)[item.slot];
      item.button.disabled = Boolean(binding && isReservedBinding(item.action, binding));
      setText(item.button, capture === item ? copy.waiting : binding ? formatBinding(binding, names) : names.unbound);
      item.button.setAttribute(
        'aria-label',
        `${copy.actions[item.action]}, ${item.device}, ${item.slot + 1}: ${item.button.textContent}`,
      );
    }
  }
  for (const action of REMAPPABLE_ACTIONS) {
    const line = h('div', { class: 'binding-row' }, h('p', {}, copy.actions[action]));
    field.append(line);
    for (const device of ['keyboard', 'gamepad']) {
      const group = h('div', { class: 'binding-slots' }, h('span', {}, copy[device]));
      line.append(group);
      for (let slot = 0; slot < 2; slot++) {
        const button = h('button', {
          type: 'button',
          class: 'menu-button',
          dataset: { focusKey: `binding-${action}-${device}-${slot}` },
        });
        const item = { action, device, slot, button };
        slots.push(item);
        button.addEventListener('click', () => {
          finish();
          capture = item;
          render();
          announce(copy.waiting);
        });
        button.addEventListener('keydown', (event) => {
          if (!capture && ['Delete', 'Backspace'].includes(event.key)) {
            event.preventDefault();
            event.stopPropagation();
            apply(clearBinding(map(), action, device, slot));
          }
        });
        group.append(button);
      }
    }
  }
  const restore = h('button', { type: 'button', class: 'menu-button' }, copy.restore);
  field.append(restore);
  restore.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      setText(restore, copy.confirm);
      return;
    }
    service.update({ bindings: {} });
    armed = false;
    setText(restore, copy.restore);
    finish();
  });
  function keydown(event) {
    if (!capture) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.code === 'Escape') {
      finish();
      return;
    }
    if (capture.device === 'keyboard') {
      const binding = keyEventToBinding(event);
      if (binding) accept(binding);
    }
  }
  function keyup(event) {
    if (event.code === swallow) {
      event.stopImmediatePropagation();
      swallow = null;
    }
  }
  function hidden() {
    if (document.hidden) finish();
  }
  function outside(event) {
    if (capture && !capture.button.contains(event.target)) finish();
  }
  window.addEventListener('keydown', keydown, true);
  window.addEventListener('keyup', keyup, true);
  window.addEventListener('blur', finish);
  document.addEventListener('visibilitychange', hidden);
  container.addEventListener('pointerdown', outside);
  const off = service.subscribe(render);
  const offFrame = onFrame?.(({ raw }) => poll(raw));
  render();
  return {
    element: field,
    focus: () => field.querySelector('button:not(:disabled)').focus(),
    capturing: () => Boolean(capture),
    cancelCapture: finish,
    dispose() {
      finish();
      off();
      offFrame?.();
      window.removeEventListener('keydown', keydown, true);
      window.removeEventListener('keyup', keyup, true);
      window.removeEventListener('blur', finish);
      document.removeEventListener('visibilitychange', hidden);
      container.removeEventListener('pointerdown', outside);
      field.remove();
    },
  };
}
