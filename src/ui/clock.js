import { CLOCK } from '../config.js';
import { COPY } from './copy.js';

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
      <g data-moon>
        <path class="clock-moon" d="M 4 -8 A 9 9 0 1 0 8 5 A 8 8 0 0 1 4 -8 Z" />
      </g>
    </svg>`;
  parent.append(panel);

  const sun = panel.querySelector('[data-sun]');
  const moon = panel.querySelector('[data-moon]');

  return {
    update(state, advancing) {
      const angle = (state.hour / CLOCK.hoursPerDay) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * 36;
      const y = Math.sin(angle) * 36;
      sun.setAttribute('transform', `translate(${56 - x} ${56 - y})`);
      moon.setAttribute('transform', `translate(${56 + x} ${56 + y})`);
      panel.classList.toggle('is-advancing', advancing);
    },
  };
}
