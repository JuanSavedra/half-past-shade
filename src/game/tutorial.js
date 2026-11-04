import { CLOCK, TUTORIAL } from '../config.js';

export function createTutorial() {
  return { stage: 'move', movedDistance: 0, scrubbedHours: 0, deaths: 0 };
}

export function stepTutorial(state, previous, next, events) {
  const movedDistance = state.movedDistance + (events.reset ? 0 : Math.max(0, next.player.distance - previous.player.distance));
  const clockDelta = (next.clock.hour - previous.clock.hour + CLOCK.hoursPerDay) % CLOCK.hoursPerDay;
  const scrubbedHours = state.scrubbedHours + (events.reset ? 0 : clockDelta);
  const deaths = state.deaths + Number(events.died);
  let stage = 'move';
  if (movedDistance >= TUTORIAL.movementDistance) stage = 'shade';
  if (movedDistance >= TUTORIAL.shadeDistance || deaths > 0) stage = 'time';
  if ((movedDistance >= TUTORIAL.shadeDistance || deaths > 0) && scrubbedHours >= TUTORIAL.scrubbedHours) stage = 'gate';
  if (next.phase === 'complete') stage = 'complete';
  return { stage, movedDistance, scrubbedHours, deaths };
}
