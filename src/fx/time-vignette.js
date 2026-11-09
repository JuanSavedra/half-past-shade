import { TIME_VIGNETTE as FX } from '../config.js';
import { hasEvent } from '../game/events.js';

const CLEARING_EVENTS = ['reset', 'died', 'completed'];
const NEUTRAL = Object.freeze({ direction: 0, blocked: false });

/** Presentation only; reads the resolved direction, including toggle-mode input.
 * @param {import('../types.js').Session} session @param {number} timeDirection
 * @param {import('../types.js').SessionEvent[]} events
 */
export function resolveTimeFeedback(session, timeDirection, events = []) {
  if (session.phase !== 'alive' || CLEARING_EVENTS.some((type) => hasEvent(events, type))) return NEUTRAL;
  const direction = timeDirection === 1 ? 1 : timeDirection === -1 ? -1 : 0;
  const limit = session.clock.limit ?? null;
  return { direction, blocked: (direction === 1 && limit === 'max') || (direction === -1 && limit === 'min') };
}

export function createTimeVignette(canvas) {
  const element = document.createElement('div');
  element.className = 'time-vignette';
  element.setAttribute('aria-hidden', 'true');
  for (const [key, value] of Object.entries({
    '--vignette-forward': FX.forwardColor,
    '--vignette-rewind': FX.rewindColor,
    '--vignette-inner': `${FX.innerStop * 100}%`,
    '--vignette-pulse-seconds': `${FX.pulseSeconds}s`,
    '--vignette-pulse-scale': String(FX.pulseScale),
  }))
    element.style.setProperty(key, value);
  // Index 0 is advance (+1), index 1 is rewind (-1).
  const layers = ['forward', 'rewind'].map((direction) => {
    const layer = document.createElement('div');
    layer.className = `time-vignette__layer is-${direction}`;
    element.append(layer);
    return layer;
  });
  canvas.after(element);
  const levels = [0, 0],
    lastOpacity = ['', ''],
    lastShown = [false, false];
  let lastClasses = '',
    disposed = false;
  function paint(blocked = false) {
    for (let i = 0; i < layers.length; i++) {
      // A layer at zero leaves the render tree, so only the visible direction composites and pulses.
      const shown = levels[i] > 0;
      if (shown !== lastShown[i]) {
        layers[i].classList.toggle('is-shown', shown);
        lastShown[i] = shown;
      }
      const opacity = levels[i].toFixed(3);
      if (opacity !== lastOpacity[i]) {
        layers[i].style.opacity = opacity;
        lastOpacity[i] = opacity;
      }
    }
    const classes = `time-vignette${levels[0] > 0 || levels[1] > 0 ? ' is-active' : ''}${blocked ? ' is-blocked' : ''}`;
    if (classes !== lastClasses) {
      element.className = classes;
      lastClasses = classes;
    }
  }
  function reset() {
    levels[0] = levels[1] = 0;
    paint();
  }
  reset();
  return {
    update({ direction, blocked, deltaSeconds, instant = false }) {
      if (disposed) return;
      const peak = FX.maxOpacity * (blocked ? FX.blockedFactor : 1);
      for (let i = 0; i < levels.length; i++) {
        const level = levels[i];
        const target = direction === (i === 0 ? 1 : -1) ? peak : 0;
        if (level === target) continue;
        const rate = target > level ? FX.fadeInRate : FX.fadeOutRate;
        const next = instant ? target : level + (target - level) * (1 - Math.exp(-rate * Math.max(0, deltaSeconds)));
        levels[i] = Math.abs(next - target) < 0.002 ? target : next;
      }
      paint(blocked);
    },
    reset,
    dispose() {
      if (disposed) return;
      disposed = true;
      element.remove();
    },
  };
}
