// @ts-check
import { EXPOSURE, PLAYER } from '../config.js';
import { getLighting } from '../time/lighting.js';
import { isPointLitBy, isPointSafe } from '../shadow/query.js';
import { NO_MECHANISMS } from './mechanisms.js';
import { EMPTY_LAMP_LOG, getLampStates } from './lamps.js';

/** @import { Exposure, ExposureSample, LampState, LevelRules, LightField, Lighting, MechanismFrame, Point2, ShadowPolygon, SunState, World } from '../types.js' */

/**
 * World lighting state at an unwrapped stage hour and lamp states. Pure: the same world, hour, and lamp states yield
 * a deeply equal result. `sun` and `shadows` alias lighting.sun and field.directionalShadows.
 * @param {World} world
 * @param {number} hour
 * @param {readonly LampState[]} [lamps] Defaults to every lamp in its initial state.
 * @returns {{ hour: number, lighting: Lighting, sun: SunState, mechanisms: MechanismFrame, field: LightField, shadows: ShadowPolygon[] }}
 */
export function exposureAt(world, hour, lamps = getLampStates(world.lamps ?? [], EMPTY_LAMP_LOG, 0)) {
  const lighting = getLighting(hour, world.sky, lamps);
  const mechanisms = (world.mechanisms ?? NO_MECHANISMS).frameAt(hour);
  const field = world.lightField.update(lighting, mechanisms.parts);
  return { hour, lighting, sun: lighting.sun, mechanisms, field, shadows: field.directionalShadows };
}

/**
 * The single death predicate, shared by stepSession and the level tests: the creature center is exposed
 * when light is lethal and some active light reaches it outside all of that light's shadows.
 * @param {Point2} point Creature center.
 * @param {{ field: Pick<LightField, 'lights'> }} state
 * @param {LevelRules} [rules] Light is lethal unless rules.lethalLight is false.
 * @returns {boolean}
 */
export function isExposed(point, { field }, rules) {
  return rules?.lethalLight !== false && !isPointSafe(point, field);
}

/** Frozen "nothing exposed" value: no samples, nothing lit, no responsible light. */
export const NO_EXPOSURE = /** @type {Readonly<Exposure>} */ (
  Object.freeze({
    fraction: 0,
    litCount: 0,
    sampleCount: 0,
    centerLit: false,
    lightId: null,
    lightKind: null,
    samples: Object.freeze([]),
  })
);

/** @type {Map<string, readonly Readonly<Point2Offset>[]>} */
const offsetCache = new Map();

/** @typedef {{ dx: number, dy: number }} Point2Offset */

/** @param {number} value */
const snapZero = (value) => (Math.abs(value) < 1e-12 ? 0 : value);

/**
 * Evenly spaced edge offsets in world x/y, starting on +x and going counterclockwise. They ignore the creature
 * heading, so turning in place never changes the exposure. Cached per (radius, count); the result is frozen.
 * @param {number} radius At least 0; 0 puts every sample on the center.
 * @param {number} count Integer of at least 1.
 * @returns {readonly Readonly<Point2Offset>[]}
 */
export function createEdgeSampleOffsets(radius, count) {
  if (!Number.isInteger(count) || count < 1)
    throw new RangeError(`Edge sample count must be an integer >= 1, got ${count}`);
  if (!(radius >= 0) || !Number.isFinite(radius))
    throw new RangeError(`Edge sample radius must be finite and >= 0, got ${radius}`);
  const key = `${radius}:${count}`;
  const cached = offsetCache.get(key);
  if (cached) return cached;
  /** @type {Readonly<Point2Offset>[]} */
  const offsets = [];
  for (let index = 0; index < count; index++) {
    const angle = (2 * Math.PI * index) / count;
    offsets.push(Object.freeze({ dx: snapZero(radius * Math.cos(angle)), dy: snapZero(radius * Math.sin(angle)) }));
  }
  const frozen = Object.freeze(offsets);
  offsetCache.set(key, frozen);
  return frozen;
}

/**
 * Edge exposure of the creature against every active light of the field, using the same per-light predicate as
 * the death rule. A warning only: the session still kills by the center alone. The responsible light is the
 * one that lights the most samples, ties broken by field order (directional light first, then lamps by id).
 * Pure: inputs are never mutated and the same input yields a deeply equal result.
 * @param {Point2} player Creature center; only x/y are read.
 * @param {Pick<LightField, 'lights'>} field
 * @param {{ radius?: number, sampleCount?: number }} [options] Defaults: PLAYER.radius * PLAYER.sampleRadiusFactor
 *   and EXPOSURE.edgeSampleCount.
 * @returns {Exposure}
 */
export function getExposure(player, field, options = {}) {
  const radius = options.radius ?? PLAYER.radius * PLAYER.sampleRadiusFactor;
  const sampleCount = options.sampleCount ?? EXPOSURE.edgeSampleCount;
  const offsets = createEdgeSampleOffsets(radius, sampleCount);
  const counts = field.lights.map(() => 0);
  let litCount = 0;
  /** @type {ExposureSample[]} */
  const samples = offsets.map(({ dx, dy }) => {
    const point = { x: player.x + dx, y: player.y + dy };
    /** @type {string[]} */
    const lightIds = [];
    field.lights.forEach((light, index) => {
      if (!isPointLitBy(point, light)) return;
      lightIds.push(light.id);
      counts[index]++;
    });
    if (lightIds.length) litCount++;
    return { dx, dy, lit: lightIds.length > 0, lightIds };
  });
  let responsible = -1;
  counts.forEach((count, index) => {
    if (count > 0 && (responsible < 0 || count > counts[responsible])) responsible = index;
  });
  const light = responsible < 0 ? null : field.lights[responsible];
  return {
    fraction: litCount / sampleCount,
    litCount,
    sampleCount,
    centerLit: !isPointSafe(player, field),
    lightId: light ? light.id : null,
    lightKind: light ? light.kind : null,
    samples,
  };
}

/**
 * True while any edge sample is lit; drives the danger events.
 * @param {Exposure} exposure
 * @returns {boolean}
 */
export function isExposureActive(exposure) {
  return exposure.litCount > 0;
}

/**
 * Exposure stored by the session: the edge exposure while light is lethal, NO_EXPOSURE otherwise.
 * @param {Point2} player @param {Pick<LightField, 'lights'>} field @param {LevelRules} [rules]
 * @returns {Exposure}
 */
export function sessionExposure(player, field, rules) {
  return rules?.lethalLight === false ? NO_EXPOSURE : getExposure(player, field);
}
