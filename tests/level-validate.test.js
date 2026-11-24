import { describe, expect, it } from 'vitest';
import { assertValidLevel, formatLevelErrors, validateLevel } from '../src/level/validate.js';
import { KIT } from '../src/level/kit.js';
import { createMechanismRegistry } from '../src/mechanisms/registry.js';
import testDoor from './fixtures/mechanisms/test-door.js';
import firstShade from './fixtures/levels/01-first-shade.json';
import forestEntrance from './fixtures/levels/02-forest-entrance.json';
import castleCourtyard from './fixtures/levels/castle-courtyard.json';

const baseLevel = () => ({
  schemaVersion: 1,
  id: 'test-yard',
  theme: 'castle',
  bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
  start: { x: -6, y: -6 },
  time: { min: 6, max: 17.5 },
  rules: { lethalLight: true },
  structures: [{ id: 'yard-wall', type: 'wall', x: 0, y: 4, w: 6, d: 1, h: 3 }],
});

const errorsOf = (level, options) => validateLevel(level, options).errors;
const paths = (level, options) => errorsOf(level, options).map((error) => error.path);
const messageAt = (level, path) => errorsOf(level).find((error) => error.path === path)?.message;

describe('ending level data', () => {
  const withEnding = () => ({
    ...baseLevel(),
    exit: { x: 6, y: -6, w: 2, d: 2 },
    ending: { companion: { x: 8, y: -6, z: 3 }, lapStart: { x: 6, y: -6 }, lapExit: { x: -6, y: -6, w: 2, d: 2 } },
  });
  it('accepts a valid ending block', () => expect(validateLevel(withEnding())).toEqual({ ok: true, errors: [] }));
  it('requires a stage rectangle exit', () => {
    const level = withEnding();
    delete level.exit;
    expect(messageAt(level, 'ending')).toBe('ending requires an exit');
    expect(messageAt({ ...level, exit: { kind: 'flag', x: 6, y: -6, radius: 1 } }, 'ending')).toContain(
      'rectangle exit',
    );
  });
  it.each(['ending', 'companion', 'lapStart', 'lapExit'])('rejects unknown keys in %s', (group) => {
    const level = withEnding();
    const target = group === 'ending' ? level.ending : level.ending[group];
    target.typo = true;
    expect(errorsOf(level).some((e) => e.path.endsWith('.typo') && e.message.includes('unknown key'))).toBe(true);
  });
  it('rejects overlapping exits and a start inside the lap exit', () => {
    const level = withEnding();
    level.ending.lapExit = { ...level.exit };
    expect(messageAt(level, 'ending.lapExit')).toContain('must not overlap exit');
    expect(messageAt(level, 'ending.lapStart')).toContain('must be outside ending.lapExit');
  });
  it.each([
    { x: 0, y: 4 },
    { x: 11, y: 0 },
  ])('rejects a blocked or out-of-bounds lap start %j', (start) => {
    const level = withEnding();
    level.ending.lapStart = start;
    expect(paths(level)).toContain('ending.lapStart');
  });
  it.each([0, -1, Infinity, NaN])('rejects companion height %s', (z) => {
    const level = withEnding();
    level.ending.companion.z = z;
    expect(paths(level)).toContain('ending.companion.z');
  });
  it.each(['companion', 'lapStart', 'lapExit'])('rejects missing %s data', (key) => {
    const level = withEnding();
    delete level.ending[key];
    expect(paths(level)).toContain(`ending.${key}`);
  });
  it.each([
    ['companion', { x: 20, y: 0, z: 3 }],
    ['lapExit', { x: 0, y: 4, w: 2, d: 2 }],
    ['lapExit', { x: 9.5, y: 0, w: 2, d: 2 }],
    ['lapExit', { x: -6, y: -6, w: 0, d: 2 }],
  ])('rejects invalid %s geometry %j', (key, value) => {
    const level = withEnding();
    level.ending[key] = value;
    expect(validateLevel(level).ok).toBe(false);
  });
});

describe('level validation', () => {
  it('accepts the first shade, forest entrance and castle courtyard levels', () => {
    for (const level of [firstShade, forestEntrance, castleCourtyard]) {
      expect(validateLevel(level)).toEqual({ ok: true, errors: [] });
    }
    expect(validateLevel(baseLevel()).ok).toBe(true);
  });

  it('requires schemaVersion 1 with a readable message', () => {
    const missing = baseLevel();
    delete missing.schemaVersion;
    expect(messageAt(missing, 'schemaVersion')).toBe('schemaVersion is missing; add "schemaVersion": 1');
    expect(messageAt({ ...baseLevel(), schemaVersion: 2 }, 'schemaVersion')).toBe(
      'schemaVersion 2 is not supported (expected 1)',
    );
  });

  it('reports non-finite, string and missing numbers with the field path', () => {
    const withHeight = (h) => {
      const level = baseLevel();
      level.structures[0].h = h;
      return level;
    };
    expect(messageAt(withHeight(NaN), 'structures[0].h')).toBe('"yard-wall": h must be a finite number > 0 (got NaN)');
    expect(messageAt(withHeight('6.5'), 'structures[0].h')).toBe(
      '"yard-wall": h must be a finite number > 0 (got "6.5")',
    );
    const missing = baseLevel();
    delete missing.structures[0].h;
    expect(messageAt(missing, 'structures[0].h')).toBe('"yard-wall": h must be a finite number > 0 (got (missing))');
    expect(paths(withHeight(NaN))).toEqual(['structures[0].h']);

    const stairs = baseLevel();
    stairs.structures.push({ id: 'west-stair', type: 'stairs', x: 5, y: -5, w: 2, d: 3, h: 1, steps: '12' });
    expect(messageAt(stairs, 'structures[1].steps')).toBe('"west-stair": steps must be an integer >= 1 (got "12")');
  });

  it('finds non-finite numbers nested anywhere in the level', () => {
    const level = {
      ...baseLevel(),
      banners: [{ x: 0, y: 0, z: Infinity, w: 1, h: 1 }],
      solution: [{ advanceTo: NaN }],
    };
    expect(paths(level)).toEqual(['solution[0].advanceTo', 'banners[0].z']);
  });

  it('rejects duplicate ids across structures, trees, rocks, lamps and mechanisms', () => {
    const level = {
      ...baseLevel(),
      trees: [{ id: 'yard-wall', x: 5, y: -5, height: 4, radius: 2, seed: 1 }],
      rocks: [{ id: 'gate-oak', x: 5, y: 5, z: 0.5, rx: 1, ry: 1, rz: 1, seed: 2 }],
      lamps: [{ id: 'gate-oak', x: 0, y: 0, h: 2, radius: 4, initiallyOn: true }],
    };
    expect(messageAt(level, 'trees[0].id')).toBe('id "yard-wall" is already used by structures[0]');
    expect(messageAt(level, 'lamps[0].id')).toBe('id "gate-oak" is already used by rocks[0]');
    const mechanism = { ...baseLevel(), mechanisms: [{ id: 'yard-wall', type: 'gate' }] };
    expect(messageAt(mechanism, 'mechanisms[0].id')).toBe('id "yard-wall" is already used by structures[0]');
  });

  it('rejects references to unknown ids', () => {
    const lever = {
      keys: ['pushTo'],
      validate: (_structure, check) => check.ref('pushTo'),
      compile: () => ({ parts: [], colliders: [], covers: [] }),
    };
    const kit = { ...KIT, lever };
    const level = baseLevel();
    level.structures.push({ id: 'yard-lever', type: 'lever', x: 0, y: 0, pushTo: 'north-yard' });
    expect(errorsOf(level, { kit })).toEqual([
      { path: 'structures[1].pushTo', message: '"yard-lever": "pushTo" references unknown id "north-yard"' },
    ]);
    level.structures[1].pushTo = 'yard-wall';
    expect(validateLevel(level, { kit }).ok).toBe(true);
  });

  it('rejects unknown structure types and lists the known ones', () => {
    const level = baseLevel();
    level.structures.push({ id: 'span', type: 'bridge', x: 0, y: 0, length: 4 });
    const message = messageAt(level, 'structures[1].type');
    expect(message).toMatch(/^"span": unknown structure type "bridge" \(known: arch, barrel, block, canopy, chasm, /);
    expect(message).toContain('wall');
    expect(paths(level)).toEqual(['structures[1].type']);
  });

  it('rejects unknown keys such as misspelled fields, name and rules.tutorial', () => {
    const level = {
      ...baseLevel(),
      name: 'Test Yard',
      startPolicy: 'projected-shade',
      rules: { lethalLight: true, tutorial: true },
    };
    level.structures[0].heigth = 3;
    expect(paths(level)).toEqual(['name', 'startPolicy', 'rules.tutorial', 'structures[0].heigth']);
    expect(messageAt(level, 'name')).toMatch(/^unknown key "name" \(allowed: schemaVersion, id, theme, /);
    expect(messageAt(level, 'structures[0].heigth')).toMatch(/^"yard-wall": unknown key "heigth"/);
  });

  it('rejects unknown themes, exit kinds and appearance values', () => {
    const level = {
      ...baseLevel(),
      theme: 'desert',
      exit: { kind: 'portal', x: 0, y: 0 },
      rocks: [{ id: 'boulder', x: 5, y: -5, z: 0.5, rx: 1, ry: 1, rz: 1, seed: 2, appearance: 'vault' }],
    };
    level.structures[0].appearance = 'glass';
    expect(paths(level)).toEqual(['theme', 'exit.kind', 'structures[0].appearance', 'rocks[0].appearance']);
    const flagWithSize = { ...baseLevel(), exit: { kind: 'flag', x: 6, y: -6, radius: 0.6, w: 1 } };
    expect(paths(flagWithSize)).toEqual(['exit.w']);
    const rectWithRadius = { ...baseLevel(), exit: { x: 6, y: -6, w: 1, d: 1, radius: 0.6 } };
    expect(paths(rectWithRadius)).toEqual(['exit.radius']);
  });

  it('rejects a fixed camera without positive spans', () => {
    const camera = { focus: { x: 0, y: 0, z: 0 }, verticalSpan: 0, horizontalSpan: -4 };
    expect(paths({ ...baseLevel(), camera })).toEqual(['camera.verticalSpan', 'camera.horizontalSpan']);
    const missing = { focus: { x: 0, y: 0, z: 0 } };
    expect(paths({ ...baseLevel(), camera: missing })).toEqual(['camera.verticalSpan', 'camera.horizontalSpan']);
  });

  it('rejects a camera offset at or below the ground', () => {
    const camera = (y) => ({
      focus: { x: 0, y: 0, z: 0 },
      offset: { x: 24, y, z: 36 },
      verticalSpan: 30,
      horizontalSpan: 50,
    });
    expect(paths({ ...baseLevel(), camera: camera(0) })).toEqual(['camera.offset.y']);
    expect(paths({ ...baseLevel(), camera: camera(-5) })).toEqual(['camera.offset.y']);
    expect(validateLevel({ ...baseLevel(), camera: camera(26) }).ok).toBe(true);
  });

  it('accepts a level without camera as the follow courtyard', () => {
    expect(castleCourtyard.camera).toBeUndefined();
    expect(validateLevel(baseLevel())).toEqual({ ok: true, errors: [] });
  });

  it('rejects mechanisms while no mechanism type is registered', () => {
    const options = { mechanisms: createMechanismRegistry([]) };
    const level = { ...baseLevel(), mechanisms: [{ id: 'yard-gate', type: 'gate' }] };
    expect(errorsOf(level, options).find((error) => error.path === 'mechanisms[0].type')?.message).toMatch(
      /^"yard-gate": unknown mechanism type "gate"/,
    );
    expect(validateLevel({ ...baseLevel(), mechanisms: [] }, options).ok).toBe(true);
  });

  it('requires collision none for non-right rotations and rejects it otherwise', () => {
    const rotated = (rotationDegrees, collision) => {
      const level = baseLevel();
      Object.assign(level.structures[0], { rotationDegrees }, collision === undefined ? {} : { collision });
      return level;
    };
    for (const rotationDegrees of [0, 90, 180, 270, -90, 360, 450]) {
      expect(validateLevel(rotated(rotationDegrees)).ok).toBe(true);
    }
    for (const rotationDegrees of [45, 225, -30.5]) {
      expect(validateLevel(rotated(rotationDegrees, 'none')).ok).toBe(true);
    }
    expect(messageAt(rotated(225), 'structures[0].rotationDegrees')).toBe(
      '"yard-wall": rotationDegrees 225 is not a multiple of 90; add "collision": "none" (colliders are exact only at right angles)',
    );
    expect(messageAt(rotated(90, 'none'), 'structures[0].collision')).toBe(
      '"yard-wall": "collision" is only allowed with a non-right rotation',
    );
    expect(paths(rotated(undefined, 'none'))).toEqual(['structures[0].collision']);
    expect(paths(rotated(45, 'solid'))).toEqual(['structures[0].collision']);
    expect(paths(rotated('90'))).toEqual(['structures[0].rotationDegrees']);
  });

  describe('parapet, market-roof, trellis and well pieces', () => {
    const pieces = {
      parapet: {
        id: 'west-parapet',
        type: 'parapet',
        x: -4,
        y: 0,
        w: 0.6,
        d: 2.5,
        sillHeight: 1.2,
        merlonHeight: 0.72,
        merlonWidth: 0.85,
        merlonGap: 0.75,
      },
      marketRoof: {
        id: 'stall',
        type: 'market-roof',
        x: 2,
        y: -4,
        w: 4.6,
        d: 3.4,
        z0: 4.4,
        z1: 4.8,
        postSide: 'south',
        postWidth: 0.65,
        postCount: 2,
      },
      trellis: {
        id: 'bean-trellis',
        type: 'trellis',
        x: 4,
        y: 6,
        w: 5,
        d: 2.4,
        h: 2.6,
        slatAxis: 'x',
        slatCount: 5,
        slatWidth: 0.22,
        slatThickness: 0.12,
        postWidth: 0.3,
      },
      well: { id: 'garden-well', type: 'well', x: -2, y: 7, radius: 1.1, rimHeight: 0.9 },
    };
    const withPiece = (name, overrides = {}) => ({
      ...baseLevel(),
      structures: [{ ...pieces[name], ...overrides }],
    });
    const at = (name, overrides, key) => messageAt(withPiece(name, overrides), `structures[0].${key}`);

    it('accepts valid parapet, market-roof, trellis and well structures', () => {
      expect(validateLevel({ ...baseLevel(), structures: Object.values(pieces) })).toEqual({ ok: true, errors: [] });
      expect(validateLevel(withPiece('marketRoof', { postWidth: undefined, postCount: undefined })).ok).toBe(true);
      expect(validateLevel(withPiece('trellis', { slatThickness: undefined, postWidth: undefined })).ok).toBe(true);
    });

    it('rejects a trellis whose slats leave no gap', () => {
      expect(at('trellis', { slatWidth: 0.48 }, 'slatCount')).toMatch(/slats must leave a gap/);
      expect(paths(withPiece('trellis', { slatCount: 1 }))).toEqual(['structures[0].slatCount']);
      expect(paths(withPiece('trellis', { h: 0.1 }))).toEqual(['structures[0].h']);
      expect(paths(withPiece('trellis', { postWidth: 1.2 }))).toEqual(['structures[0].postWidth']);
      expect(paths(withPiece('trellis', { slatAxis: 'z' }))).toEqual(['structures[0].slatAxis']);
    });

    it('rejects a market roof with postCount below 2 or an unknown postSide', () => {
      expect(paths(withPiece('marketRoof', { postCount: 1 }))).toEqual(['structures[0].postCount']);
      expect(paths(withPiece('marketRoof', { postCount: 2.5 }))).toEqual(['structures[0].postCount']);
      expect(paths(withPiece('marketRoof', { postSide: 'up' }))).toEqual(['structures[0].postSide']);
      expect(at('marketRoof', { postSide: 'east', postCount: 6 }, 'postCount')).toMatch(/east edge length \(3\.4\)/);
      expect(paths(withPiece('marketRoof', { postWidth: 4 }))).toEqual(['structures[0].postWidth']);
      expect(paths(withPiece('marketRoof', { z0: 0 }))).toEqual(['structures[0].z0']);
      expect(paths(withPiece('marketRoof', { z1: 4.4 }))).toEqual(['structures[0].z1']);
    });

    it('rejects a parapet whose merlon is longer than the parapet', () => {
      expect(at('parapet', { merlonWidth: 3 }, 'merlonWidth')).toBe(
        '"west-parapet": merlonWidth must be <= the parapet length (2.5) (got 3)',
      );
      expect(paths(withPiece('parapet', { merlonGap: 0 }))).toEqual(['structures[0].merlonGap']);
    });

    it('rejects non-positive well radius or rimHeight', () => {
      expect(paths(withPiece('well', { radius: 0 }))).toEqual(['structures[0].radius']);
      expect(paths(withPiece('well', { rimHeight: -1 }))).toEqual(['structures[0].rimHeight']);
      expect(paths(withPiece('well', { appearance: 'cave' }))).toEqual(['structures[0].appearance']);
    });
  });

  it('validates the time window in unwrapped hours', () => {
    const withTime = (time) => ({ ...baseLevel(), time });
    for (const time of [
      { min: 6, max: 17.75 },
      { min: 20, max: 28 },
      { min: 5, max: 8 },
      { min: 0, max: 6.5 },
      { min: 6, max: 30 },
    ]) {
      expect(validateLevel(withTime(time)).ok, JSON.stringify(time)).toBe(true);
    }
    expect(paths(withTime({ min: 10, max: 10 }))).toEqual(['time.max']);
    expect(paths(withTime({ min: 12, max: 8 }))).toEqual(['time.max']);
    expect(paths(withTime({ min: -1, max: 8 }))).toEqual(['time.min']);
    expect(paths(withTime({ min: 24, max: 30 }))).toEqual(['time.min']);
    expect(messageAt(withTime({ min: 23, max: 52 }), 'time.max')).toContain(
      'time.max (52) must be <= 48 (unwrapped hours)',
    );
    expect(paths(withTime({ min: 6, max: 30.5 }))).toEqual(['time.max']);
    expect(paths({ ...baseLevel(), time: undefined })).toEqual(['time']);
  });

  it('rejects a start outside the bounds or overlapping a collider', () => {
    expect(paths({ ...baseLevel(), start: { x: 9.5, y: 0 } })).toEqual(['start']);
    expect(paths({ ...baseLevel(), start: { x: -12, y: 0 } })).toEqual(['start']);
    expect(messageAt({ ...baseLevel(), start: { x: 0, y: 3.2 } }, 'start')).toBe(
      'start (0, 3.2) overlaps collider "yard-wall" (role wall)',
    );
    expect(validateLevel({ ...baseLevel(), start: { x: 0, y: 2.8 } }).ok).toBe(true);
  });

  it('rejects a rectangle exit outside the bounds or with a blocked center', () => {
    const withExit = (exit) => ({ ...baseLevel(), exit });
    expect(validateLevel(withExit({ x: 6, y: -6, w: 2, d: 2 })).ok).toBe(true);
    expect(validateLevel(withExit({ kind: 'rect', x: 6, y: -6, w: 2, d: 2 })).ok).toBe(true);
    expect(paths(withExit({ x: 9.5, y: -6, w: 2, d: 2 }))).toEqual(['exit']);
    expect(messageAt(withExit({ x: 0, y: 4, w: 2, d: 2 }), 'exit')).toBe(
      'exit center (0, 4) overlaps collider "yard-wall" (role wall)',
    );
    expect(paths(withExit({ x: 6, y: -6, w: 0, d: 2 }))).toEqual(['exit.w']);
  });

  it('rejects a flag exit whose circle leaves the bounds or whose center is blocked', () => {
    const withFlag = (x, y, radius = 0.65) => ({ ...baseLevel(), exit: { kind: 'flag', x, y, radius } });
    expect(validateLevel(withFlag(6, -6)).ok).toBe(true);
    expect(paths(withFlag(9.5, -6))).toEqual(['exit']);
    expect(paths(withFlag(2, 4))).toEqual(['exit']);
    expect(paths(withFlag(6, -6, 0))).toEqual(['exit.radius']);
  });

  it('skips geometric checks when structural errors exist', () => {
    const level = { ...baseLevel(), start: { x: 0, y: 4 } };
    level.structures[0].w = NaN;
    let result;
    expect(() => (result = validateLevel(level))).not.toThrow();
    expect(result.errors.map((error) => error.path)).toEqual(['structures[0].w']);
    for (const value of [null, 'level', [], 42]) {
      expect(validateLevel(value).errors).toEqual([{ path: '', message: expect.stringContaining('object') }]);
    }
    expect(() => validateLevel({ ...baseLevel(), structures: [null, 'wall'] })).not.toThrow();
    expect(paths({ ...baseLevel(), structures: {} })).toEqual(['structures']);
  });

  it('accepts an absent moon, a null moon, and a moon with offset and phase', () => {
    expect(validateLevel(baseLevel()).ok).toBe(true);
    expect(validateLevel({ ...baseLevel(), moon: null }).ok).toBe(true);
    expect(validateLevel({ ...baseLevel(), moon: {} }).ok).toBe(true);
    expect(validateLevel({ ...baseLevel(), moon: { azimuthOffsetDegrees: -30, phase: 0 } }).ok).toBe(true);
    expect(validateLevel({ ...baseLevel(), moon: { phase: 0.999 } }).ok).toBe(true);
  });

  it('rejects a non-object moon, unknown moon fields, non-finite offsets, and phases outside [0, 1)', () => {
    for (const moon of [false, 0, 'full', [], { phase: 0.5, glow: 1 }]) {
      expect(validateLevel({ ...baseLevel(), moon }).ok, JSON.stringify(moon)).toBe(false);
    }
    expect(paths({ ...baseLevel(), moon: 'full' })).toEqual(['moon']);
    expect(paths({ ...baseLevel(), moon: { glow: 1 } })).toEqual(['moon.glow']);
    expect(paths({ ...baseLevel(), moon: { azimuthOffsetDegrees: Infinity } })).toEqual(['moon.azimuthOffsetDegrees']);
    expect(paths({ ...baseLevel(), moon: { azimuthOffsetDegrees: '10' } })).toEqual(['moon.azimuthOffsetDegrees']);
    for (const phase of [1, -0.1, 1.5, NaN, '0.5']) {
      expect(paths({ ...baseLevel(), moon: { phase } }), String(phase)).toEqual(['moon.phase']);
    }
  });

  it('rejects a per-stage moon rise hour', () => {
    const result = validateLevel({ ...baseLevel(), moon: { riseHour: 17 } });
    expect(result.errors).toEqual([{ path: 'moon.riseHour', message: expect.stringContaining('unknown key') }]);
  });

  it('validates lamps against the frozen lamp contract', () => {
    const lamp = { id: 'yard-lamp', x: 0, y: 0, h: 2.5, radius: 6, initiallyOn: false };
    expect(validateLevel({ ...baseLevel(), lamps: [lamp] }).ok).toBe(true);
    expect(paths({ ...baseLevel(), lamps: [{ ...lamp, initiallyOn: 'yes' }] })).toEqual(['lamps[0].initiallyOn']);
    expect(paths({ ...baseLevel(), lamps: [{ ...lamp, radius: 0 }] })).toEqual(['lamps[0].radius']);
    expect(paths({ ...baseLevel(), lamps: [{ ...lamp, x: 14 }] })).toEqual(['lamps[0]']);
  });

  describe('lamps', () => {
    const lamp = (overrides = {}) => ({
      id: 'yard-lamp',
      x: 0,
      y: 0,
      h: 2.5,
      radius: 6,
      initiallyOn: false,
      ...overrides,
    });
    const withLamps = (lamps, extra = {}) => ({ ...baseLevel(), lamps, ...extra });

    it('rejects lamps with non-positive height or radius', () => {
      expect(paths(withLamps([lamp({ h: 0 })]))).toEqual(['lamps[0].h']);
      expect(paths(withLamps([lamp({ h: -1 })]))).toEqual(['lamps[0].h']);
      expect(paths(withLamps([lamp({ radius: -2 })]))).toEqual(['lamps[0].radius']);
      expect(messageAt(withLamps([lamp({ radius: 0 })]), 'lamps[0].radius')).toBe(
        '"yard-lamp": radius must be a finite number > 0 (got 0)',
      );
    });

    it('rejects lamps outside the level bounds', () => {
      expect(paths(withLamps([lamp({ y: -10.5 })]))).toEqual(['lamps[0]']);
      expect(validateLevel(withLamps([lamp({ x: 10, y: -10 })])).ok).toBe(true);
    });

    it('rejects duplicate ids across lamps, structures and mechanisms', () => {
      expect(messageAt(withLamps([lamp({ id: 'yard-wall' })]), 'lamps[0].id')).toBe(
        'id "yard-wall" is already used by structures[0]',
      );
      expect(messageAt(withLamps([lamp(), lamp({ x: 3 })]), 'lamps[1].id')).toBe(
        'id "yard-lamp" is already used by lamps[0]',
      );
      const mechanism = withLamps([lamp()], { mechanisms: [{ id: 'yard-lamp', type: 'gate' }] });
      expect(messageAt(mechanism, 'mechanisms[0].id')).toBe('id "yard-lamp" is already used by lamps[0]');
    });

    it('rejects a lamp whose light point is inside another occluder', () => {
      // The yard wall spans x in [-3, 3], y in [3.5, 4.5] and z in [0, 3]; boundaries count as inside.
      const inside = withLamps([lamp({ y: 4, h: 2 })]);
      expect(paths(inside)).toEqual(['lamps[0]']);
      expect(messageAt(inside, 'lamps[0]')).toBe(
        '"yard-lamp": light point (0, 4, 2) is inside occluder "yard-wall" (role wall)',
      );
      expect(paths(withLamps([lamp({ y: 3.5, h: 3 })]))).toEqual(['lamps[0]']);
      // Above the wall, or beside it, is valid.
      expect(validateLevel(withLamps([lamp({ y: 4, h: 3.5 })])).ok).toBe(true);
      expect(validateLevel(withLamps([lamp({ y: 3.4, h: 2 })])).ok).toBe(true);
      // Vertex volumes use the convex hull of their footprint and their z range.
      const roofed = {
        ...baseLevel(),
        structures: [{ id: 'hut-roof', type: 'roof', x: 0, y: 0, w: 4, d: 4, z0: 2, z1: 3 }],
      };
      expect(paths({ ...roofed, lamps: [lamp({ x: 1, y: -1, h: 2.5 })] })).toEqual(['lamps[0]']);
      expect(validateLevel({ ...roofed, lamps: [lamp({ x: 1, y: -1, h: 1.5 })] }).ok).toBe(true);
    });

    it('rejects a lamp whose light point is inside a mechanism part at some hour of the window', () => {
      const registry = createMechanismRegistry([testDoor]);
      const door = { id: 'door', type: 'test-door', x: 0, y: -4, w: 1, d: 1, h: 3, pushTo: 'east' };
      const level = (closed) => ({
        ...withLamps([lamp({ y: -4, h: 2 })]),
        mechanisms: [{ ...door, closed }],
      });
      const result = validateLevel(level({ from: 12, to: 13 }), { mechanisms: registry });
      expect(result.errors).toEqual([
        {
          path: 'lamps[0]',
          message: '"yard-lamp": light point (0, -4, 2) is inside occluder "door" (role door) at hour 12',
        },
      ]);
      // A door closed only outside the window never contains the light point.
      expect(validateLevel(level({ from: 18, to: 20 }), { mechanisms: registry }).ok).toBe(true);
    });

    it('accepts a lamp whose light point is inside only its own post', () => {
      // The light point sits at the top of its own post (z1 = h), which is not reported.
      expect(validateLevel(withLamps([lamp()])).ok).toBe(true);
      // Another lamp's post is an ordinary occluder.
      expect(paths(withLamps([lamp(), lamp({ id: 'gate-lamp', x: 0.1, y: 0.1, h: 2 })]))).toEqual(['lamps[1]']);
    });

    it('rejects a start that overlaps a lamp post collider', () => {
      expect(messageAt(withLamps([lamp({ x: -6, y: -5.4 })]), 'start')).toBe(
        'start (-6, -6) overlaps collider "yard-lamp" (role lamp-post)',
      );
      expect(validateLevel(withLamps([lamp({ x: -6, y: -5.1 })])).ok).toBe(true);
    });

    it('rejects more than four lamps', () => {
      const lamps = [-6, -3, 0, 3, 6].map((x, index) => lamp({ id: `lamp-${index}`, x, y: -3 }));
      expect(paths(withLamps(lamps.slice(0, 4)))).toEqual([]);
      expect(messageAt(withLamps(lamps), 'lamps')).toBe('lamps must have at most 4 items (got 5)');
    });

    it('rejects unknown lamp keys such as schedules', () => {
      const scheduled = withLamps([{ ...lamp(), on: [[20, 22]], schedule: 'dusk', range: 4, height: 3 }]);
      expect(paths(scheduled)).toEqual(['lamps[0].on', 'lamps[0].schedule', 'lamps[0].range', 'lamps[0].height']);
      expect(paths(withLamps([{ id: 'yard-lamp', x: 0, y: 0, h: 2, radius: 4 }]))).toEqual(['lamps[0].initiallyOn']);
    });
  });

  it('requires a boolean lethalLight rule', () => {
    expect(paths({ ...baseLevel(), rules: {} })).toEqual(['rules.lethalLight']);
    expect(paths({ ...baseLevel(), rules: { lethalLight: 'true' } })).toEqual(['rules.lethalLight']);
    expect(paths({ ...baseLevel(), rules: undefined })).toEqual(['rules']);
    expect(validateLevel({ ...baseLevel(), rules: { lethalLight: false } }).ok).toBe(true);
  });

  it('accepts solution only as a list of single-operation steps', () => {
    const lamp = { id: 'yard-lamp', x: 0, y: 0, h: 2, radius: 4, initiallyOn: false };
    const steps = [
      { walkTo: [-5, -5] },
      { advanceTo: 9.5 },
      { rewindTo: 6, expectPush: true },
      { interact: 'yard-lamp' },
      { wait: 30 },
    ];
    expect(validateLevel({ ...baseLevel(), lamps: [lamp], solution: steps }).ok).toBe(true);
    expect(validateLevel({ ...baseLevel(), solution: [] }).ok).toBe(true);
    expect(paths({ ...baseLevel(), solution: { steps: [] } })).toEqual(['solution']);
    expect(paths({ ...baseLevel(), solution: [{ wait: 1 }, 'walk'] })).toEqual(['solution[1]']);
  });

  it('rejects solution steps without exactly one known operation', () => {
    expect(paths({ ...baseLevel(), solution: [{ hold: 'time', until: 9 }] })).toEqual([
      'solution[0].hold',
      'solution[0].until',
      'solution[0]',
    ]);
    expect(paths({ ...baseLevel(), solution: [{ advanceTo: 8, walkTo: [0, 0] }] })).toEqual(['solution[0]']);
    expect(paths({ ...baseLevel(), solution: [{ expectPush: true }] })).toEqual(['solution[0]']);
    expect(paths({ ...baseLevel(), solution: [{ wait: 2, expectPush: false }] })).toEqual(['solution[0].expectPush']);
  });

  it('keeps solution hours inside the time window and walk targets inside bounds', () => {
    const at = (step) => paths({ ...baseLevel(), solution: [step] });
    expect(at({ advanceTo: 17.75 })).toEqual(['solution[0].advanceTo']);
    expect(at({ rewindTo: 5.5 })).toEqual(['solution[0].rewindTo']);
    expect(at({ advanceTo: 17.5 })).toEqual([]);
    expect(at({ walkTo: [9.5, 0] })).toEqual(['solution[0].walkTo']);
    expect(at({ walkTo: [0, 0, 0] })).toEqual(['solution[0].walkTo']);
    expect(at({ walkTo: [9.3, -9.3] })).toEqual([]);
    expect(at({ interact: 'missing-lamp' })).toEqual(['solution[0].interact']);
    expect(at({ wait: 0 })).toEqual(['solution[0].wait']);
    expect(at({ wait: 1.5 })).toEqual(['solution[0].wait']);
  });

  it('collects every error instead of stopping at the first', () => {
    const level = { ...baseLevel(), theme: 'desert', time: { min: 6, max: 60 }, rules: { lethalLight: 1 } };
    level.structures[0].h = -1;
    level.bounds.maxY = '10';
    expect(paths(level)).toEqual(['theme', 'bounds.maxY', 'time.max', 'rules.lethalLight', 'structures[0].h']);
  });

  it('assertValidLevel throws a message with the level id and every path', () => {
    expect(() => assertValidLevel(baseLevel())).not.toThrow();
    const level = { ...baseLevel(), time: { min: 6, max: 52 } };
    level.structures[0].h = '5.8';
    const expected = formatLevelErrors('test-yard', errorsOf(level));
    expect(expected).toMatch(/^Invalid level "test-yard" \(2 errors\):\n {2}- /);
    expect(() => assertValidLevel(level)).toThrow(expected);
    expect(expected).toContain('  - time.max: time.max (52) must be <= 48 (unwrapped hours)');
    expect(expected).toContain('  - structures[0].h: "yard-wall": h must be a finite number > 0 (got "5.8")');
  });
});
