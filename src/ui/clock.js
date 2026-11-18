import { CLOCK_DIAL } from '../config.js';
import { COPY } from './copy.js';
import { dialAngle, formatDialHour, latestLimitEdge, resolveDialMoon } from './clock-dial.js';
import { getMoonPhaseOffset } from '../time/moon-phase.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
let descriptionId = 0;
const point = (angle, radius) => ({
  x: CLOCK_DIAL.center.x + Math.cos(angle) * radius,
  y: CLOCK_DIAL.center.y + Math.sin(angle) * radius,
});
function arcPath(arc, full = false) {
  const r = CLOCK_DIAL.trackRadius;
  const start = point(arc.start, r),
    end = point(arc.end, r);
  if (full) {
    const middle = point(arc.start + Math.PI, r);
    return `M ${start.x} ${start.y} A ${r} ${r} 0 0 1 ${middle.x} ${middle.y} A ${r} ${r} 0 0 1 ${start.x} ${start.y}`;
  }
  return `M ${start.x} ${start.y} A ${r} ${r} 0 ${Number(arc.largeArc)} 1 ${end.x} ${end.y}`;
}
function radialLine(line, angle, inner, outer) {
  const from = point(angle, inner),
    to = point(angle, outer);
  for (const [name, value] of Object.entries({ x1: from.x, y1: from.y, x2: to.x, y2: to.y }))
    line.setAttribute(name, value);
}

export function createClockDisplay(parent) {
  const panel = document.createElement('section');
  panel.className = 'clock';
  panel.setAttribute('role', 'img');
  panel.setAttribute('aria-label', COPY.clock.label);
  panel.innerHTML = `
    <svg class="clock-orbit" viewBox="0 0 112 112" aria-hidden="true">
      <circle class="clock-track" />
      <path class="clock-track-dim" />
      <path class="clock-window" />
      <g class="clock-marks"></g>
      <line class="clock-stop" data-edge="min" />
      <line class="clock-stop" data-edge="max" />
      <g data-hands>
      <g data-sun>
        <circle class="clock-sun" r="7" />
        <path class="clock-rays" d="M 0 -10 V -13 M 0 10 V 13 M -10 0 H -13 M 10 0 H 13 M -7 -7 L -9 -9 M 7 -7 L 9 -9 M -7 7 L -9 9 M 7 7 L 9 9" />
      </g>
      <g data-moon>
        <circle class="clock-moon-dark" r="8" />
        <g data-moon-phase><circle class="clock-moon" r="8" /></g>
      </g>
      </g>
    </svg>`;
  const description = document.createElement('span');
  description.className = 'visually-hidden';
  description.id = `clock-window-${++descriptionId}`;
  // A local mask makes the shading disc transparent outside the lunar silhouette.
  const phaseId = `clock-phase-${descriptionId}`;
  const defs = document.createElementNS(SVG_NS, 'defs');
  const mask = document.createElementNS(SVG_NS, 'mask');
  mask.id = phaseId;
  const maskDisc = document.createElementNS(SVG_NS, 'circle');
  maskDisc.setAttribute('r', '8');
  maskDisc.setAttribute('fill', 'white');
  const maskShade = document.createElementNS(SVG_NS, 'circle');
  maskShade.setAttribute('r', '8');
  maskShade.setAttribute('fill', 'black');
  mask.append(maskDisc, maskShade);
  defs.append(mask);
  panel.querySelector('svg').append(defs);
  panel.querySelector('[data-moon-phase]').setAttribute('mask', `url(#${phaseId})`);
  panel.setAttribute('aria-describedby', description.id);
  panel.append(description);
  parent.append(panel);

  const sun = panel.querySelector('[data-sun]');
  const moon = panel.querySelector('[data-moon]');
  const hands = panel.querySelector('[data-hands]');
  const track = panel.querySelector('.clock-track');
  const windowArc = panel.querySelector('.clock-window');
  const dimArc = panel.querySelector('.clock-track-dim');
  const marks = panel.querySelector('.clock-marks');
  const stops = [...panel.querySelectorAll('.clock-stop')];
  track.setAttribute('cx', CLOCK_DIAL.center.x);
  track.setAttribute('cy', CLOCK_DIAL.center.y);
  track.setAttribute('r', CLOCK_DIAL.trackRadius);
  hands.style.transformOrigin = `${CLOCK_DIAL.center.x}px ${CLOCK_DIAL.center.y}px`;
  panel.style.setProperty('--jolt-ms', `${CLOCK_DIAL.joltMs}ms`);
  function cancelJolt() {
    panel.classList.remove('is-jolting');
    panel.removeAttribute('data-limit-edge');
  }
  function animationEnded(event) {
    if (event.animationName === 'clock-limit-jolt' || event.animationName === 'clock-limit-flash') cancelJolt();
  }
  panel.addEventListener('animationend', animationEnded);
  let lastAngle = null,
    lastAdvancing = null;
  function setMoon(state) {
    moon.style.display = state ? '' : 'none';
    if (state) maskShade.setAttribute('cx', getMoonPhaseOffset(state.phase) * 8);
  }
  function unmountStage() {
    cancelJolt();
    marks.replaceChildren();
    track.style.display = '';
    for (const item of [windowArc, dimArc, ...stops]) item.style.display = 'none';
    setMoon(resolveDialMoon(undefined));
    description.textContent = '';
  }
  unmountStage();

  return {
    mountStage(stage) {
      cancelJolt();
      track.style.display = 'none';
      windowArc.style.display = '';
      windowArc.setAttribute('d', arcPath(stage.layout.window, stage.layout.full));
      dimArc.style.display = stage.layout.remainder ? '' : 'none';
      if (stage.layout.remainder) dimArc.setAttribute('d', arcPath(stage.layout.remainder));
      for (const edge of stage.layout.edges) {
        const line = stops.find((stop) => stop.dataset.edge === edge.edge);
        line.style.display = '';
        radialLine(
          line,
          edge.angle,
          CLOCK_DIAL.trackRadius - CLOCK_DIAL.stopLength / 2,
          CLOCK_DIAL.trackRadius + CLOCK_DIAL.stopLength / 2,
        );
      }
      marks.replaceChildren(
        ...stage.layout.marks.map((mark) => {
          const line = document.createElementNS(SVG_NS, 'line');
          line.setAttribute('class', `clock-mark is-${mark.flavor}`);
          radialLine(
            line,
            mark.angle,
            CLOCK_DIAL.markInnerRadius + mark.stack * CLOCK_DIAL.markStackStep,
            CLOCK_DIAL.markOuterRadius + mark.stack * CLOCK_DIAL.markStackStep,
          );
          return line;
        }),
      );
      setMoon(stage.moon);
      this.refreshCopy(stage.time);
    },
    refreshCopy(time) {
      panel.setAttribute('aria-label', COPY.clock.label);
      description.textContent = COPY.clock.window
        .replace('{from}', formatDialHour(time.min))
        .replace('{to}', formatDialHour(time.max));
    },
    unmountStage,
    update(hour, advancing, events = []) {
      // The dial sits under a drop-shadow filter and a mask: touch it only when it visibly changes.
      const angle = dialAngle(hour);
      if (angle !== lastAngle) {
        lastAngle = angle;
        const sunPoint = point(angle, CLOCK_DIAL.trackRadius),
          moonPoint = point(angle + Math.PI, CLOCK_DIAL.trackRadius);
        sun.setAttribute('transform', `translate(${sunPoint.x} ${sunPoint.y})`);
        moon.setAttribute('transform', `translate(${moonPoint.x} ${moonPoint.y})`);
      }
      if (advancing !== lastAdvancing) {
        lastAdvancing = advancing;
        panel.classList.toggle('is-advancing', advancing);
      }
      if (!events.length) return;
      if (events.some((event) => event.type === 'reset')) cancelJolt();
      const edge = latestLimitEdge(events);
      if (edge) {
        cancelJolt();
        panel.dataset.limitEdge = edge;
        panel.style.setProperty(
          '--jolt-deg',
          `${edge === 'max' ? CLOCK_DIAL.joltDegrees : -CLOCK_DIAL.joltDegrees}deg`,
        );
        void panel.offsetWidth;
        panel.classList.add('is-jolting');
      }
    },
    dispose() {
      cancelJolt();
      panel.removeEventListener('animationend', animationEnded);
      panel.remove();
    },
  };
}
