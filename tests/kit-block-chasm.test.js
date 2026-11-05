import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { compileLevel } from '../src/level/compile.js';
import * as blockPiece from '../src/level/kit/block.js';
import { validateLevel } from '../src/level/validate.js';
import { moveCircle } from '../src/player/collision.js';
import { createShadowField, isPointInShadow } from '../src/shadow/query.js';
import {
  FIXED_STEP_SECONDS,
  assertStartClearAndCovered,
  fixtureFromLevel,
  sampleWorld,
  staticRoute,
} from './helpers/level-harness.js';

const bounds = { minX: -10, maxX: 10, minY: -10, maxY: 10 };
const testSun = { isDaytime: true, direction: { x: 0, y: 1, z: 1 } };
const radius = PLAYER.radius;

const block = (overrides = {}) => ({ id: 'pillar', type: 'block', x: 0, y: 0, w: 2, d: 2, h: 2, ...overrides });
const chasm = (overrides = {}) => ({ id: 'void', type: 'chasm', x: 0, y: 0, w: 4, d: 4, ...overrides });
const compile = (...structures) => compileLevel({ bounds, structures });
const shadowsOf = (layout, sun = testSun) => createShadowField(layout.parts, bounds).update(sun);
const walk = (layout, from, displacement) => moveCircle(from, displacement, layout.colliders, radius);

const level = (structures, overrides = {}) => ({
  schemaVersion: 1,
  id: 'kit-yard',
  theme: 'castle',
  bounds,
  start: { x: 6, y: 6 },
  time: { min: 6, max: 18 },
  rules: { lethalLight: true },
  structures,
  ...overrides,
});
const messages = (data) => validateLevel(data).errors.map((error) => `${error.path}: ${error.message}`);

describe('block kit piece', () => {
  it('builds a grounded block as one collidable prism from 0 to h', () => {
    const layout = compile(block());
    expect(layout.parts).toEqual([
      { structureId: 'pillar', role: 'block', x: 0, y: 0, w: 2, d: 2, z0: 0, z1: 2, appearance: 'masonry' },
    ]);
    expect(layout.colliders).toEqual(layout.parts);
    expect(layout.covers).toEqual([]);
  });

  it('stops the creature at a grounded block', () => {
    expect(walk(compile(block()), { x: 0, y: -5 }, { x: 0, y: 10 }).y).toBeCloseTo(-1 - radius);
  });

  it('casts the grounded block shadow from its foot', () => {
    const shadows = shadowsOf(compile(block()));
    expect(isPointInShadow({ x: 0, y: -2.5 }, shadows)).toBe(true);
    expect(isPointInShadow({ x: 0, y: -3.5 }, shadows)).toBe(false);
  });

  it('keeps a floating block out of colliders', () => {
    const layout = compile(block({ z0: 3, h: 4 }));
    expect(layout.colliders).toEqual([]);
    expect(layout.parts).toHaveLength(1);
    expect(layout.parts[0]).toMatchObject({ z0: 3, z1: 4 });
  });

  it('lets the creature walk under a floating block', () => {
    expect(walk(compile(block({ z0: 3, h: 4 })), { x: 0, y: -5 }, { x: 0, y: 10 }).y).toBe(5);
  });

  it('casts a detached shadow from a floating block', () => {
    const shadows = shadowsOf(compile(block({ z0: 3, h: 4 })));
    expect(isPointInShadow({ x: 0, y: 0 }, shadows)).toBe(false);
    expect(isPointInShadow({ x: 0, y: -3 }, shadows)).toBe(true);
    expect(isPointInShadow({ x: 0, y: -1.5 }, shadows)).toBe(false);
  });

  it('never treats a floating block as a cover', () => {
    const lintel = block({ id: 'lintel', w: 10, d: 10, z0: 3, h: 4 });
    expect(compile(lintel).covers).toEqual([]);
    const fixture = fixtureFromLevel(level([lintel], { start: { x: 0, y: 0 } }), {
      startPolicy: { safety: 'min-only', requireCover: true },
    });
    expect(() => assertStartClearAndCovered(fixture)).toThrow(/start-cover|cover/);
  });

  it('has a single block implementation', () => {
    const structure = block({ z0: 1, h: 3, appearance: 'trim' });
    expect(compile(structure).parts).toEqual(blockPiece.compile(structure).parts);
  });
});

describe('chasm kit piece', () => {
  it('compiles a chasm into a collider and a void without any shadow part', () => {
    const layout = compile(chasm());
    expect(layout.parts.filter((part) => part.structureId === 'void')).toEqual([]);
    expect(layout.colliders).toHaveLength(1);
    expect(layout.colliders[0]).toMatchObject({ structureId: 'void', role: 'chasm', x: 0, y: 0, w: 4, d: 4 });
    expect(layout.voids).toEqual([{ structureId: 'void', x: 0, y: 0, w: 4, d: 4 }]);
    expect(compile(block()).voids).toEqual([]);
  });

  it('casts no shadow from a chasm under any sun', () => {
    const layout = compile(chasm());
    for (const direction of [testSun.direction, { x: 1, y: 0, z: 0.2 }, { x: -0.5, y: -0.5, z: 0.7 }]) {
      const shadows = shadowsOf(layout, { isDaytime: true, direction });
      expect(shadows.some((shadow) => shadow.structureId === 'void')).toBe(false);
      expect(isPointInShadow({ x: 0, y: 0 }, shadows)).toBe(false);
      expect(isPointInShadow({ x: 0, y: -3 }, shadows)).toBe(false);
    }
  });

  it('blocks movement into a chasm', () => {
    const layout = compile(chasm());
    const stop = 2 + radius;
    expect(walk(layout, { x: 0, y: -5 }, { x: 0, y: 10 }).y).toBeCloseTo(-stop);
    expect(walk(layout, { x: 0, y: 5 }, { x: 0, y: -10 }).y).toBeCloseTo(stop);
    expect(walk(layout, { x: -5, y: 0 }, { x: 10, y: 0 }).x).toBeCloseTo(-stop);
    expect(walk(layout, { x: 5, y: 0 }, { x: -10, y: 0 }).x).toBeCloseTo(stop);
  });

  it('keeps a creature on a bridge deck between two chasms', () => {
    const bridge = level(
      [
        chasm({ id: 'void-north', x: 0, y: -5, w: 20, d: 6 }),
        chasm({ id: 'void-south', x: 0, y: 5, w: 20, d: 6 }),
        { id: 'deck-roof', type: 'roof', x: 0, y: 0, w: 20, d: 4, z0: 3, z1: 3.4 },
      ],
      {
        start: { x: 0, y: 0 },
        exit: { x: 0, y: 9, w: 2, d: 1.6 },
        time: { min: 12, max: 18 },
        sun: { maxElevationDegrees: 90 },
      },
    );
    expect(validateLevel(bridge).errors).toEqual([]);
    const layout = compileLevel(bridge);
    expect(walk(layout, { x: 0, y: 0 }, { x: 0, y: 10 }).y).toBeCloseTo(1.3);
    expect(walk(layout, { x: 0, y: 0 }, { x: 0, y: -10 }).y).toBeCloseTo(-1.3);

    const fixture = fixtureFromLevel(bridge);
    const noon = sampleWorld(fixture, 12);
    expect(noon.isSafe(bridge.start)).toBe(true);
    expect(staticRoute(fixture, noon)).toBeNull();

    let session = createSession(fixture.world);
    const holdUp = { movement: { x: 0, y: 1, timeMode: false }, timeDirection: 0, interact: false, restart: false };
    const events = [];
    for (let tick = 0; tick < Math.round(2 / FIXED_STEP_SECONDS); tick++) {
      const result = stepSession(session, holdUp, FIXED_STEP_SECONDS, fixture.world);
      session = result.session;
      events.push(...result.events);
    }
    expect(Math.abs(session.player.y - 1.3)).toBeLessThan(1e-6);
    expect(events.some((event) => event.type === 'died')).toBe(false);
  });
});

describe('block and chasm validation', () => {
  it('rejects a block whose top is not above z0', () => {
    for (const [z0, h] of [
      [3, 3],
      [3, 2],
    ]) {
      const found = messages(level([block({ z0, h })]));
      expect(found).toHaveLength(1);
      expect(found[0]).toMatch(/^structures\[0\]\.h: "pillar": h must be greater than z0/);
    }
    expect(messages(level([block({ z0: 0, h: 0.1 })]))).toEqual([]);
  });

  it('rejects non-finite or non-positive block sizes and negative z0', () => {
    const cases = [
      [{ w: 0 }, 'w'],
      [{ d: -1 }, 'd'],
      [{ h: NaN }, 'h'],
      [{ z0: -0.5 }, 'z0'],
    ];
    for (const [overrides, key] of cases) {
      const found = messages(level([block(overrides)]));
      expect(found, key).toHaveLength(1);
      expect(found[0]).toMatch(new RegExp(`^structures\\[0\\]\\.${key}: "pillar": ${key} must be`));
    }
  });

  it('rejects unknown block appearance and unknown keys', () => {
    expect(messages(level([block({ appearance: 'gold' })]))).toEqual([
      'structures[0].appearance: "pillar": appearance must be one of "masonry", "trim" (got "gold")',
    ]);
    expect(messages(level([block({ collidable: true })]))).toEqual([
      expect.stringMatching(/^structures\[0\]\.collidable: "pillar": unknown key "collidable"/),
    ]);
    expect(messages(level([block({ appearance: 'trim' })]))).toEqual([]);
  });

  it('accepts a block or chasm that partially leaves bounds but rejects one entirely outside', () => {
    const keep = level([chasm({ id: 'keep-void', y: -7.25, d: 10.5 })], { bounds: { ...bounds, minY: -12 } });
    expect(messages(keep)).toEqual([]);
    expect(messages(level([block({ y: -10.5, d: 2 })]))).toEqual([]);
    expect(messages(level([chasm({ x: 30 })]))).toEqual(['structures[0]: "void": chasm lies entirely outside bounds']);
    expect(messages(level([block({ x: 30 })]))).toEqual([
      'structures[0]: "pillar": block lies entirely outside bounds',
    ]);
  });

  it('rejects height fields and rotation on a chasm', () => {
    expect(messages(level([chasm({ h: 2 })]))).toEqual([
      expect.stringMatching(/^structures\[0\]\.h: .*unknown key "h"/),
    ]);
    expect(messages(level([chasm({ z0: 1 })]))).toEqual([
      expect.stringMatching(/^structures\[0\]\.z0: .*unknown key "z0"/),
    ]);
    expect(messages(level([chasm({ rotationDegrees: 90 })]))).toEqual([
      'structures[0].rotationDegrees: "void": chasm does not rotate; swap w and d instead (got 90)',
    ]);
    expect(messages(level([chasm({ rotationDegrees: 0 })]))).toEqual([]);
  });

  it('rejects overlapping chasms but accepts touching ones', () => {
    const west = chasm({ id: 'void-west', x: -2 });
    expect(messages(level([west, chasm({ id: 'void-east', x: 1 })]))).toEqual([
      'structures[1]: "void-east": chasm overlaps chasm "void-west"; split it into touching rectangles',
    ]);
    expect(messages(level([west, chasm({ id: 'void-east', x: 2 })]))).toEqual([]);
  });

  it('rejects a chasm that covers the exit center', () => {
    const covered = level([chasm()], { exit: { x: 2, y: 0, w: 1, d: 1 } });
    expect(messages(covered)).toEqual(['structures[0]: "void": exit center (2, 0) lies inside chasm']);
    const beside = level([chasm()], { exit: { x: 2.01, y: 0, w: 1, d: 1 } });
    expect(messages(beside).some((message) => message.includes('lies inside chasm'))).toBe(false);
  });

  it('reports a start inside a chasm through the generic start check', () => {
    expect(messages(level([chasm()], { start: { x: 0, y: 0 } }))).toEqual([
      expect.stringMatching(/^start: start \(0, 0\) overlaps collider "void" \(role chasm\)/),
    ]);
  });
});
