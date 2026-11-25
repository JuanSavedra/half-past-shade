// @ts-check
import { CLOCK, LAMP, PLAYER, SUN } from '../config.js';
import { convexHull, pointInPolygon } from '../shadow/geometry.js';
import { resolveTimeWindow } from '../time/clock.js';
import { compileLevel } from './compile.js';
import { KIT } from './kit.js';
import { isRightAngleRotation } from './rotation.js';
import { TREE_KEYS, ROCK_KEYS, BUSH_KEYS, validateTree, validateRock, validateBush } from './natural.js';
import { collectMarks, mechanismRegistry, prepareMechanisms, validateMechanisms } from '../mechanisms/registry.js';

/** @import { KitPiece, LevelIssue, MechanismRegistry, NumberRule, PieceCheck } from '../types.js' */

/*
 * Level schema, version 1. Top-level keys (any other key is an error):
 *
 *   schemaVersion  required  1
 *   id             required  kebab-case stage id; also the key of COPY.stages
 *   theme          required  one of LEVEL_THEMES
 *   camera         optional  { mode?: fixed|follow, focus: {x,y,z}, offset?: {x, y > 0, z}, verticalSpan > 0, horizontalSpan > 0 };
 *                            absent = the default fixed overview; zones?: [{ minX < maxX, minY < maxY, verticalSpan > 0,
 *                            horizontalSpan > 0, shift?: {x, y} }] reframe a follow camera while the creature is inside
 *   island         optional  { radiusX > 0, radiusY > 0, depth > 0, seed } (decorative)
 *   bounds         required  { minX, maxX, minY, maxY }, each span > 2 * PLAYER.radius
 *   start          required  { x, y }: inside bounds by PLAYER.radius and clear of colliders
 *   exit           optional  { kind?: 'rect', x, y, w > 0, d > 0 } (center entry) or
 *                            { kind: 'flag', x, y, radius > 0 } (contact includes the creature radius);
 *                            inside bounds with a reachable center
 *   time           required  { min, max } unwrapped hours: 0 <= min < 24, min < max <= CLOCK.maxHour,
 *                            max - min <= CLOCK.hoursPerDay
 *   sun            optional  { azimuthOffsetDegrees?, maxElevationDegrees? in (SUN.minElevationDegrees, 90] }
 *   moon           optional  absent = default moon; null = stage without a moon; or
 *                            { azimuthOffsetDegrees?, phase? in [0, 1) (cosmetic only) }; rise/set hours are global
 *   lamps          optional  at most LAMP.maxPerLevel [{ id, x, y, h > 0, radius > 0, initiallyOn: boolean }]
 *                            (no other key); (x, y) inside bounds; the light point (x, y, h) may lie inside no
 *                            occluder but its own post, including mechanism parts at sampled hours
 *   mechanisms     optional  [{ id, type, ...keys validated by the type in src/mechanisms/<type>.js }]
 *   rules          required  { lethalLight: boolean }
 *   solution       optional  [step]: each step has exactly one of
 *                              advanceTo: hour in [time.min, time.max]   rewindTo: hour in [time.min, time.max]
 *                              walkTo: [x, y] inside bounds by PLAYER.radius   interact: an existing lamps[].id
 *                              wait: integer >= 1 (idle ticks)
 *                            plus optional expectPush: true; required by the level tests for every campaign stage
 *   structures     required  [{ id, type, x, y, rotationDegrees?, collision?: 'none', appearance?, cutaway?: boolean,
 *                            ...keys of the kit piece named by type }]; may lie outside bounds (scenery).
 *                            rotationDegrees is any finite angle; a non-right angle requires collision: 'none'
 *                            (scenery with exact shadows), and collision is only allowed with such an angle
 *                            appearance is 'cave'|'vault' unless the piece exports its own appearances list;
 *                            cutaway is presentation only (always translucent) and never compiled into parts
 *   trees          optional  [{ id, x, y, height > 0, radius > 0, seed }]
 *   rocks          optional  [{ id, x, y, z >= 0, rx, ry, rz > 0, seed, floating?, cutaway?, appearance?: 'cave' }]
 *   bushes         optional  [{ id, x, y, rx, ry, h > 0, seed }] (grounded foliage that collides and casts shade)
 *   path           optional  { from: {x,y}, to: {x,y}, halfWidth > 0 } (decorative)
 *   gardens        optional  [{ x, y, radius > 0, seed, flowers?: boolean }] (decorative round clump) or
 *                            [{ x, y, w > 0, d > 0, seed, flowers?: boolean }] (decorative rectangular garden bed)
 *   banners        optional  [{ x, y, z, w > 0, h > 0 }] (decorative)
 *   lanterns       optional  [{ x, y, z }] (decorative; not gameplay lights)
 *   ivy            optional  [{ x, y, z, length > 0 }] (decorative)
 *   murals         optional  [{ x, y, z, w > 0, h > 0, motif: one of MURAL_MOTIFS }] (decorative): a flat painting
 *                            in the vertical x-z plane facing +y, centered at (x, y) and height z, with z >= h / 2;
 *                            never compiled into parts, colliders, covers, or voids
 *
 * Structures, trees, rocks, bushes, lamps and mechanisms share one id space. Every number must be finite.
 */

export const LEVEL_SCHEMA_VERSION = 1;
export const LEVEL_THEMES = Object.freeze(['meadow', 'forest', 'castle']);
/** Drawings a level may paint on a wall; each is modeled in code by src/world/mural-view.js. */
export const MURAL_MOTIFS = Object.freeze(['shadow-and-sun']);

const TOP_LEVEL_KEYS = Object.freeze([
  'schemaVersion',
  'id',
  'theme',
  'camera',
  'island',
  'bounds',
  'start',
  'exit',
  'ending',
  'time',
  'sun',
  'moon',
  'lamps',
  'mechanisms',
  'rules',
  'solution',
  'structures',
  'trees',
  'rocks',
  'bushes',
  'path',
  'gardens',
  'banners',
  'lanterns',
  'ivy',
  'murals',
]);
const STRUCTURE_COMMON_KEYS = Object.freeze([
  'id',
  'type',
  'x',
  'y',
  'rotationDegrees',
  'collision',
  'appearance',
  'cutaway',
]);
const STRUCTURE_APPEARANCES = Object.freeze(['cave', 'vault']);
const EXIT_KINDS = Object.freeze(['rect', 'flag']);
const EXIT_KEYS = Object.freeze({ rect: ['kind', 'x', 'y', 'w', 'd'], flag: ['kind', 'x', 'y', 'radius'] });
const LAMP_KEYS = Object.freeze(['id', 'x', 'y', 'h', 'radius', 'initiallyOn']);
const SOLUTION_OPERATIONS = Object.freeze(['advanceTo', 'rewindTo', 'walkTo', 'interact', 'wait']);
const SOLUTION_KEYS = Object.freeze([...SOLUTION_OPERATIONS, 'expectPush']);
const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_VALUE_LENGTH = 40;

/** @param {unknown} value @returns {value is Record<string, any>} */
const isPlainObject = (value) =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

/** @param {unknown} value @returns {value is number} */
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);

/** @param {unknown} value */
function describeValue(value) {
  if (value === undefined) return '(missing)';
  let text;
  if (typeof value === 'number') text = String(value);
  else {
    try {
      text = JSON.stringify(value) ?? String(value);
    } catch {
      text = String(value);
    }
  }
  return text.length > MAX_VALUE_LENGTH ? `${text.slice(0, MAX_VALUE_LENGTH - 3)}...` : text;
}

/** @param {string} base @param {string} key */
const join = (base, key) => (base && key ? `${base}.${key}` : base || key);

/** @param {NumberRule} rule */
function describeNumberRule(rule) {
  const limits = [];
  if (rule.gt !== undefined) limits.push(`> ${rule.gt}`);
  if (rule.gte !== undefined) limits.push(`>= ${rule.gte}`);
  if (rule.lt !== undefined) limits.push(`< ${rule.lt}`);
  if (rule.lte !== undefined) limits.push(`<= ${rule.lte}`);
  return [rule.integer ? 'an integer' : 'a finite number', ...limits].join(' ');
}

/** @param {number} value @param {NumberRule} rule */
const satisfies = (value, rule) =>
  (!rule.integer || Number.isInteger(value)) &&
  (rule.gt === undefined || value > rule.gt) &&
  (rule.gte === undefined || value >= rule.gte) &&
  (rule.lt === undefined || value < rule.lt) &&
  (rule.lte === undefined || value <= rule.lte);

/**
 * Pure static validation of one level. Never throws for bad data; collects every issue with a readable path.
 * Geometric checks (start, exit, lamps) run only when the data is structurally valid, so invalid data is never compiled.
 * @param {unknown} level
 * @param {{ kit?: Readonly<Record<string, KitPiece>>, mechanisms?: MechanismRegistry }} [options]
 * @returns {{ ok: boolean, errors: LevelIssue[] }}
 */
export function validateLevel(level, { kit = KIT, mechanisms = mechanismRegistry } = {}) {
  /** @type {LevelIssue[]} */
  const errors = [];
  const reported = new Set();
  /** @param {string} path @param {string} message */
  const report = (path, message) => {
    errors.push({ path, message });
    reported.add(path);
  };

  if (!isPlainObject(level)) {
    report('', `level must be an object (got ${describeValue(level)})`);
    return { ok: false, errors };
  }

  /** @type {Map<string, string>} */
  const ids = new Map();
  /** @type {{ path: string, prefix: string, key: string, value: string }[]} */
  const refs = [];

  /**
   * @param {Record<string, any>} target
   * @param {string} base
   * @param {string} [label]
   * @returns {PieceCheck}
   */
  const checker = (target, base, label) => {
    const prefix = label ? `${JSON.stringify(label)}: ` : '';
    /** @param {string} key @param {string} message */
    const fail = (key, message) => report(join(base, key), `${prefix}${message}`);
    return {
      number(key, rule = {}) {
        const value = target[key];
        if (value === undefined && rule.optional) return;
        if (!isFiniteNumber(value) || !satisfies(value, rule)) {
          fail(key, `${key} must be ${describeNumberRule(rule)} (got ${describeValue(value)})`);
        }
      },
      boolean(key, { optional = false } = {}) {
        const value = target[key];
        if (value === undefined && optional) return;
        if (typeof value !== 'boolean') fail(key, `${key} must be true or false (got ${describeValue(value)})`);
      },
      oneOf(key, values, { optional = false } = {}) {
        const value = target[key];
        if (value === undefined && optional) return;
        if (!values.includes(value)) {
          fail(
            key,
            `${key} must be one of ${values.map((item) => JSON.stringify(item)).join(', ')} (got ${describeValue(value)})`,
          );
        }
      },
      ref(key, { optional = false } = {}) {
        const value = target[key];
        if (value === undefined && optional) return;
        if (typeof value !== 'string' || value === '') {
          fail(key, `${key} must be the id of another level item (got ${describeValue(value)})`);
          return;
        }
        refs.push({ path: join(base, key), prefix, key, value });
      },
      fail,
      level: /** @type {Record<string, any>} */ (level),
    };
  };

  /** @param {Record<string, any>} target @param {readonly string[]} allowed @param {string} base @param {string} [label] */
  const checkKeys = (target, allowed, base, label) => {
    const prefix = label ? `${JSON.stringify(label)}: ` : '';
    for (const key of Object.keys(target)) {
      if (!allowed.includes(key)) {
        report(join(base, key), `${prefix}unknown key ${JSON.stringify(key)} (allowed: ${allowed.join(', ')})`);
      }
    }
  };

  /**
   * @param {string} path
   * @param {boolean} required
   * @returns {Record<string, any> | null}
   */
  const objectAt = (path, required) => {
    const value = /** @type {Record<string, any>} */ (level)[path];
    if (value === undefined && !required) return null;
    if (!isPlainObject(value)) {
      report(path, `${path} must be an object (got ${describeValue(value)})`);
      return null;
    }
    return value;
  };

  /** @param {Record<string, any>} target @param {string} key @param {string} base @param {readonly string[]} axes @param {boolean} [optional] */
  const point = (target, key, base, axes, optional = false) => {
    const value = target[key];
    if (value === undefined && optional) return;
    const path = join(base, key);
    if (!isPlainObject(value)) {
      report(path, `${path} must be an object with ${axes.join(', ')} (got ${describeValue(value)})`);
      return;
    }
    checkKeys(value, axes, path);
    const check = checker(value, path);
    for (const axis of axes) check.number(axis);
  };

  /**
   * @param {string} key
   * @param {boolean} required
   * @param {(item: Record<string, any>, path: string) => void} visit
   */
  const listAt = (key, required, visit) => {
    const value = /** @type {Record<string, any>} */ (level)[key];
    if (value === undefined && !required) return;
    if (!Array.isArray(value)) {
      report(key, `${key} must be an array (got ${describeValue(value)})`);
      return;
    }
    value.forEach((item, index) => {
      const path = `${key}[${index}]`;
      if (!isPlainObject(item)) report(path, `${path} must be an object (got ${describeValue(item)})`);
      else visit(item, path);
    });
  };

  /** @param {Record<string, any>} item @param {string} path @returns {string | undefined} */
  const registerId = (item, path) => {
    const id = item.id;
    if (typeof id !== 'string' || id === '') {
      report(`${path}.id`, `id must be a non-empty string (got ${describeValue(id)})`);
      return undefined;
    }
    const previous = ids.get(id);
    if (previous) report(`${path}.id`, `id ${JSON.stringify(id)} is already used by ${previous}`);
    else ids.set(id, path);
    return id;
  };

  const root = /** @type {Record<string, any>} */ (level);
  const top = checker(root, '');

  if (root.schemaVersion === undefined) {
    report('schemaVersion', `schemaVersion is missing; add "schemaVersion": ${LEVEL_SCHEMA_VERSION}`);
  } else if (root.schemaVersion !== LEVEL_SCHEMA_VERSION) {
    report(
      'schemaVersion',
      `schemaVersion ${describeValue(root.schemaVersion)} is not supported (expected ${LEVEL_SCHEMA_VERSION})`,
    );
  }

  checkKeys(root, TOP_LEVEL_KEYS, '');

  if (typeof root.id !== 'string' || !ID_PATTERN.test(root.id)) {
    report('id', `id must be a kebab-case string such as "leaving-the-cave" (got ${describeValue(root.id)})`);
  }
  top.oneOf('theme', LEVEL_THEMES);

  const camera = objectAt('camera', false);
  if (camera) {
    checkKeys(camera, ['mode', 'focus', 'offset', 'verticalSpan', 'horizontalSpan', 'zones'], 'camera');
    if (camera.zones !== undefined) {
      if (!Array.isArray(camera.zones)) {
        report('camera.zones', `camera.zones must be an array (got ${describeValue(camera.zones)})`);
      } else {
        camera.zones.forEach((zone, index) => {
          const base = `camera.zones[${index}]`;
          if (!isPlainObject(zone)) {
            report(base, `${base} must be an object (got ${describeValue(zone)})`);
            return;
          }
          checkKeys(zone, ['minX', 'maxX', 'minY', 'maxY', 'verticalSpan', 'horizontalSpan', 'shift'], base);
          const check = checker(zone, base);
          for (const key of ['minX', 'maxX', 'minY', 'maxY']) check.number(key);
          check.number('verticalSpan', { gt: 0 });
          check.number('horizontalSpan', { gt: 0 });
          point(zone, 'shift', base, ['x', 'y'], true);
          if (isFiniteNumber(zone.minX) && isFiniteNumber(zone.maxX) && zone.minX >= zone.maxX) {
            report(join(base, 'maxX'), `${base}: maxX must be greater than minX`);
          }
          if (isFiniteNumber(zone.minY) && isFiniteNumber(zone.maxY) && zone.minY >= zone.maxY) {
            report(join(base, 'maxY'), `${base}: maxY must be greater than minY`);
          }
        });
      }
    }
    point(camera, 'focus', 'camera', ['x', 'y', 'z']);
    point(camera, 'offset', 'camera', ['x', 'y', 'z'], true);
    if (isPlainObject(camera.offset) && Number.isFinite(camera.offset.y)) {
      checker(camera.offset, 'camera.offset').number('y', { gt: 0 });
    }
    const check = checker(camera, 'camera');
    check.oneOf('mode', ['fixed', 'follow'], { optional: true });
    check.number('verticalSpan', { gt: 0 });
    check.number('horizontalSpan', { gt: 0 });
  }

  const island = objectAt('island', false);
  if (island) {
    checkKeys(island, ['radiusX', 'radiusY', 'depth', 'seed'], 'island');
    const check = checker(island, 'island');
    check.number('radiusX', { gt: 0 });
    check.number('radiusY', { gt: 0 });
    check.number('depth', { gt: 0 });
    check.number('seed');
  }

  const bounds = objectAt('bounds', true);
  if (bounds) {
    const axes = ['minX', 'maxX', 'minY', 'maxY'];
    checkKeys(bounds, axes, 'bounds');
    const check = checker(bounds, 'bounds');
    for (const axis of axes) check.number(axis);
    const span = 2 * PLAYER.radius;
    if (isFiniteNumber(bounds.minX) && isFiniteNumber(bounds.maxX) && !(bounds.maxX - bounds.minX > span)) {
      check.fail('maxX', `maxX - minX must be greater than ${span} (got ${bounds.maxX - bounds.minX})`);
    }
    if (isFiniteNumber(bounds.minY) && isFiniteNumber(bounds.maxY) && !(bounds.maxY - bounds.minY > span)) {
      check.fail('maxY', `maxY - minY must be greater than ${span} (got ${bounds.maxY - bounds.minY})`);
    }
  }

  point(root, 'start', '', ['x', 'y']);

  const exit = objectAt('exit', false);
  if (exit) {
    const kind = exit.kind ?? 'rect';
    const check = checker(exit, 'exit');
    if (!EXIT_KINDS.includes(kind)) check.oneOf('kind', EXIT_KINDS);
    else {
      checkKeys(exit, EXIT_KEYS[/** @type {'rect' | 'flag'} */ (kind)], 'exit');
      check.number('x');
      check.number('y');
      if (kind === 'flag') check.number('radius', { gt: 0 });
      else {
        check.number('w', { gt: 0 });
        check.number('d', { gt: 0 });
      }
    }
  }

  const ending = objectAt('ending', false);
  if (ending) {
    checkKeys(ending, ['companion', 'lapStart', 'lapExit'], 'ending');
    point(ending, 'companion', 'ending', ['x', 'y', 'z']);
    point(ending, 'lapStart', 'ending', ['x', 'y']);
    point(ending, 'lapExit', 'ending', ['x', 'y', 'w', 'd']);
    if (isPlainObject(ending.companion)) checker(ending.companion, 'ending.companion').number('z', { gt: 0 });
    if (isPlainObject(ending.lapExit)) {
      const check = checker(ending.lapExit, 'ending.lapExit');
      check.number('w', { gt: 0 });
      check.number('d', { gt: 0 });
    }
    if (!exit) report('ending', 'ending requires an exit');
    else if ((exit.kind ?? 'rect') !== 'rect') report('ending', 'ending requires a rectangle exit');
  }

  const time = objectAt('time', true);
  if (time) {
    checkKeys(time, ['min', 'max'], 'time');
    const check = checker(time, 'time');
    check.number('min');
    check.number('max');
    const { min, max } = time;
    if (isFiniteNumber(min)) {
      if (min < 0) check.fail('min', `time.min (${min}) must be >= 0`);
      else if (min >= CLOCK.hoursPerDay) check.fail('min', `time.min (${min}) must be < ${CLOCK.hoursPerDay}`);
    }
    if (isFiniteNumber(max)) {
      if (max > CLOCK.maxHour) check.fail('max', `time.max (${max}) must be <= ${CLOCK.maxHour} (unwrapped hours)`);
      else if (isFiniteNumber(min)) {
        if (max <= min) check.fail('max', `time.max (${max}) must be greater than time.min (${min})`);
        else if (max - min > CLOCK.hoursPerDay) {
          check.fail('max', `time window (${min} to ${max}) must span at most ${CLOCK.hoursPerDay} hours`);
        }
      }
    }
  }

  const sun = objectAt('sun', false);
  if (sun) {
    checkKeys(sun, ['azimuthOffsetDegrees', 'maxElevationDegrees'], 'sun');
    const check = checker(sun, 'sun');
    check.number('azimuthOffsetDegrees', { optional: true });
    check.number('maxElevationDegrees', { optional: true, gt: SUN.minElevationDegrees, lte: 90 });
  }

  if (root.moon !== undefined && root.moon !== null) {
    const moon = objectAt('moon', false);
    if (moon) {
      checkKeys(moon, ['azimuthOffsetDegrees', 'phase'], 'moon');
      const check = checker(moon, 'moon');
      check.number('azimuthOffsetDegrees', { optional: true });
      check.number('phase', { optional: true, gte: 0, lt: 1 });
    }
  }

  const rules = objectAt('rules', true);
  if (rules) {
    checkKeys(rules, ['lethalLight'], 'rules');
    checker(rules, 'rules').boolean('lethalLight');
  }

  const knownTypes = Object.keys(kit).sort();
  listAt('structures', true, (structure, path) => {
    const id = registerId(structure, path);
    const check = checker(structure, path, id);
    const piece = typeof structure.type === 'string' ? kit[structure.type] : undefined;
    if (piece) checkKeys(structure, [...STRUCTURE_COMMON_KEYS, ...piece.keys], path, id);
    else {
      check.fail('type', `unknown structure type ${describeValue(structure.type)} (known: ${knownTypes.join(', ')})`);
    }
    check.number('x');
    check.number('y');
    check.number('rotationDegrees', { optional: true });
    check.boolean('cutaway', { optional: true });
    checkRotation(structure, check);
    const appearances = piece?.appearances ?? STRUCTURE_APPEARANCES;
    if (appearances.length > 0) check.oneOf('appearance', appearances, { optional: true });
    else if (structure.appearance !== undefined) {
      check.fail(
        'appearance',
        `${structure.type} does not take an appearance (got ${describeValue(structure.appearance)})`,
      );
    }
    if (piece) piece.validate(/** @type {any} */ (structure), check);
  });

  listAt('trees', false, (tree, path) => {
    const id = registerId(tree, path);
    checkKeys(tree, ['id', ...TREE_KEYS], path, id);
    validateTree(/** @type {any} */ (tree), checker(tree, path, id));
  });

  listAt('rocks', false, (rock, path) => {
    const id = registerId(rock, path);
    checkKeys(rock, ['id', ...ROCK_KEYS], path, id);
    validateRock(/** @type {any} */ (rock), checker(rock, path, id));
  });

  listAt('bushes', false, (bush, path) => {
    const id = registerId(bush, path);
    checkKeys(bush, ['id', ...BUSH_KEYS], path, id);
    validateBush(/** @type {any} */ (bush), checker(bush, path, id));
  });

  /** @type {Record<string, any>[]} */
  const lamps = [];
  if (Array.isArray(root.lamps) && root.lamps.length > LAMP.maxPerLevel) {
    report('lamps', `lamps must have at most ${LAMP.maxPerLevel} items (got ${root.lamps.length})`);
  }
  listAt('lamps', false, (lamp, path) => {
    const id = registerId(lamp, path);
    checkKeys(lamp, LAMP_KEYS, path, id);
    const check = checker(lamp, path, id);
    check.number('x');
    check.number('y');
    check.number('h', { gt: 0 });
    check.number('radius', { gt: 0 });
    check.boolean('initiallyOn');
    lamps.push(lamp);
  });

  listAt('mechanisms', false, (mechanism, path) => registerId(mechanism, path));
  for (const issue of validateMechanisms(level, mechanisms, { kit })) report(issue.path, issue.message);

  const window = time && isFiniteNumber(time.min) && isFiniteNumber(time.max) ? time : null;
  const walkable =
    bounds && ['minX', 'maxX', 'minY', 'maxY'].every((axis) => isFiniteNumber(bounds[axis])) ? bounds : null;
  const lampIds = lamps.map((lamp) => lamp.id).filter((id) => typeof id === 'string');
  listAt('solution', false, (step, stepPath) => {
    checkKeys(step, SOLUTION_KEYS, stepPath);
    const operations = SOLUTION_OPERATIONS.filter((key) => step[key] !== undefined);
    if (operations.length !== 1) {
      const found = operations.length ? ` (got ${operations.join(', ')})` : '';
      report(stepPath, `${stepPath} must have exactly one of ${SOLUTION_OPERATIONS.join(', ')}${found}`);
    }
    const check = checker(step, stepPath);
    if (step.expectPush !== undefined && step.expectPush !== true) {
      check.fail('expectPush', `expectPush must be true when present (got ${describeValue(step.expectPush)})`);
    }
    for (const key of ['advanceTo', 'rewindTo']) {
      if (step[key] === undefined) continue;
      check.number(key, window ? { gte: window.min, lte: window.max } : {});
    }
    if (step.walkTo !== undefined) {
      const target = step.walkTo;
      if (!Array.isArray(target) || target.length !== 2 || !target.every(isFiniteNumber)) {
        check.fail('walkTo', `walkTo must be [x, y] with finite numbers (got ${describeValue(target)})`);
      } else if (walkable) {
        const margin = PLAYER.radius;
        const [x, y] = target;
        if (
          x < walkable.minX + margin ||
          x > walkable.maxX - margin ||
          y < walkable.minY + margin ||
          y > walkable.maxY - margin
        ) {
          check.fail('walkTo', `walkTo (${x}, ${y}) must be inside bounds by at least the creature radius ${margin}`);
        }
      }
    }
    if (step.interact !== undefined && !lampIds.includes(step.interact)) {
      check.fail('interact', `interact must be the id of a lamp (got ${describeValue(step.interact)})`);
    }
    if (step.wait !== undefined) check.number('wait', { integer: true, gte: 1 });
  });

  const path = objectAt('path', false);
  if (path) {
    checkKeys(path, ['from', 'to', 'halfWidth'], 'path');
    point(path, 'from', 'path', ['x', 'y']);
    point(path, 'to', 'path', ['x', 'y']);
    checker(path, 'path').number('halfWidth', { gt: 0 });
  }

  listAt('gardens', false, (garden, itemPath) => {
    checkKeys(garden, ['x', 'y', 'radius', 'w', 'd', 'seed', 'flowers'], itemPath);
    const check = checker(garden, itemPath);
    check.number('x');
    check.number('y');
    // A round clump has a radius; a rectangular bed has w and d instead.
    if (garden.w === undefined && garden.d === undefined) check.number('radius', { gt: 0 });
    else {
      if (garden.radius !== undefined) check.fail('radius', 'a garden has either radius or w and d, not both');
      check.number('w', { gt: 0 });
      check.number('d', { gt: 0 });
    }
    check.number('seed');
    check.boolean('flowers', { optional: true });
  });

  listAt('banners', false, (banner, itemPath) => {
    checkKeys(banner, ['x', 'y', 'z', 'w', 'h'], itemPath);
    const check = checker(banner, itemPath);
    for (const key of ['x', 'y', 'z']) check.number(key);
    check.number('w', { gt: 0 });
    check.number('h', { gt: 0 });
  });

  listAt('lanterns', false, (lantern, itemPath) => {
    checkKeys(lantern, ['x', 'y', 'z'], itemPath);
    const check = checker(lantern, itemPath);
    for (const key of ['x', 'y', 'z']) check.number(key);
  });

  listAt('ivy', false, (ivy, itemPath) => {
    checkKeys(ivy, ['x', 'y', 'z', 'length'], itemPath);
    const check = checker(ivy, itemPath);
    for (const key of ['x', 'y', 'z']) check.number(key);
    check.number('length', { gt: 0 });
  });

  listAt('murals', false, (mural, itemPath) => {
    checkKeys(mural, ['x', 'y', 'z', 'w', 'h', 'motif'], itemPath);
    const check = checker(mural, itemPath);
    for (const key of ['x', 'y', 'z']) check.number(key);
    check.number('w', { gt: 0 });
    check.number('h', { gt: 0 });
    check.oneOf('motif', MURAL_MOTIFS);
    if (isFiniteNumber(mural.z) && isFiniteNumber(mural.h) && mural.h > 0 && mural.z < mural.h / 2) {
      check.fail('z', `z must be at least h / 2 so the mural stays above the ground (got ${mural.z})`);
    }
  });

  for (const ref of refs) {
    if (!ids.has(ref.value)) {
      report(ref.path, `${ref.prefix}${JSON.stringify(ref.key)} references unknown id ${JSON.stringify(ref.value)}`);
    }
  }

  findNonFiniteNumbers(level, '', reported, report);

  if (errors.length === 0) checkGeometry(/** @type {any} */ (level), lamps, kit, mechanisms, report);
  return { ok: errors.length === 0, errors };
}

/**
 * Colliders are exact only at right angles: other angles must opt into collisionless scenery.
 * @param {Record<string, any>} structure @param {PieceCheck} check
 */
function checkRotation(structure, check) {
  const { rotationDegrees, collision } = structure;
  if (collision !== undefined && collision !== 'none') {
    check.fail('collision', `collision must be "none" when present (got ${describeValue(collision)})`);
    return;
  }
  if (rotationDegrees !== undefined && !isFiniteNumber(rotationDegrees)) return;
  const rightAngle = isRightAngleRotation(rotationDegrees);
  if (!rightAngle && collision === undefined) {
    check.fail(
      'rotationDegrees',
      `rotationDegrees ${rotationDegrees} is not a multiple of 90; add "collision": "none" (colliders are exact only at right angles)`,
    );
  } else if (rightAngle && collision !== undefined) {
    check.fail('collision', '"collision" is only allowed with a non-right rotation');
  }
}

/**
 * Reports NaN and infinities anywhere in the level, including keys no rule declares.
 * @param {unknown} value @param {string} path @param {Set<string>} reported
 * @param {(path: string, message: string) => void} report
 */
function findNonFiniteNumbers(value, path, reported, report) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) && !reported.has(path)) {
      report(path, `${path} must be a finite number (got ${describeValue(value)})`);
    }
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => findNonFiniteNumbers(item, `${path}[${index}]`, reported, report));
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) findNonFiniteNumbers(item, join(path, key), reported, report);
  }
}

/**
 * @param {import('../types.js').Level & { start: { x: number, y: number } }} level
 * @param {Record<string, any>[]} lamps
 * @param {Readonly<Record<string, KitPiece>>} kit
 * @param {MechanismRegistry} mechanisms
 * @param {(path: string, message: string) => void} report
 */
function checkGeometry(level, lamps, kit, mechanisms, report) {
  const compiled = compileLevel(level, { kit });
  const { colliders } = compiled;
  const { bounds, start, exit } = level;
  const radius = PLAYER.radius;
  /** @param {number} x @param {number} y */
  const blockedBy = (x, y) =>
    colliders.find(
      (collider) =>
        Math.hypot(
          Math.max(0, Math.abs(x - collider.x) - collider.w / 2),
          Math.max(0, Math.abs(y - collider.y) - collider.d / 2),
        ) < radius,
    );
  /** @param {number} x @param {number} y @param {number} margin */
  const inside = (x, y, margin) =>
    bounds.minX + margin <= x && x <= bounds.maxX - margin && bounds.minY + margin <= y && y <= bounds.maxY - margin;

  if (!inside(start.x, start.y, radius)) {
    report('start', `start (${start.x}, ${start.y}) must be inside bounds by at least the creature radius ${radius}`);
  }
  const startBlocker = blockedBy(start.x, start.y);
  if (startBlocker) {
    report(
      'start',
      `start (${start.x}, ${start.y}) overlaps collider ${JSON.stringify(startBlocker.structureId)} (role ${startBlocker.role})`,
    );
  }

  if (exit) {
    if (exit.kind === 'flag') {
      if (!inside(exit.x, exit.y, exit.radius)) {
        report('exit', `flag exit circle at (${exit.x}, ${exit.y}) with radius ${exit.radius} must lie inside bounds`);
      }
    } else if (
      exit.x - exit.w / 2 < bounds.minX ||
      exit.x + exit.w / 2 > bounds.maxX ||
      exit.y - exit.d / 2 < bounds.minY ||
      exit.y + exit.d / 2 > bounds.maxY
    ) {
      report('exit', `exit rectangle at (${exit.x}, ${exit.y}) must lie inside bounds`);
    }
    const exitBlocker = blockedBy(exit.x, exit.y);
    if (exitBlocker) {
      report(
        'exit',
        `exit center (${exit.x}, ${exit.y}) overlaps collider ${JSON.stringify(exitBlocker.structureId)} (role ${exitBlocker.role})`,
      );
    }
  }

  if (level.ending) {
    const { companion, lapStart, lapExit } = level.ending;
    if (!inside(companion.x, companion.y, 0)) report('ending.companion', 'ending.companion must be inside bounds');
    if (!inside(lapStart.x, lapStart.y, radius))
      report('ending.lapStart', 'ending.lapStart must be inside bounds by the creature radius');
    if (blockedBy(lapStart.x, lapStart.y)) report('ending.lapStart', 'ending.lapStart overlaps a collider');
    if (
      !inside(lapExit.x, lapExit.y, 0) ||
      lapExit.x - lapExit.w / 2 < bounds.minX ||
      lapExit.x + lapExit.w / 2 > bounds.maxX ||
      lapExit.y - lapExit.d / 2 < bounds.minY ||
      lapExit.y + lapExit.d / 2 > bounds.maxY
    )
      report('ending.lapExit', 'ending.lapExit must lie inside bounds');
    if (blockedBy(lapExit.x, lapExit.y)) report('ending.lapExit', 'ending.lapExit center overlaps a collider');
    if (Math.abs(lapStart.x - lapExit.x) <= lapExit.w / 2 && Math.abs(lapStart.y - lapExit.y) <= lapExit.d / 2)
      report('ending.lapStart', 'ending.lapStart must be outside ending.lapExit');
    if (
      exit &&
      exit.kind !== 'flag' &&
      Math.abs(exit.x - lapExit.x) < (exit.w + lapExit.w) / 2 &&
      Math.abs(exit.y - lapExit.y) < (exit.d + lapExit.d) / 2
    )
      report('ending.lapExit', 'ending.lapExit must not overlap exit');
  }

  lamps.forEach((lamp, index) => {
    if (!inside(lamp.x, lamp.y, 0)) {
      report(`lamps[${index}]`, `${JSON.stringify(lamp.id)}: lamp (${lamp.x}, ${lamp.y}) must be inside bounds`);
    }
  });
  if (lamps.length > 0) checkLampPoints(level, compiled, lamps, mechanisms, report);
}

/** Hour step of the mechanism sampling grid used by the lamp-point check. */
const LAMP_SAMPLE_HOURS = 0.25;

/**
 * A lamp's light point (x, y, h) must not lie inside any occluder except its own post: point-light projection is
 * undefined there. Prisms test their footprint rectangle and z0..z1; vertex volumes test the convex hull of their xy
 * projection and their z range (conservative). Mechanism parts are sampled at time.min, time.max, every declared
 * mark, and every LAMP_SAMPLE_HOURS in between. Boundaries count as inside.
 * @param {import('../types.js').Level} level
 * @param {import('../types.js').CompiledLevel} compiled
 * @param {Record<string, any>[]} lamps
 * @param {MechanismRegistry} registry
 * @param {(path: string, message: string) => void} report
 */
function checkLampPoints(level, compiled, lamps, registry, report) {
  const window = resolveTimeWindow(level.time);
  const specs = prepareMechanisms(compiled.mechanisms, level, registry);
  const hours = new Set([window.min, window.max]);
  for (const mark of collectMarks(specs, window, registry)) hours.add(mark.hour);
  for (let hour = window.min; hour < window.max; hour += LAMP_SAMPLE_HOURS) hours.add(hour);
  /** @type {Array<{ part: import('../types.js').Part, hour: number | null }>} */
  const candidates = compiled.parts.map((part) => ({ part, hour: null }));
  for (const hour of [...hours].sort((a, b) => a - b)) {
    for (const spec of specs) {
      for (const part of /** @type {any} */ (registry.get(spec.type)).evaluate(spec, hour).parts) {
        candidates.push({ part, hour });
      }
    }
  }
  lamps.forEach((lamp, index) => {
    const point = { x: lamp.x, y: lamp.y, z: lamp.h };
    const hit = candidates.find(({ part }) => part.structureId !== lamp.id && containsPoint(part, point));
    if (!hit) return;
    const at = hit.hour === null ? '' : ` at hour ${Number(hit.hour.toFixed(4))}`;
    report(
      `lamps[${index}]`,
      `${JSON.stringify(lamp.id)}: light point (${lamp.x}, ${lamp.y}, ${lamp.h}) is inside occluder ${JSON.stringify(hit.part.structureId)} (role ${hit.part.role})${at}`,
    );
  });
}

/**
 * @param {import('../types.js').Part} part @param {import('../types.js').Point3} point
 * @returns {boolean} Conservative inclusive containment (see checkLampPoints).
 */
function containsPoint(part, point) {
  if (part.vertices) {
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const vertex of part.vertices) {
      minZ = Math.min(minZ, vertex.z);
      maxZ = Math.max(maxZ, vertex.z);
    }
    if (point.z < minZ || point.z > maxZ) return false;
    const hull = convexHull(part.vertices.map((vertex) => ({ x: vertex.x, y: vertex.y })));
    return hull.length >= 3 && pointInPolygon(point, hull);
  }
  return (
    part.z0 <= point.z &&
    point.z <= part.z1 &&
    Math.abs(point.x - part.x) <= part.w / 2 &&
    Math.abs(point.y - part.y) <= part.d / 2
  );
}

/**
 * @param {string} levelId
 * @param {LevelIssue[]} errors
 */
export function formatLevelErrors(levelId, errors) {
  const count = `${errors.length} error${errors.length === 1 ? '' : 's'}`;
  const lines = errors.map(({ path, message }) => `  - ${path ? `${path}: ` : ''}${message}`);
  return [`Invalid level ${JSON.stringify(levelId)} (${count}):`, ...lines].join('\n');
}

/**
 * Throws an Error listing every issue when the level is invalid.
 * @param {unknown} level
 * @param {{ kit?: Readonly<Record<string, KitPiece>> }} [options]
 */
export function assertValidLevel(level, options) {
  const { ok, errors } = validateLevel(level, options);
  if (ok) return;
  const id = isPlainObject(level) && typeof level.id === 'string' ? level.id : '(unknown)';
  throw new Error(formatLevelErrors(id, errors));
}
