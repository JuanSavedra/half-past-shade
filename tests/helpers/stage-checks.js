// Small route helpers shared by the official stage tests. Every verdict still comes from the level harness.
import { PLAYER } from '../../src/config.js';
import { fixtureFromLevel, sampleWorld, staticRoute } from './level-harness.js';

/** Fixture of a registered stage's level with the given top-level changes. */
export const variantOf = (stage, id, patch = {}) =>
  fixtureFromLevel({ ...stage.level, id, solution: undefined, ...patch });

/** Fixture that measures one leg of a stage between two points. */
export const legOf = (stage, from, to) =>
  variantOf(stage, 'leg', { start: { x: from.x, y: from.y }, exit: { x: to.x, y: to.y, w: 1, d: 1 } });

/** The stage without the listed mechanisms; a gate left out of the level is forced open. */
export const withoutMechanisms = (stage, id, ids) =>
  variantOf(stage, id, { mechanisms: (stage.level.mechanisms ?? []).filter((item) => !ids.includes(item.id)) });

/** The stage without the listed structures, trees, or bushes. */
export const withoutPieces = (stage, id, ids) =>
  variantOf(stage, id, {
    structures: stage.level.structures.filter((item) => !ids.includes(item.id)),
    trees: (stage.level.trees ?? []).filter((item) => !ids.includes(item.id)),
    bushes: (stage.level.bushes ?? []).filter((item) => !ids.includes(item.id)),
  });

/** The stage with a mechanism replaced by a solid wall on its footprint, so it stays closed at every hour. */
export function withGateClosed(stage, id, gateId) {
  const gate = stage.level.mechanisms.find((item) => item.id === gateId);
  return variantOf(stage, id, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== gateId),
    structures: [
      ...stage.level.structures,
      { id: `${gateId}-plug`, type: 'wall', x: gate.x, y: gate.y, w: gate.w, d: gate.d, h: gate.h },
    ],
  });
}

export const routeOpen = (stage, hour, lampMask = 0) => staticRoute(stage, sampleWorld(stage, hour, lampMask)) !== null;

/** Sampled hours of the whole window with a static route. */
export function openHours(stage, step = 0.05, lampMask = 0) {
  const open = [];
  for (let index = 0; ; index++) {
    const hour = Number((stage.window.min + index * step).toFixed(3));
    if (hour > stage.window.max) return open;
    if (routeOpen(stage, hour, lampMask)) open.push(hour);
  }
}

/** True when the creature's center fits at the point: shaded and clear of every collider. */
export function isOpenAt(sample, x, y) {
  return (
    sample.isSafe({ x, y }) &&
    !sample.colliders.some(
      (part) => Math.abs(x - part.x) < part.w / 2 + PLAYER.radius && Math.abs(y - part.y) < part.d / 2 + PLAYER.radius,
    )
  );
}

/**
 * Widest continuous band across a straight crossing that stays shaded and clear along its whole length.
 * @param {any} sample @param {'x' | 'y'} along Axis the crossing runs on.
 * @param {[number, number]} span Crossing extent on that axis. @param {[number, number]} across Searched extent.
 */
export function crossingWidth(sample, along, [from, to], [low, high]) {
  let widest = 0;
  let run = 0;
  for (let cross = low; cross <= high; cross += 0.25) {
    let clear = true;
    for (let at = from; at <= to && clear; at += 0.25) {
      clear = along === 'x' ? isOpenAt(sample, at, cross) : isOpenAt(sample, cross, at);
    }
    run = clear ? run + 0.25 : 0;
    widest = Math.max(widest, run);
  }
  return widest;
}
