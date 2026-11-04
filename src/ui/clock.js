import { CLOCK } from '../config.js';
import { COPY } from './copy.js';

export function formatClock(hour) {
  const totalMinutes = Math.floor(hour * 60) % (CLOCK.hoursPerDay * 60);
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function createClockDisplay(parent) {
  const panel = document.createElement('section');
  panel.className = 'clock';
  panel.setAttribute('aria-label', COPY.clock.label);
  panel.innerHTML = `
    <svg class="clock-orbit" viewBox="0 0 144 112" aria-hidden="true">
      <path class="clock-day" d="M 24 56 A 48 48 0 0 1 120 56 Z" />
      <path class="clock-night" d="M 24 56 A 48 48 0 0 0 120 56 Z" />
      <circle class="clock-track" cx="72" cy="56" r="36" />
      <path class="clock-horizon" d="M 14 56 H 130" />
      <circle class="clock-center" cx="72" cy="56" r="2" />
      <g data-sun>
        <circle class="clock-sun" r="7" />
        <path class="clock-rays" d="M 0 -10 V -13 M 0 10 V 13 M -10 0 H -13 M 10 0 H 13 M -7 -7 L -9 -9 M 7 -7 L 9 -9 M -7 7 L -9 9 M 7 7 L 9 9" />
      </g>
      <g data-moon>
        <path class="clock-moon" d="M 4 -8 A 9 9 0 1 0 8 5 A 8 8 0 0 1 4 -8 Z" />
      </g>
    </svg>
    <time class="clock-time" data-time></time>
    <p class="clock-hint"><kbd>${COPY.leftShift}</kbd> ${COPY.clock.hint}</p>`;
  parent.append(panel);

  const time = panel.querySelector('[data-time]');
  const sun = panel.querySelector('[data-sun]');
  const moon = panel.querySelector('[data-moon]');

  return {
    update(state, advancing) {
      const angle = state.hour / CLOCK.hoursPerDay * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(angle) * 36;
      const y = Math.sin(angle) * 36;
      sun.setAttribute('transform', `translate(${72 - x} ${56 - y})`);
      moon.setAttribute('transform', `translate(${72 + x} ${56 + y})`);
      const formatted = formatClock(state.hour);
      if (time.textContent !== formatted) {
        time.textContent = formatted;
        time.dateTime = formatted;
      }
      panel.classList.toggle('is-advancing', advancing);
    },
  };
}
