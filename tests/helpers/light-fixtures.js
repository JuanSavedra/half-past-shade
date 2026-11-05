// Shared light-field helpers for session tests.
import { createSession } from '../../src/game/session.js';
import { sessionExposure } from '../../src/game/exposure.js';
import { getLighting } from '../../src/time/lighting.js';
import { clockHour, hourToClockStep } from '../../src/time/clock.js';

/**
 * Real initial session moved to the clock step nearest `hour`, with the creature at `position` and
 * lighting, field, mechanisms, and edge exposure evaluated at that step.
 * @param {any} world @param {number} hour @param {{ x: number, y: number }} [position]
 */
export function sessionAtHour(world, hour, position = world.start) {
  const initial = createSession(world);
  const clock = { step: hourToClockStep(hour, world.time), limit: null };
  const exact = clockHour(clock, world.time);
  const lighting = getLighting(exact, world.sky, initial.lamps);
  const mechanisms = world.mechanisms.frameAt(exact);
  const field = world.lightField.update(lighting, mechanisms.parts);
  const player = { ...initial.player, ...position };
  return {
    ...initial,
    player,
    clock,
    lighting,
    field,
    sun: lighting.sun,
    mechanisms,
    shadows: field.directionalShadows,
    exposure: sessionExposure(player, field, initial.rules),
  };
}

/**
 * Light-field stand-in that shades the whole stage under every active light, so only the clock and
 * mechanisms matter while time sweeps.
 * @param {{ minX: number, maxX: number, minY: number, maxY: number }} bounds
 */
export function fullShadeLightField({ minX, maxX, minY, maxY }) {
  const shadows = [
    {
      polygon: [
        { x: minX - 1, y: minY - 1 },
        { x: maxX + 1, y: minY - 1 },
        { x: maxX + 1, y: maxY + 1 },
        { x: minX - 1, y: maxY + 1 },
      ],
    },
  ];
  return {
    update: (lighting) => ({
      hour: lighting.hour,
      lights: lighting.lights.map(({ id, kind, reach }) => ({ id, kind, reach, shadows })),
      directionalShadows: shadows,
    }),
  };
}
