import { TIME_VIGNETTE as FX } from '../config.js';
import { hasEvent } from '../game/events.js';

/** Presentation only; reads the resolved direction, including toggle-mode input.
 * @param {import('../types.js').Session} session @param {number} timeDirection
 * @param {import('../types.js').SessionEvent[]} events
 */
export function resolveTimeFeedback(session, timeDirection, events = []) {
  if (session.phase !== 'alive' || ['reset', 'died', 'completed'].some((type) => hasEvent(events, type)))
    return { direction: 0, blocked: false };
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
  const layers = ['forward', 'rewind'].map((direction) => {
    const layer = document.createElement('div');
    layer.className = `time-vignette__layer is-${direction}`;
    element.append(layer);
    return layer;
  });
  canvas.after(element);
  let levels = [0, 0],
    lastOpacity = ['', ''],
    lastClasses = '',
    disposed = false;
  function paint(blocked = false) {
    layers.forEach((layer, i) => {
      const opacity = levels[i].toFixed(3);
      if (opacity !== lastOpacity[i]) {
        layer.style.opacity = opacity;
        lastOpacity[i] = opacity;
      }
    });
    const classes = `time-vignette${levels.some((level) => level > 0) ? ' is-active' : ''}${blocked ? ' is-blocked' : ''}`;
    if (classes !== lastClasses) {
      element.className = classes;
      lastClasses = classes;
    }
  }
  function reset() {
    levels = [0, 0];
    paint();
  }
  reset();
  return {
    update({ direction, blocked, deltaSeconds, instant = false }) {
      if (disposed) return;
      const peak = FX.maxOpacity * (blocked ? FX.blockedFactor : 1);
      levels = levels.map((level, i) => {
        const target = direction === (i === 0 ? 1 : -1) ? peak : 0;
        const rate = target > level ? FX.fadeInRate : FX.fadeOutRate;
        const next = instant ? target : level + (target - level) * (1 - Math.exp(-rate * Math.max(0, deltaSeconds)));
        return Math.abs(next - target) < 0.002 ? target : next;
      });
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
