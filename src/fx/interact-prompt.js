import { INTERACT_PROMPT } from '../config.js';
import { findInteractableLamp } from '../game/lamps.js';
import { hasEvent } from '../game/events.js';

const CLEARING_EVENTS = ['reset', 'died', 'completed'];

/** Use the same nearest-lamp query as the session; never decide interaction or safety.
 * @param {import('../types.js').Session} session @param {number} timeDirection
 * @param {import('../types.js').SessionEvent[]} events
 */
export function resolveInteractPrompt(session, timeDirection, events = []) {
  if (session.phase !== 'alive' || timeDirection !== 0 || CLEARING_EVENTS.some((type) => hasEvent(events, type)))
    return null;
  const lamp = findInteractableLamp(session.lamps ?? [], session.player);
  return lamp ? { lampId: lamp.id, x: lamp.x, y: lamp.y, h: lamp.h, active: lamp.active } : null;
}

export function createInteractPrompt(canvas) {
  const element = document.createElement('div'),
    text = document.createElement('span');
  element.className = 'interact-prompt';
  text.className = 'interact-prompt__label';
  element.style.setProperty('--interact-fade-seconds', `${INTERACT_PROMPT.fadeSeconds}s`);
  element.append(text);
  canvas.after(element);
  let previousLabel = '',
    previousPosition = '',
    visible = false,
    disposed = false;
  function reset() {
    element.hidden = true;
    element.classList.remove('is-visible');
    element.setAttribute('aria-hidden', 'true');
    text.textContent = '';
    previousLabel = '';
    visible = false;
  }
  reset();
  return {
    update({ visible: nextVisible, label, left, top }) {
      if (disposed) return;
      if (label !== previousLabel) {
        text.textContent = label;
        previousLabel = label;
      }
      if (nextVisible) {
        const position = `translate(${Math.round(left)}px, ${Math.round(top)}px) translate(-50%, -100%)`;
        if (position !== previousPosition) {
          element.style.transform = position;
          previousPosition = position;
        }
        element.hidden = false;
      }
      if (visible !== nextVisible) {
        visible = nextVisible;
        element.classList.toggle('is-visible', visible);
        element.setAttribute('aria-hidden', String(!visible));
      }
    },
    reset,
    dispose() {
      if (disposed) return;
      disposed = true;
      element.remove();
    },
  };
}
