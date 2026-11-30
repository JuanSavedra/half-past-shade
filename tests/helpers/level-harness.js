// Shared level test harness: the only adapter between level tests and the simulation modules.
// Every check runs the real compileLevel/createWorld/stepSession and the session's own death predicate.
import { isDeepStrictEqual } from 'node:util';
import { MOON, PLAYER, SIM } from '../../src/config.js';
import { advance } from '../../src/app/fixed-step.js';
import { exposureAt, isExposed } from '../../src/game/exposure.js';
import { createMechanismSystem } from '../../src/game/mechanisms.js';
import { hasReachedExit } from '../../src/game/objectives.js';
import { createSession, stepSession } from '../../src/game/session.js';
import { findInteractableLamp } from '../../src/game/lamps.js';
import { getLighting } from '../../src/time/lighting.js';
import { NO_PARTS as NO_DYNAMIC_PARTS } from '../../src/shadow/query.js';
import { compileLevel } from '../../src/level/compile.js';
import { levelRegistry } from '../../src/level/registry.js';
import { formatLevelErrors, validateLevel } from '../../src/level/validate.js';
import { createWorld } from '../../src/level/world.js';
import { fullShadeLightField } from './light-fixtures.js';
import { AWNING_FABRIC_ROLE } from '../../src/mechanisms/awning.js';
import {
  collectMarks,
  mechanismRegistry as defaultMechanismRegistry,
  prepareMechanisms,
} from '../../src/mechanisms/registry.js';
import { CLOCK_STEPS_PER_HOUR, clockHour, getClockMaxStep, hourToClockStep } from '../../src/time/clock.js';

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ minX: number, maxX: number, minY: number, maxY: number }} Bounds */
/** @typedef {{ x: number, y: number, w: number, d: number }} Collider */

/**
 * A world snapshot at a fixed hour and lamp state. Pure and cacheable.
 * @typedef {{
 *   hour: number,
 *   lampMask: number,
 *   colliders: readonly Collider[],
 *   isSafe: (point: Point) => boolean,
 *   excludedShadows: number,
 * }} WorldSample
 * lampMask: bit i means lamps[i] is on (see lampStatesOf).
 * colliders: static plus mechanism colliders at that hour (lamp posts included; they never change).
 * isSafe: !isExposed(point, exposureAt(world, hour, lampStatesOf(fixture, lampMask)), world.rules), the session's own
 *   death rule under every active light (sun, moon, lit lamps).
 * excludedShadows: mechanism shadows dropped by `excludeRoles` (0 without exclusions).
 */

/** @typedef {{ excludeRoles?: readonly string[] }} SampleOptions excludeRoles: mechanism part roles cast no shadow. */

/**
 * @typedef {'window' | 'min-only' | 'until-moonrise'} StartSafety
 *   until-moonrise: only the ticks from min up to the first tick with an active moon are required.
 * @typedef {{ safety: StartSafety, requireCover: boolean, reason?: string }} StartPolicy
 */

/**
 * @typedef {{
 *   id: string,
 *   number: number | null,
 *   level: any,
 *   compiled: any,
 *   world: any,
 *   window: { min: number, max: number },
 *   tickHours: number,
 *   lampIds: string[],
 *   startPolicy: StartPolicy,
 *   mechanismRegistry: any,
 *   kit: any,
 * }} LevelFixture
 * number: campaign stage number from the registry; null for extras and synthetic levels.
 */

/**
 * One solution operation; see "Level tests" in docs/testing.md.
 * @typedef {{ advanceTo?: number, rewindTo?: number, walkTo?: [number, number], interact?: string, wait?: number, expectPush?: true }} SolutionStep
 */

/**
 * @typedef {{
 *   completed: boolean,
 *   died: boolean,
 *   events: Array<{ tick: number, hour: number, type: string, [key: string]: unknown }>,
 *   ticks: number,
 *   hourTrace: number[],
 *   final: { x: number, y: number, step: number, hour: number, lampLog: Array<{ lampId: string, step: number }> },
 *   warnings: string[],
 *   failure: null | { stepIndex: number, reason: string, hour: number, position: Point },
 *   session: any,
 * }} ReplayResult
 */

export const FIXED_STEP_SECONDS = SIM.stepSeconds;

/** Per-case Vitest timeouts in milliseconds. */
export const LEVEL_TEST_BUDGET_MS = Object.freeze({ start: 1000, replay: 3000, sweep: 3000, sweepWithLamps: 6000 });

/** @type {StartPolicy} */
export const DEFAULT_START_POLICY = Object.freeze({ safety: 'window', requireCover: true });

/** Start policy exceptions by level id. Every key must be a registered level. */
export const START_POLICIES = Object.freeze({});

/** Registered levels outside the campaign, alphabetically. */
export const EXTRA_LEVEL_IDS = Object.freeze(
  levelRegistry.allIds.filter((id) => !levelRegistry.getEntry(id)?.inCampaign).sort(),
);

const DEFAULT_CELL = 0.25;
const DEFAULT_SWEEP_STEP_HOURS = 0.25;
const DEFAULT_MAX_TICKS = 60 * 60 * 10;
const BLOCKED_TICKS = 30;
const CLOCK_SWEEP_EXTRA_TICKS = 5;
const PUSH_TOLERANCE = 1e-6;
const CELL_CLEARANCE = 1e-3;
const HOUR_EPSILON = 1e-9;
const NEUTRAL = Object.freeze({
  move: Object.freeze({ x: 0, y: 0 }),
  timeDirection: 0,
  interact: false,
  restart: false,
  pause: false,
  debug: false,
});

/** @param {Partial<typeof NEUTRAL>} overrides */
const intent = (overrides) => ({ ...NEUTRAL, ...overrides });

/**
 * Converts a frozen-contract intent into the input stepSession accepts today. World-plane movement only.
 * @param {typeof NEUTRAL} value
 */
function toSessionInput(value) {
  return {
    movement: { x: value.move.x, y: value.move.y, timeMode: value.timeDirection !== 0 },
    timeDirection: value.timeDirection,
    interact: value.interact,
    restart: value.restart,
  };
}

// ---------------------------------------------------------------------------
// Formatting

/**
 * "17:30 (17.5)"; hours >= 24 read as the next day, e.g. "01:30 +1d (25.5)".
 * @param {number} hour
 */
export function formatHour(hour) {
  const minutes = Math.round(hour * 60);
  const day = Math.floor(minutes / (24 * 60));
  const inDay = minutes - day * 24 * 60;
  const clock = `${String(Math.floor(inDay / 60)).padStart(2, '0')}:${String(inDay % 60).padStart(2, '0')}`;
  return `${clock}${day > 0 ? ` +${day}d` : ''} (${Number(hour.toFixed(4))})`;
}

/** @param {Point} point */
const formatPoint = (point) => `(${Number(point.x.toFixed(3))}, ${Number(point.y.toFixed(3))})`;

/**
 * @param {LevelFixture} fixture @param {string} check @param {string} message
 * @param {{ hour?: number, point?: Point }} [where]
 */
function levelError(fixture, check, message, { hour, point } = {}) {
  const at = [hour === undefined ? '' : ` at ${formatHour(hour)}`, point ? ` point ${formatPoint(point)}` : ''].join(
    '',
  );
  return new Error(`level "${fixture.id}" [${check}]${at}: ${message}`);
}

// ---------------------------------------------------------------------------
// Loading

/** @type {Map<string, LevelFixture>} */
const registeredFixtures = new Map();
/** @type {WeakMap<LevelFixture, Map<string, any>>} */
const sampleCaches = new WeakMap();

/** @returns {readonly string[]} Campaign ids with a level file, in campaign order. */
export function campaignIds() {
  return levelRegistry.order;
}

/**
 * @param {string} id @param {number | null} number @param {any} level
 * @param {{ mechanismRegistry?: any, startPolicy?: StartPolicy, kit?: any }} options
 * @returns {LevelFixture}
 */
function buildFixture(id, number, level, { mechanismRegistry, startPolicy, kit } = {}) {
  const compiled = compileLevel(level, kit ? { kit } : undefined);
  let world;
  if (mechanismRegistry) {
    world = {
      ...createWorld(level, { ...compiled, mechanisms: [] }),
      mechanisms: createMechanismSystem({
        specs: prepareMechanisms(compiled.mechanisms, level, mechanismRegistry),
        registry: mechanismRegistry,
        staticColliders: compiled.colliders,
      }),
    };
  } else world = createWorld(level, compiled);
  return {
    id,
    number,
    level,
    compiled,
    world,
    window: world.time,
    tickHours: 1 / CLOCK_STEPS_PER_HOUR,
    lampIds: (level.lamps ?? []).map((/** @type {{ id: string }} */ lamp) => lamp.id),
    startPolicy: startPolicy ?? /** @type {Record<string, StartPolicy>} */ (START_POLICIES)[id] ?? DEFAULT_START_POLICY,
    mechanismRegistry: mechanismRegistry ?? defaultMechanismRegistry,
    kit,
  };
}

/**
 * @param {string} id
 * @returns {LevelFixture}
 */
export function loadRegisteredLevel(id) {
  const cached = registeredFixtures.get(id);
  if (cached) return cached;
  const entry = levelRegistry.getEntry(id);
  if (!entry) throw new Error(`Unknown level: ${id}`);
  const fixture = buildFixture(id, entry.number, entry.level, {});
  registeredFixtures.set(id, fixture);
  return fixture;
}

/** @returns {LevelFixture[]} Campaign levels in order, then extras. */
export function loadAllRegisteredLevels() {
  return [...campaignIds(), ...EXTRA_LEVEL_IDS].map(loadRegisteredLevel);
}

/**
 * Fixture for a synthetic test level. A custom kit or mechanism registry replaces the real one for
 * validation, compilation, and the world's mechanism system.
 * @param {any} level
 * @param {{ mechanismRegistry?: any, startPolicy?: StartPolicy, kit?: any }} [options]
 * @returns {LevelFixture}
 */
export function fixtureFromLevel(level, options = {}) {
  return buildFixture(level.id ?? 'synthetic', null, level, options);
}

// ---------------------------------------------------------------------------
// World sampling

/** @param {LevelFixture} fixture @param {number} hour */
const clampHour = (fixture, hour) => Math.min(fixture.window.max, Math.max(fixture.window.min, hour));

/**
 * @param {LevelFixture} fixture @param {number} hour
 * @returns {readonly Collider[]}
 */
function collidersAt(fixture, hour) {
  const { world } = fixture;
  return world.mechanisms ? world.mechanisms.frameAt(hour).solidColliders : world.colliders;
}

/** @param {Point[]} polygon */
function boxOf(polygon) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const { x, y } of polygon) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

/** @param {LevelFixture} fixture @param {number} lampMask */
function assertLampMask(fixture, lampMask) {
  if (!Number.isInteger(lampMask) || lampMask < 0 || lampMask > allLampsOnMask(fixture)) {
    throw levelError(fixture, 'sample', `lamp mask ${lampMask} is outside [0, ${allLampsOnMask(fixture)}]`);
  }
}

/**
 * Lamp states for a mask (bit i lights lamps[i]), in level order, as the session derives them.
 * @param {LevelFixture} fixture @param {number} lampMask
 */
export function lampStatesOf(fixture, lampMask) {
  return (fixture.world.lamps ?? []).map((/** @type {any} */ lamp, /** @type {number} */ index) => ({
    id: lamp.id,
    x: lamp.x,
    y: lamp.y,
    h: lamp.h,
    radius: lamp.radius,
    active: (lampMask & (1 << index)) !== 0,
  }));
}

/** @param {LevelFixture} fixture @returns {number} Mask of the lamps that start lit. */
export function initialLampMask(fixture) {
  return (fixture.world.lamps ?? []).reduce(
    (/** @type {number} */ mask, /** @type {any} */ lamp, /** @type {number} */ index) =>
      lamp.initiallyOn ? mask | (1 << index) : mask,
    0,
  );
}

/** Side of the ground buckets a world sample prefilters shadows by (world units). */
const SAMPLE_BUCKET = 4;

/** @type {WeakMap<object, Map<string, readonly Collider[]>>} */
const colliderSets = new WeakMap();

/**
 * One shared array per distinct collider set of a fixture, so samples at hours with the same mechanism colliders
 * (a gate closed at many hours, say) reuse one collision mask in the route and search helpers.
 * @param {LevelFixture} fixture @param {readonly Collider[]} colliders
 */
function sharedColliders(fixture, colliders) {
  let sets = colliderSets.get(fixture);
  if (!sets) colliderSets.set(fixture, (sets = new Map()));
  const key = colliders
    .map(
      (/** @type {any} */ collider) =>
        `${collider.structureId ?? ''}:${collider.x}:${collider.y}:${collider.w}:${collider.d}`,
    )
    .join(';');
  const shared = sets.get(key);
  if (shared) return shared;
  sets.set(key, colliders);
  return colliders;
}

/**
 * @param {LevelFixture} fixture @param {number} hour @param {number} lampMask @param {SampleOptions} [options]
 * @param {boolean} [memo] Reuse the replay memo's frames and fields (cached samples); single-visit sweeps skip it.
 * @returns {WorldSample}
 */
function buildSample(fixture, hour, lampMask, { excludeRoles = [] } = {}, memo = false) {
  const world = memo ? replayWorld(fixture.world) : fixture.world;
  const full = exposureAt(world, hour, lampStatesOf(fixture, lampMask));
  // Removing occluders only shrinks shade, so a point safe without them is safe in every state they can take.
  /** @param {any} shadow */
  const kept = (shadow) => !(shadow.dynamic && shadow.role && excludeRoles.includes(shadow.role));
  const lights = full.field.lights.map((/** @type {any} */ light) => {
    const shadows = excludeRoles.length ? light.shadows.filter(kept) : light.shadows;
    return { light, shadows, boxes: shadows.map((/** @type {any} */ shadow) => boxOf(shadow.polygon)) };
  });
  const colliders = fixture.world.mechanisms
    ? sharedColliders(fixture, full.mechanisms.solidColliders)
    : fixture.world.colliders;
  const { rules } = fixture.world;
  // Bounding-box prefilter: each square bucket of the ground keeps, per light, only the shadows whose box touches it
  // (edges included), built once per bucket. The verdict still comes from the session's isExposed.
  /** @type {Map<number, any>} */
  const buckets = new Map();
  /** @param {Point} point */
  const fieldAt = (point) => {
    const column = Math.floor(point.x / SAMPLE_BUCKET);
    const row = Math.floor(point.y / SAMPLE_BUCKET);
    const key = (column + 32768) * 65536 + (row + 32768);
    let field = buckets.get(key);
    if (!field) {
      const minX = column * SAMPLE_BUCKET;
      const maxX = minX + SAMPLE_BUCKET;
      const minY = row * SAMPLE_BUCKET;
      const maxY = minY + SAMPLE_BUCKET;
      field = {
        lights: lights.map(({ light, shadows, boxes }) => ({
          ...light,
          shadows: shadows.filter((_, index) => {
            const box = boxes[index];
            return box.maxX >= minX && box.minX <= maxX && box.maxY >= minY && box.minY <= maxY;
          }),
        })),
      };
      buckets.set(key, field);
    }
    return field;
  };
  /** @param {Point} point */
  const isSafe = (point) => !isExposed(point, { field: fieldAt(point) }, rules);
  const excludedShadows = lights.reduce(
    (/** @type {number} */ sum, /** @type {any} */ { light, shadows }) => sum + light.shadows.length - shadows.length,
    0,
  );
  return { hour, lampMask, colliders, isSafe, excludedShadows };
}

/**
 * Cached world snapshot at an hour (clamped to the window).
 * @param {LevelFixture} fixture
 * @param {number} hour
 * @param {number} [lampMask]
 * @param {SampleOptions} [options] Colliders never change with excluded roles.
 * @returns {WorldSample}
 */
export function sampleWorld(fixture, hour, lampMask = 0, options = {}) {
  assertLampMask(fixture, lampMask);
  const clamped = clampHour(fixture, hour);
  let cache = sampleCaches.get(fixture);
  if (!cache) sampleCaches.set(fixture, (cache = new Map()));
  const roles = options.excludeRoles;
  const excluded = roles && roles.length ? [...roles].sort().join(',') : '';
  const key = `${clamped.toFixed(6)}:${lampMask}:${excluded}`;
  let sample = cache.get(key);
  if (!sample) cache.set(key, (sample = buildSample(fixture, clamped, lampMask, options, true)));
  return sample;
}

/** Uncached snapshot for checks that visit every tick exactly once. */
function sampleOnce(
  /** @type {LevelFixture} */ fixture,
  /** @type {number} */ hour,
  lampMask = 0,
  /** @type {SampleOptions} */ options = {},
) {
  assertLampMask(fixture, lampMask);
  return buildSample(fixture, clampHour(fixture, hour), lampMask, options);
}

/** @param {LevelFixture} fixture @returns {number[]} */
export function allLampMasks(fixture) {
  return Array.from({ length: 2 ** fixture.lampIds.length }, (_, mask) => mask);
}

/** @param {LevelFixture} fixture @returns {number} */
export function allLampsOnMask(fixture) {
  return 2 ** fixture.lampIds.length - 1;
}

/** @param {LevelFixture} fixture @returns {number[]} Every clock tick hour from min to the last step. */
export function windowTicks(fixture) {
  const maxStep = getClockMaxStep(fixture.window);
  return Array.from({ length: maxStep + 1 }, (_, step) => clockHour({ step }, fixture.window));
}

/**
 * Clock tick hours of the window at which light is lethal but no light is active (every point would be safe):
 * no sun, no moon, and no lamp that starts lit.
 * @param {LevelFixture} fixture
 * @returns {number[]} Ascending unwrapped hours.
 */
export function findUnlitSteps(fixture) {
  if (fixture.world.rules?.lethalLight === false) return [];
  const initialLamps = lampStatesOf(fixture, initialLampMask(fixture));
  return windowTicks(fixture).filter((hour) => getLighting(hour, fixture.world.sky, initialLamps).lights.length === 0);
}

/** "HH:MM" for an unwrapped hour (wrapped to the time of day). @param {number} hour */
const clockText = (hour) => {
  const minutes = ((Math.round(hour * 60) % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/** Fails, without exception, when any tick of the window has no active light; lists each contiguous run. */
export function assertNoUnlitSteps(/** @type {LevelFixture} */ fixture) {
  const unlit = findUnlitSteps(fixture);
  if (unlit.length === 0) return;
  const runs = [];
  let first = unlit[0];
  for (let index = 1; index <= unlit.length; index++) {
    if (index === unlit.length || unlit[index] - unlit[index - 1] > fixture.tickHours * 1.5) {
      runs.push(`${clockText(first)}-${clockText(unlit[index - 1])}`);
      first = unlit[index];
    }
  }
  throw levelError(fixture, 'unlit-steps', `no active light at ${runs.join(', ')}`);
}

/** @param {LevelFixture} fixture @returns {number} Last clock step its start policy requires. */
function lastStartStep(fixture) {
  const maxStep = getClockMaxStep(fixture.window);
  if (fixture.startPolicy.safety === 'min-only') return 0;
  if (fixture.startPolicy.safety === 'window') return maxStep;
  for (let step = 0; step <= maxStep; step++) {
    const lights = getLighting(clockHour({ step }, fixture.window), fixture.world.sky).lights;
    if (lights.some((light) => light.kind === 'moon')) return Math.max(0, step - 1);
  }
  return maxStep;
}

/** @param {LevelFixture} fixture */
const startHours = (fixture) => windowTicks(fixture).slice(0, lastStartStep(fixture) + 1);

/** @param {Point} point @param {Collider} collider */
const distanceToCollider = (point, collider) =>
  Math.hypot(
    Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2),
    Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2),
  );

/**
 * Same verdict as distanceToCollider(point, collider) < distance, rejecting far colliders before the square root (the
 * distance is never shorter than either axis gap).
 * @param {Point} point @param {Collider} collider @param {number} distance
 */
const isNearCollider = (point, collider, distance) => {
  const dx = Math.max(0, Math.abs(point.x - collider.x) - collider.w / 2);
  if (dx >= distance) return false;
  const dy = Math.max(0, Math.abs(point.y - collider.y) - collider.d / 2);
  return dy < distance && Math.hypot(dx, dy) < distance;
};

/** @param {Point} point @param {Bounds} bounds @param {number} margin @param {number} [tolerance] */
const insideBounds = (point, bounds, margin, tolerance = 0) =>
  point.x >= bounds.minX + margin - tolerance &&
  point.x <= bounds.maxX - margin + tolerance &&
  point.y >= bounds.minY + margin - tolerance &&
  point.y <= bounds.maxY - margin + tolerance;

// ---------------------------------------------------------------------------
// Shared checks

/** @param {LevelFixture} fixture */
export function assertValid(fixture) {
  const options = { mechanisms: fixture.mechanismRegistry, ...(fixture.kit ? { kit: fixture.kit } : {}) };
  const { ok, errors } = validateLevel(fixture.level, options);
  if (!ok) throw new Error(formatLevelErrors(fixture.id, errors));
}

/** Start circle inside bounds and clear of every collider at each required tick; roofed when the policy says so. */
export function assertStartClearAndCovered(/** @type {LevelFixture} */ fixture) {
  const { start, bounds } = fixture.world;
  if (!insideBounds(start, bounds, PLAYER.radius)) {
    throw levelError(fixture, 'start-clear', 'start circle leaves the stage bounds', { point: start });
  }
  let checked = null;
  for (const hour of startHours(fixture)) {
    const colliders = collidersAt(fixture, hour);
    if (colliders === checked) continue;
    checked = colliders;
    const blocker = colliders.find((collider) => distanceToCollider(start, collider) < PLAYER.radius);
    if (blocker) {
      const label = /** @type {any} */ (blocker).structureId ?? `${blocker.x}, ${blocker.y}`;
      throw levelError(fixture, 'start-clear', `start circle overlaps collider ${JSON.stringify(label)}`, {
        hour,
        point: start,
      });
    }
  }
  if (!fixture.startPolicy.requireCover) return;
  const covered = fixture.compiled.parts.some(
    (/** @type {any} */ part) =>
      part.role === 'roof' &&
      part.yaw === undefined &&
      Math.abs(start.x - part.x) < part.w / 2 &&
      Math.abs(start.y - part.y) < part.d / 2,
  );
  if (!covered) {
    throw levelError(fixture, 'start-cover', 'start is not under a static roof part, but its policy requires cover', {
      point: start,
    });
  }
}

/** Shade a start may never rely on: awning fabric is not cover. */
const START_EXCLUDED_ROLES = Object.freeze([AWNING_FABRIC_ROLE]);

/** Start safe at every tick its policy requires, statically, with every lamp on and without awning fabric. */
export function assertStartSafeThroughWindow(/** @type {LevelFixture} */ fixture) {
  const { start } = fixture.world;
  const mask = allLampsOnMask(fixture);
  for (const hour of startHours(fixture)) {
    const sample = sampleOnce(fixture, hour, mask, { excludeRoles: START_EXCLUDED_ROLES });
    if (!sample.isSafe(start)) {
      const note = sample.excludedShadows > 0 ? ' (awning fabric ignored)' : '';
      throw levelError(fixture, 'start-safe', `start is exposed to light${note}`, { hour, point: start });
    }
  }
}

/**
 * Real stepSession sweep from the start: forward to max (or to the last tick before moonrise for until-moonrise)
 * and back to min, or one idle tick for min-only.
 */
export function assertStartSurvivesClockSweep(/** @type {LevelFixture} */ fixture) {
  const { window } = fixture;
  // The way back revisits every hour of the way forward, so it reuses the replay memo's frames and fields.
  const world = replayWorld(fixture.world);
  let session = createSession(world);
  const { start } = world;
  if (session.clock.step !== 0 || session.player.x !== start.x || session.player.y !== start.y) {
    throw levelError(fixture, 'start-sweep', 'session does not begin at min on the level start', { point: start });
  }
  /** @param {number} timeDirection */
  const tick = (timeDirection) => {
    const result = stepSession(session, toSessionInput(intent({ timeDirection })), FIXED_STEP_SECONDS, world);
    session = result.session;
    const hour = clockHour(session.clock, window);
    const bad = result.events.find((event) => ['died', 'reset', 'pushed'].includes(event.type));
    if (bad || session.phase !== 'alive') {
      throw levelError(fixture, 'start-sweep', `${bad?.type ?? session.phase} while holding time at the start`, {
        hour,
        point: session.player,
      });
    }
    if (session.player.x !== start.x || session.player.y !== start.y) {
      throw levelError(fixture, 'start-sweep', 'creature moved while holding time at the start', {
        hour,
        point: session.player,
      });
    }
  };
  if (fixture.startPolicy.safety === 'min-only') {
    tick(0);
    return;
  }
  const maxStep = getClockMaxStep(window);
  const lastStep = lastStartStep(fixture);
  for (const [direction, target] of /** @type {const} */ ([
    [1, lastStep],
    [-1, 0],
  ])) {
    for (let guard = 0; session.clock.step !== target; guard++) {
      if (guard > maxStep + 1) throw levelError(fixture, 'start-sweep', `clock never reached step ${target}`);
      tick(direction);
    }
    // Extra ticks push against the bound; a sweep that stops before max must not run past its last step.
    if (target === 0 || target === maxStep) {
      for (let extra = 0; extra < CLOCK_SWEEP_EXTRA_TICKS; extra++) tick(direction);
    }
  }
}

/**
 * Hours checked around each pushing mechanism's marks (with the neighboring ticks), or every tick
 * when a pushing type exports no marks.
 * @param {LevelFixture} fixture @param {any[]} specs
 */
function pushHours(fixture, specs) {
  const registry = fixture.mechanismRegistry;
  if (specs.some((spec) => !registry.get(spec.type).marks)) return windowTicks(fixture);
  const maxStep = getClockMaxStep(fixture.window);
  const steps = new Set();
  for (const mark of collectMarks(specs, fixture.window, registry)) {
    const step = hourToClockStep(mark.hour, fixture.window);
    for (const near of [step - 1, step, step + 1]) steps.add(Math.min(maxStep, Math.max(0, near)));
  }
  return [...steps].sort((a, b) => a - b).map((step) => clockHour({ step }, fixture.window));
}

/** @param {LevelFixture} fixture @returns {any[]} Mechanism specs whose type declares pushProbes. */
function pushingSpecs(fixture) {
  const registry = fixture.mechanismRegistry;
  return (fixture.world.mechanisms?.specs ?? []).filter(
    (/** @type {any} */ spec) => typeof registry.get(spec.type)?.pushProbes === 'function',
  );
}

/**
 * Static colliders plus every other mechanism's colliders at the hour: what a push origin must be clear of.
 * @param {LevelFixture} fixture @param {any} spec @param {number} hour
 * @returns {Collider[]}
 */
function otherColliders(fixture, spec, hour) {
  const others = fixture.world.mechanisms.specs.filter((/** @type {any} */ other) => other.id !== spec.id);
  return [
    ...fixture.world.colliders,
    ...others.flatMap(
      (/** @type {any} */ other) => fixture.mechanismRegistry.get(other.type).evaluate(other, hour).colliders,
    ),
  ];
}

/** @param {Point} point @param {Bounds} bounds @param {readonly Collider[]} colliders @param {number} radius */
const fitsClear = (point, bounds, colliders, radius) =>
  insideBounds(point, bounds, radius) && colliders.every((collider) => !isNearCollider(point, collider, radius));

/**
 * Every push target a mechanism can produce from a reachable origin (inside bounds and clear of the other colliders)
 * must fit the creature inside bounds and clear of all colliders.
 * @param {LevelFixture} fixture
 * @param {number[]} [hours]
 */
export function assertPushFreeSides(fixture, hours) {
  const registry = fixture.mechanismRegistry;
  const specs = pushingSpecs(fixture);
  if (specs.length === 0) return;
  const { bounds } = fixture.world;
  const radius = PLAYER.radius;
  for (const hour of hours ?? pushHours(fixture, specs)) {
    const colliders = collidersAt(fixture, hour);
    for (const spec of specs) {
      const blockers = otherColliders(fixture, spec, hour);
      // A target's verdict does not depend on the origin, so each distinct target is checked once, from the first
      // reachable origin that pushes to it.
      /** @type {Set<string>} */
      const checked = new Set();
      for (const { from, to } of registry.get(spec.type).pushProbes(spec, hour)) {
        const target = `${to.x}:${to.y}`;
        if (checked.has(target) || !fitsClear(from, bounds, blockers, radius)) continue;
        checked.add(target);
        const where = `mechanism "${spec.id}" pushes ${formatPoint(from)} to ${formatPoint(to)}`;
        if (!insideBounds(to, bounds, radius, PUSH_TOLERANCE)) {
          throw levelError(fixture, 'push-free-side', `${where}, outside the stage bounds`, { hour, point: to });
        }
        const blocker = colliders.find((collider) => isNearCollider(to, collider, radius - PUSH_TOLERANCE));
        if (blocker) {
          const label = /** @type {any} */ (blocker).structureId ?? `${blocker.x}, ${blocker.y}`;
          throw levelError(fixture, 'push-free-side', `${where}, inside collider ${JSON.stringify(label)}`, {
            hour,
            point: to,
          });
        }
      }
    }
  }
}

/**
 * Session at a clock step with the creature at `position`, built from the real initial session.
 * @param {LevelFixture} fixture @param {number} step @param {Point} position @param {any} [world]
 */
function sessionAtStep(fixture, step, position, world = fixture.world) {
  const initial = createSession(world);
  const clock = { step, limit: null };
  const hour = clockHour(clock, fixture.window);
  const lighting = getLighting(hour, world.sky, initial.lamps);
  const mechanisms = world.mechanisms.frameAt(hour);
  const field = world.lightField.update(lighting, mechanisms.parts);
  return {
    ...initial,
    player: { ...initial.player, x: position.x, y: position.y },
    clock,
    lighting,
    field,
    sun: lighting.sun,
    mechanisms,
    shadows: field.directionalShadows,
  };
}

/** @param {LevelFixture} fixture @param {any} spec @returns {number[]} Clock steps of the spec's marks in (min, max]. */
function markSteps(fixture, spec) {
  const maxStep = getClockMaxStep(fixture.window);
  const steps = collectMarks([spec], fixture.window, fixture.mechanismRegistry).map((mark) =>
    hourToClockStep(mark.hour, fixture.window),
  );
  return [...new Set(steps)].filter((step) => step > 0 && step <= maxStep).sort((a, b) => a - b);
}

/**
 * Pushes in both time directions through the real stepSession. Around each mark of a pushing mechanism, every one-tick
 * transition whose destination hour has push probes starts from the first probe origin that is free at the source
 * hour. The step must emit one pushed event for the mechanism with that probe's from/to, leave the creature inside
 * bounds and clear of colliders, and emit died exactly when the final position is lit.
 * @param {LevelFixture} fixture
 * @returns {Array<{ mechanismId: string, direction: 1 | -1, hour: number, died: boolean }>} The replayed pushes.
 */
export function assertPushReplays(fixture) {
  const { world, window } = fixture;
  const registry = fixture.mechanismRegistry;
  /** @type {Array<{ mechanismId: string, direction: 1 | -1, hour: number, died: boolean }>} */
  const replayed = [];
  for (const spec of pushingSpecs(fixture)) {
    for (const markStep of markSteps(fixture, spec)) {
      for (const [direction, sourceStep] of /** @type {const} */ ([
        [1, markStep - 1],
        [-1, markStep],
      ])) {
        const targetStep = sourceStep + direction;
        const sourceHour = clockHour({ step: sourceStep }, window);
        const hour = clockHour({ step: targetStep }, window);
        const sourceColliders = collidersAt(fixture, sourceHour);
        const probe = registry
          .get(spec.type)
          .pushProbes(spec, hour)
          .find((/** @type {{ from: Point }} */ candidate) =>
            fitsClear(candidate.from, world.bounds, sourceColliders, PLAYER.radius),
          );
        if (!probe) continue;
        const session = sessionAtStep(fixture, sourceStep, probe.from);
        const result = stepSession(
          session,
          toSessionInput(intent({ timeDirection: direction })),
          FIXED_STEP_SECONDS,
          world,
        );
        const where = `mechanism "${spec.id}" ${direction === 1 ? 'advancing' : 'rewinding'} from ${formatPoint(probe.from)}`;
        if (result.session.clock.step !== targetStep) {
          throw levelError(fixture, 'push-replay', `${where}: the clock did not move one tick`, { hour: sourceHour });
        }
        const pushes = result.events.filter(
          (/** @type {any} */ event) => event.type === 'pushed' && event.mechanismId === spec.id,
        );
        if (pushes.length !== 1 || !isDeepStrictEqual(pushes[0], { type: 'pushed', mechanismId: spec.id, ...probe })) {
          throw levelError(fixture, 'push-replay', `${where}: expected one pushed event to ${formatPoint(probe.to)}`, {
            hour,
            point: probe.from,
          });
        }
        const final = result.session.player;
        if (!insideBounds(final, world.bounds, PLAYER.radius, PUSH_TOLERANCE)) {
          throw levelError(fixture, 'push-replay', `${where}: pushed outside the stage bounds`, { hour, point: final });
        }
        const blocker = collidersAt(fixture, hour).find(
          (collider) => distanceToCollider(final, collider) < PLAYER.radius - PUSH_TOLERANCE,
        );
        if (blocker) {
          throw levelError(fixture, 'push-replay', `${where}: pushed into a collider`, { hour, point: final });
        }
        const died = result.events.some((/** @type {any} */ event) => event.type === 'died');
        if (died !== !sampleWorld(fixture, hour, initialLampMask(fixture)).isSafe(final)) {
          throw levelError(
            fixture,
            'push-replay',
            `${where}: ${died ? 'died on a safe' : 'survived on a lit'} push target`,
            { hour, point: final },
          );
        }
        replayed.push({ mechanismId: spec.id, direction, hour, died });
      }
    }
  }
  return replayed;
}

/**
 * Mechanism frames are a function of the hour alone: at each mark (and the tick before it), between consecutive marks,
 * and at min/max, the frame of a session that advanced from min and of one that rewound from max equal a fresh frame.
 * Lighting is replaced by full shade so the creature never dies and the sweep covers the whole window.
 * @param {LevelFixture} fixture
 */
export function assertMechanismFramesDeterministic(fixture) {
  const { world, window } = fixture;
  const specs = world.mechanisms?.specs ?? [];
  if (specs.length === 0) return;
  const maxStep = getClockMaxStep(window);
  const marks = [...new Set(specs.flatMap((/** @type {any} */ spec) => markSteps(fixture, spec)))].sort(
    (a, b) => a - b,
  );
  const bounds = [0, ...marks, maxStep];
  const steps = new Set([0, maxStep]);
  for (const step of marks) steps.add(step - 1).add(step);
  for (let index = 1; index < bounds.length; index++) steps.add(Math.floor((bounds[index - 1] + bounds[index]) / 2));
  const shaded = { ...world, lightField: fullShadeLightField(world.bounds) };
  /** @param {any} frame */
  const comparable = (frame) => ({ parts: frame.parts, colliders: frame.colliders, states: frame.states });
  let session = createSession(shaded);
  /** @param {string} path */
  const compare = (path) => {
    if (!steps.has(session.clock.step)) return;
    const hour = clockHour(session.clock, window);
    if (!isDeepStrictEqual(comparable(session.mechanisms), comparable(world.mechanisms.frameAt(hour)))) {
      throw levelError(fixture, 'mechanism-determinism', `${path} frame differs from a fresh frame`, { hour });
    }
  };
  compare('initial');
  for (const [direction, target, path] of /** @type {const} */ ([
    [1, maxStep, 'advanced'],
    [-1, 0, 'rewound'],
  ])) {
    while (session.clock.step !== target) {
      const result = stepSession(
        session,
        toSessionInput(intent({ timeDirection: direction })),
        FIXED_STEP_SECONDS,
        shaded,
      );
      if (result.session.clock.step === session.clock.step) {
        throw levelError(fixture, 'mechanism-determinism', `clock stuck while ${path}`);
      }
      session = result.session;
      compare(path);
    }
  }
}

// ---------------------------------------------------------------------------
// Solution replay

/** @type {WeakMap<object, any>} */
const replayWorlds = new WeakMap();

/**
 * The same world with its two pure per-hour functions memoized for replays and cached world samples: mechanism frames
 * by hour, and light fields by (dynamic part array, hour, active light ids). Both are deterministic functions of those
 * inputs (protected without this memo by assertMechanismFramesDeterministic and the light-field tests, and against it
 * by assertReplayDeterministic, which compares an exact replay with a memoized one), so a cached result is the value
 * stepSession would build again. Replays that move the clock over the same hours (margin combinations, branched
 * prefixes) and samples at those hours then project each hour once. Lamp positions and the sky never change within one
 * world, so the active light ids identify the lighting.
 * @param {any} world
 * @returns {any}
 */
function replayWorld(world) {
  let memo = replayWorlds.get(world);
  if (memo) return memo;
  /** @type {Map<number, any>} */
  const frames = new Map();
  const mechanisms = world.mechanisms && {
    ...world.mechanisms,
    /** @param {number} hour @param {any} [previous] */
    frameAt(hour, previous) {
      if (previous && previous.hour === hour) return previous;
      let frame = frames.get(hour);
      if (!frame) frames.set(hour, (frame = world.mechanisms.frameAt(hour)));
      return frame;
    },
  };
  /** @type {WeakMap<object, Map<string, any>>} */
  const fields = new WeakMap();
  const lightField = {
    /** @param {any} lighting @param {readonly any[]} [extraParts] */
    update(lighting, extraParts = NO_DYNAMIC_PARTS) {
      let byLighting = fields.get(extraParts);
      if (!byLighting) fields.set(extraParts, (byLighting = new Map()));
      const key = `${lighting.hour}|${lighting.lights.map((/** @type {any} */ light) => light.id).join(',')}`;
      let field = byLighting.get(key);
      if (!field) byLighting.set(key, (field = world.lightField.update(lighting, extraParts)));
      return field;
    },
  };
  memo = { ...world, lightField, ...(mechanisms ? { mechanisms } : {}) };
  replayWorlds.set(world, memo);
  return memo;
}

/** @param {SolutionStep} step */
const describeStep = (step) => JSON.stringify(step);

/**
 * Drives stepSession one fixed step at a time from the level solution (or options.solution).
 * With frameSeconds other than one step, each frame goes through the fixed-step accumulator and one
 * intent is decided per frame, as the real loop does. With options.session, the replay continues from a session that
 * an earlier replay of the same fixture returned (sessions are immutable, so one prefix can branch into many).
 * Replays use a memoized copy of the world (see replayWorld) unless options.exact is set.
 * @param {LevelFixture} fixture
 * @param {{ solution?: SolutionStep[], frameSeconds?: number, maxTicks?: number, session?: any, exact?: boolean }} [options]
 * @returns {ReplayResult}
 */
export function replaySolution(fixture, options = {}) {
  const {
    solution = fixture.level.solution ?? [],
    frameSeconds = FIXED_STEP_SECONDS,
    maxTicks = DEFAULT_MAX_TICKS,
  } = options;
  const { window } = fixture;
  const world = options.exact ? fixture.world : replayWorld(fixture.world);
  const fixedMode = frameSeconds === FIXED_STEP_SECONDS;
  const stepDistance = PLAYER.speed * FIXED_STEP_SECONDS;
  let session = options.session ?? createSession(world);
  let acc = 0;
  let ticks = 0;
  let index = 0;
  let completed = false;
  /** @type {ReplayResult['events']} */
  const events = [];
  /** @type {number[]} */
  const hourTrace = [];
  /** @type {string[]} */
  const warnings = [];
  /** @type {ReplayResult['failure']} */
  let failure = null;
  /** @type {any} */
  let op = null;

  const hourNow = () => clockHour(session.clock, window);
  /** @param {string} reason @returns {null} */
  const fail = (reason) => {
    failure = { stepIndex: index, reason, hour: hourNow(), position: { x: session.player.x, y: session.player.y } };
    return null;
  };

  /** Decides the frame intent for the current step, or null when the step is already done. */
  const decide = (/** @type {number} */ frameSteps) => {
    const step = solution[index];
    if (!op) op = { startTick: ticks, stillTicks: 0, ran: 0, done: false, lastStep: session.clock.step };
    if (step.advanceTo !== undefined || step.rewindTo !== undefined) {
      const forward = step.advanceTo !== undefined;
      const hour = /** @type {number} */ (forward ? step.advanceTo : step.rewindTo);
      if (forward ? hour > window.max : hour < window.min) return fail('out-of-window');
      const target = hourToClockStep(hour, window);
      if (forward ? session.clock.step >= target : session.clock.step <= target) return null;
      if (session.clock.limit === (forward ? 'max' : 'min') || (op.ran > 0 && session.clock.step === op.lastStep)) {
        return fail('clock-stuck');
      }
      op.lastStep = session.clock.step;
      return intent({ timeDirection: forward ? 1 : -1 });
    }
    if (step.walkTo !== undefined) {
      const [x, y] = step.walkTo;
      const dx = x - session.player.x;
      const dy = y - session.player.y;
      const distance = Math.hypot(dx, dy);
      if (op.budget === undefined) op.budget = Math.ceil(distance / stepDistance) * 2 + 60;
      if (distance <= stepDistance * frameSteps) return null;
      if (op.stillTicks >= BLOCKED_TICKS) return fail('blocked');
      if (ticks - op.startTick > op.budget) return fail('timeout');
      return intent({ move: { x: dx, y: dy } });
    }
    if (step.interact !== undefined) {
      if (op.ran > 0) {
        const toggled = events.some(
          (event) => event.tick > op.startTick && event.type === 'lampToggled' && event.lampId === step.interact,
        );
        return toggled ? null : fail('no-lamp-toggled');
      }
      const lamp = findInteractableLamp(world.lamps ?? [], session.player);
      if (lamp?.id !== step.interact) {
        return fail(lamp ? `nearest-lamp-is-${lamp.id}` : 'lamp-out-of-reach');
      }
      return intent({ interact: true });
    }
    if (step.wait !== undefined) return op.ran >= step.wait ? null : intent({});
    return fail('unknown-step');
  };

  frames: while (!completed && !failure) {
    if (ticks >= maxTicks) {
      fail('max-ticks');
      break;
    }
    let frameSteps = 1;
    if (!fixedMode) {
      const next = advance(acc, frameSeconds, SIM.stepSeconds, SIM.maxSubsteps);
      acc = next.acc;
      frameSteps = next.steps;
      if (frameSteps === 0) continue;
    }
    let chosen = null;
    while (index < solution.length) {
      chosen = decide(frameSteps);
      if (failure) break frames;
      if (chosen) break;
      index += 1;
      op = null;
    }
    if (!chosen) {
      fail('not-completed');
      break;
    }
    const input = toSessionInput(chosen);
    for (let n = 0; n < frameSteps; n++) {
      const before = session.player;
      // Like the real loop, an interact press reaches only the first fixed step of its frame.
      const result = stepSession(session, n === 0 ? input : { ...input, interact: false }, FIXED_STEP_SECONDS, world);
      session = result.session;
      ticks += 1;
      op.ran += 1;
      op.stillTicks = session.player.x === before.x && session.player.y === before.y ? op.stillTicks + 1 : 0;
      const hour = hourNow();
      hourTrace.push(hour);
      for (const event of result.events) {
        events.push({ tick: ticks, hour, ...event });
        if (event.type === 'died' || event.type === 'reset') fail('died');
        else if (event.type === 'pushed' && !solution[index].expectPush) fail('unexpected-push');
        else if (event.type === 'completed') completed = true;
      }
      if (failure) break frames;
      if (completed) break;
    }
  }

  if (completed) {
    const left = solution.length - index - 1;
    if (left > 0) warnings.push(`${left} solution step(s) left after completed at step #${index}`);
  }
  return {
    completed,
    died: failure?.reason === 'died',
    events,
    ticks,
    hourTrace,
    final: {
      x: session.player.x,
      y: session.player.y,
      step: session.clock.step,
      hour: hourNow(),
      lampLog: session.lampLog.map((/** @type {any} */ entry) => ({ ...entry })),
    },
    warnings,
    failure,
    session,
  };
}

/** @param {LevelFixture} fixture @param {ReplayResult} result @param {SolutionStep[]} solution @param {string} label */
function replayError(fixture, result, solution, label) {
  const { stepIndex, reason, hour, position } = /** @type {NonNullable<ReplayResult['failure']>} */ (result.failure);
  const step = solution[stepIndex];
  return levelError(
    fixture,
    'solution',
    `${label}step #${stepIndex}${step ? ` ${describeStep(step)}` : ''} failed: ${reason}`,
    { hour, point: position },
  );
}

/**
 * Requires a non-empty solution for campaign levels and replays it at 60 Hz to completion.
 * @param {LevelFixture} fixture
 * @returns {ReplayResult}
 */
export function assertSolutionCompletes(fixture) {
  const solution = fixture.level.solution ?? [];
  if (solution.length === 0) {
    throw levelError(fixture, 'solution', 'campaign levels need a non-empty "solution" in their JSON');
  }
  const result = replaySolution(fixture);
  if (result.failure) throw replayError(fixture, result, solution, '');
  return result;
}

/**
 * Two identical 60 Hz replays, then 30 and 144 frames per second through the accumulator without clock drift. The first
 * replay is exact (every mechanism frame and light field built again from its inputs) and the second runs on the
 * replay memo, so their equality also protects the memoized frames and fields every other replay uses.
 */
export function assertReplayDeterministic(/** @type {LevelFixture} */ fixture) {
  const solution = fixture.level.solution ?? [];
  const first = replaySolution(fixture, { exact: true });
  const second = replaySolution(fixture);
  for (const key of /** @type {const} */ (['final', 'events', 'hourTrace'])) {
    if (!isDeepStrictEqual(first[key], second[key])) {
      throw levelError(fixture, 'determinism', `two 60 Hz replays produced different ${key}`);
    }
  }
  for (const fps of [30, 144]) {
    const result = replaySolution(fixture, { frameSeconds: 1 / fps });
    if (result.failure) throw replayError(fixture, result, solution, `${fps} fps replay: `);
    const drift = result.hourTrace.find(
      (hour) => clockHour({ step: hourToClockStep(hour, fixture.window) }, fixture.window) !== hour,
    );
    if (drift !== undefined) {
      throw levelError(fixture, 'determinism', `${fps} fps replay left the fixed-tick grid`, { hour: drift });
    }
  }
}

/**
 * Reduces a route of cell centers to its turning points as walkTo steps, optionally after an advanceTo.
 * @param {Point[]} route
 * @param {{ advanceTo?: number }} [options]
 * @returns {SolutionStep[]}
 */
export function solutionFromRoute(route, { advanceTo } = {}) {
  /** @type {Point[]} */
  const turns = [];
  route.forEach((point, index) => {
    const previous = route[index - 1];
    const next = route[index + 1];
    if (previous && next) {
      const cross = (point.x - previous.x) * (next.y - point.y) - (point.y - previous.y) * (next.x - point.x);
      if (Math.abs(cross) < 1e-9) return;
    }
    turns.push(point);
  });
  const round = (/** @type {number} */ value) => Number(value.toFixed(4));
  /** @type {SolutionStep[]} */
  const steps = advanceTo === undefined ? [] : [{ advanceTo }];
  for (const { x, y } of turns) steps.push({ walkTo: [round(x), round(y)] });
  return steps;
}

// ---------------------------------------------------------------------------
// Exploit sweep scaffold

/**
 * Sorted, deduplicated sample hours: min, every multiple of `stepHours` inside the window, max,
 * each mechanism mark with its neighboring ticks, and sunrise/sunset inside the window.
 * @param {LevelFixture} fixture
 * @param {number} [stepHours]
 * @returns {number[]}
 */
export function sweepHours(fixture, stepHours = DEFAULT_SWEEP_STEP_HOURS) {
  const { min, max } = fixture.window;
  const hours = [min, max];
  for (
    let hour = Math.ceil((min + HOUR_EPSILON) / stepHours) * stepHours;
    hour < max - HOUR_EPSILON;
    hour += stepHours
  ) {
    hours.push(Number(hour.toFixed(9)));
  }
  const specs = fixture.world.mechanisms?.specs ?? [];
  for (const mark of collectMarks(specs, fixture.window, fixture.mechanismRegistry)) {
    hours.push(mark.hour - fixture.tickHours, mark.hour, mark.hour + fixture.tickHours);
  }
  const { sunriseHour, sunsetHour } = fixture.world.sky.sun;
  for (const day of [0, 24, 48])
    hours.push(sunriseHour + day, sunsetHour + day, MOON.riseHour + day, MOON.setHour + day);
  const sorted = hours.filter((hour) => hour >= min && hour <= max).sort((a, b) => a - b);
  return sorted.filter((hour, index) => index === 0 || hour - sorted[index - 1] > HOUR_EPSILON);
}

/** @type {WeakMap<object, Map<string, Int8Array>>} */
const collisionMasks = new WeakMap();

/** @param {LevelFixture} fixture @param {number} cell */
function gridOf(fixture, cell) {
  const { bounds } = fixture.world;
  const radius = PLAYER.radius;
  const originX = bounds.minX + radius;
  const originY = bounds.minY + radius;
  const columns = Math.floor((bounds.maxX - radius - originX) / cell + HOUR_EPSILON) + 1;
  const rows = Math.floor((bounds.maxY - radius - originY) / cell + HOUR_EPSILON) + 1;
  return { originX, originY, columns, rows, cell };
}

/** @param {readonly Collider[]} colliders @param {ReturnType<typeof gridOf>} grid */
function collisionMask(colliders, grid) {
  let byGrid = collisionMasks.get(colliders);
  if (!byGrid) collisionMasks.set(colliders, (byGrid = new Map()));
  const key = `${grid.originX}:${grid.originY}:${grid.columns}:${grid.rows}:${grid.cell}`;
  let mask = byGrid.get(key);
  if (!mask) {
    mask = new Int8Array(grid.columns * grid.rows).fill(1);
    const reach = PLAYER.radius + CELL_CLEARANCE;
    // Only cells inside a collider's grown box can be blocked by it; the verdict is still the exact distance.
    for (const collider of colliders) {
      const fromColumn = Math.max(0, Math.floor((collider.x - collider.w / 2 - reach - grid.originX) / grid.cell));
      const toColumn = Math.min(
        grid.columns - 1,
        Math.ceil((collider.x + collider.w / 2 + reach - grid.originX) / grid.cell),
      );
      const fromRow = Math.max(0, Math.floor((collider.y - collider.d / 2 - reach - grid.originY) / grid.cell));
      const toRow = Math.min(
        grid.rows - 1,
        Math.ceil((collider.y + collider.d / 2 + reach - grid.originY) / grid.cell),
      );
      for (let row = fromRow; row <= toRow; row++) {
        for (let column = fromColumn; column <= toColumn; column++) {
          const index = row * grid.columns + column;
          if (!mask[index]) continue;
          const point = { x: grid.originX + column * grid.cell, y: grid.originY + row * grid.cell };
          if (isNearCollider(point, collider, reach)) mask[index] = 0;
        }
      }
    }
    byGrid.set(key, mask);
  }
  return mask;
}

/**
 * Breadth-first search over open grid cells (collision-free and safe, with safe midpoints between
 * neighbors) from the cell nearest the start to any cell whose center reaches the exit.
 * @param {LevelFixture} fixture
 * @param {WorldSample} sample
 * @param {{ cell?: number }} [options]
 * @returns {Point[] | null} Cell centers from start to exit, or null.
 */
export function staticRoute(fixture, sample, { cell = DEFAULT_CELL } = {}) {
  const { world } = fixture;
  if (!world.exit) return null;
  if (!(cell > 0 && cell <= DEFAULT_CELL)) throw new Error(`Static route cell must be in (0, ${DEFAULT_CELL}]`);
  const grid = gridOf(fixture, cell);
  const { originX, originY, columns, rows } = grid;
  const free = collisionMask(sample.colliders, grid);
  const safe = new Int8Array(columns * rows).fill(-1);
  /** @param {number} index */
  const centerOf = (index) => ({
    x: originX + (index % columns) * cell,
    y: originY + Math.floor(index / columns) * cell,
  });
  /** @param {number} index */
  const open = (index) => {
    if (!free[index]) return false;
    if (safe[index] < 0) safe[index] = sample.isSafe(centerOf(index)) ? 1 : 0;
    return safe[index] === 1;
  };
  const clampIndex = (/** @type {number} */ value, /** @type {number} */ size) =>
    Math.min(size - 1, Math.max(0, Math.round(value)));
  const first =
    clampIndex((world.start.y - originY) / cell, rows) * columns +
    clampIndex((world.start.x - originX) / cell, columns);
  if (!open(first)) return null;
  const parents = new Int32Array(columns * rows).fill(-1);
  parents[first] = first;
  const queue = [first];
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head];
    const center = centerOf(index);
    if (hasReachedExit(center, world.exit)) {
      const route = [];
      for (let node = index; ; node = parents[node]) {
        route.push(centerOf(node));
        if (node === first) break;
      }
      return route.reverse();
    }
    const column = index % columns;
    const row = Math.floor(index / columns);
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nc = column + dc;
      const nr = row + dr;
      if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue;
      const next = nr * columns + nc;
      if (parents[next] >= 0 || !open(next)) continue;
      if (!sample.isSafe({ x: center.x + (dc * cell) / 2, y: center.y + (dr * cell) / 2 })) continue;
      parents[next] = index;
      queue.push(next);
    }
  }
  return null;
}

/**
 * Static route at every sample hour and lamp mask.
 * @param {LevelFixture} fixture
 * @param {{ hours?: number[], lampMasks?: number[], cell?: number }} [options]
 * @returns {Array<{ hour: number, lampMask: number, route: Point[] | null }>}
 */
export function sweepStaticRoutes(fixture, options = {}) {
  const { hours = sweepHours(fixture), lampMasks = allLampMasks(fixture), cell = DEFAULT_CELL } = options;
  const results = [];
  for (const lampMask of lampMasks) {
    for (const hour of hours) {
      results.push({ hour, lampMask, route: staticRoute(fixture, sampleWorld(fixture, hour, lampMask), { cell }) });
    }
  }
  return results;
}

/**
 * Groups consecutive sampled hours that have a static route into [from, to] bands.
 * @param {Array<{ hour: number, lampMask: number, route: Point[] | null }>} results
 * @param {number} [lampMask]
 * @returns {Array<[number, number]>}
 */
export function staticRouteBands(results, lampMask = 0) {
  /** @type {Array<[number, number]>} */
  const bands = [];
  let open = false;
  for (const { hour, route } of results
    .filter((result) => result.lampMask === lampMask)
    .sort((a, b) => a.hour - b.hour)) {
    if (route && open) bands[bands.length - 1][1] = hour;
    else if (route) bands.push([hour, hour]);
    open = route !== null;
  }
  return bands;
}

/** @param {Array<[number, number]>} bands */
const formatBands = (bands) =>
  bands.length ? bands.map(([from, to]) => `${formatHour(from)}–${formatHour(to)}`).join(', ') : 'none';

/**
 * X1 ('min'), X2 ('max') or X3 ('all'): no static route at the selected sample hours, except declared exemptions.
 * @param {LevelFixture} fixture
 * @param {Array<{ hour: number, lampMask: number, route: Point[] | null }>} results
 * @param {{ hours?: 'min' | 'max' | 'all', exempt?: Array<{ lampMask: number, from: number, to: number }> }} [options]
 */
export function expectNoStaticRoute(fixture, results, { hours = 'all', exempt = [] } = {}) {
  const { min, max } = fixture.window;
  const selected = results.filter(({ hour }) =>
    hours === 'min'
      ? Math.abs(hour - min) < HOUR_EPSILON
      : hours === 'max'
        ? Math.abs(hour - max) < HOUR_EPSILON
        : true,
  );
  if (selected.length === 0) throw levelError(fixture, `no-static-route:${hours}`, 'no sampled hour matches');
  for (const { hour, lampMask, route } of selected) {
    if (!route) continue;
    if (exempt.some((range) => range.lampMask === lampMask && hour >= range.from && hour <= range.to)) continue;
    throw levelError(
      fixture,
      `no-static-route:${hours}`,
      `static route from start to exit without touching the clock (lamp mask ${lampMask}, ${route.length} cells; bands: ${formatBands(staticRouteBands(results, lampMask))})`,
      { hour, point: route[Math.floor(route.length / 2)] },
    );
  }
}

/**
 * X4: the static route bands lie within [from - tolerance, to + tolerance] and cover [from + tolerance, to - tolerance].
 * @param {LevelFixture} fixture
 * @param {Array<{ hour: number, lampMask: number, route: Point[] | null }>} results
 * @param {[number, number]} band
 * @param {number} [tolerance]
 * @param {number} [lampMask]
 */
export function expectRouteBand(fixture, results, band, tolerance = 0.25, lampMask = 0) {
  const found = staticRouteBands(results, lampMask);
  const [from, to] = band;
  const expected = `expected route band ${formatHour(from)}–${formatHour(to)} ± ${tolerance} h, found ${formatBands(found)}`;
  for (const [bandFrom, bandTo] of found) {
    if (bandFrom < from - tolerance - HOUR_EPSILON || bandTo > to + tolerance + HOUR_EPSILON) {
      throw levelError(fixture, 'route-band', expected, { hour: bandFrom < from - tolerance ? bandFrom : bandTo });
    }
  }
  const sampled = results.filter((result) => result.lampMask === lampMask);
  for (const { hour, route } of sampled) {
    if (route || hour < from + tolerance - HOUR_EPSILON || hour > to - tolerance + HOUR_EPSILON) continue;
    throw levelError(fixture, 'route-band', expected, { hour });
  }
  if (found.length === 0) throw levelError(fixture, 'route-band', expected);
}
