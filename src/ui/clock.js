import { CLOCK } from '../config.js';
import { COPY } from './copy.js';
import { getMoonPhaseOffset } from '../time/moon-phase.js';

const MOON_RADIUS = 8;

export function createClockDisplay(parent) {
  const panel = document.createElement('section');
  panel.className = 'clock';
  panel.setAttribute('role', 'img');
  panel.setAttribute('aria-label', COPY.clock.label);
  panel.innerHTML = `
    <svg class="clock-orbit" viewBox="0 0 112 112" aria-hidden="true">
      <circle class="clock-track" cx="56" cy="56" r="36" />
      <g data-sun>
        <circle class="clock-sun" r="7" />
        <path class="clock-rays" d="M 0 -10 V -13 M 0 10 V 13 M -10 0 H -13 M 10 0 H 13 M -7 -7 L -9 -9 M 7 -7 L 9 -9 M -7 7 L -9 9 M 7 7 L 9 9" />
      </g>
      <defs>
        <mask id="clock-moon-mask">
          <circle r="${MOON_RADIUS}" fill="#fff" />
          <circle data-moon-shade r="${MOON_RADIUS * 1.04}" fill="#000" />
        </mask>
      </defs>
      <g data-moon>
        <circle class="clock-moon-dark" r="${MOON_RADIUS}" />
        <circle class="clock-moon" r="${MOON_RADIUS}" mask="url(#clock-moon-mask)" />
      </g>
    </svg>`;
  parent.append(panel);

  const sun = panel.querySelector('[data-sun]');
  const moon = panel.querySelector('[data-moon]');
  const moonShade = panel.querySelector('[data-moon-shade]');
  let shadeOffset = NaN;
  let moonHidden = false;

  return {
    /**
     * @param {number} hour
     * @param {boolean} advancing
     * @param {import('../types.js').MoonState | null} [moonState] The session's moon; null hides the icon.
     */
    update(hour, advancing, moonState) {
      const angle = (hour / CLOCK.hoursPerDay) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * 36;
      const y = Math.sin(angle) * 36;
      sun.setAttribute('transform', `translate(${56 - x} ${56 - y})`);
      moon.setAttribute('transform', `translate(${56 + x} ${56 + y})`);
      panel.classList.toggle('is-advancing', advancing);
      const hidden = moonState === null;
      if (hidden !== moonHidden) {
        moonHidden = hidden;
        moon.style.display = hidden ? 'none' : '';
      }
      // Cosmetic phase, shared with the night sky's moon disc.
      const offset = moonState ? getMoonPhaseOffset(moonState.phase) * MOON_RADIUS : shadeOffset;
      // Object.is: a moonless stage keeps NaN, which must not rewrite an invalid transform on every frame.
      if (!Object.is(offset, shadeOffset)) {
        shadeOffset = offset;
        moonShade.setAttribute('transform', `translate(${offset.toFixed(2)} 0)`);
      }
    },
  };
}
