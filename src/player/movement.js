import { PLAYER, WORLD } from '../config.js';

export function createPlayer() {
  return {
    x: PLAYER.start.x,
    y: PLAYER.start.y,
    heading: PLAYER.initialHeading,
    distance: 0,
    moving: false,
    timeMode: false,
  };
}

export function readMovement(keys, cameraYaw = 0) {
  const horizontal = Number(keys.has('KeyD') || keys.has('ArrowRight'))
    - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
  const vertical = Number(keys.has('KeyS') || keys.has('ArrowDown'))
    - Number(keys.has('KeyW') || keys.has('ArrowUp'));

  return {
    x: horizontal * Math.cos(cameraYaw) + vertical * Math.sin(cameraYaw),
    y: vertical * Math.cos(cameraYaw) - horizontal * Math.sin(cameraYaw),
    timeMode: keys.has('ShiftLeft') || keys.has('ShiftRight'),
  };
}

export function stepPlayer(state, input, deltaSeconds) {
  const next = { ...state, moving: false, timeMode: input.timeMode };
  const magnitude = Math.hypot(input.x, input.y);
  if (input.timeMode || magnitude === 0 || deltaSeconds <= 0) return next;

  const step = PLAYER.speed * deltaSeconds;
  const limit = WORLD.size / 2 - PLAYER.radius;
  const clamp = (value) => Math.max(-limit, Math.min(limit, value));
  next.x = clamp(state.x + input.x / magnitude * step);
  next.y = clamp(state.y + input.y / magnitude * step);
  const distance = Math.hypot(next.x - state.x, next.y - state.y);
  next.moving = distance > 0;
  next.distance += distance;
  if (next.moving) next.heading = Math.atan2(input.x, input.y);
  return next;
}
