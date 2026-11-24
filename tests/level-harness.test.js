import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { createSession, stepSession } from '../src/game/session.js';
import { KIT } from '../src/level/kit.js';
import { createMechanismRegistry } from '../src/mechanisms/registry.js';
import { clockHour, hourToClockStep } from '../src/time/clock.js';
import {
  FIXED_STEP_SECONDS,
  assertPushFreeSides,
  assertReplayDeterministic,
  assertSolutionCompletes,
  assertStartClearAndCovered,
  assertStartSafeThroughWindow,
  assertNoUnlitSteps,
  assertStartSurvivesClockSweep,
  expectRouteBand,
  findUnlitSteps,
  fixtureFromLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
  staticRouteBands,
  sweepStaticRoutes,
} from './helpers/level-harness.js';
import testDoor from './fixtures/mechanisms/test-door.js';

const flatPart = (structure, role) => ({
  structureId: structure.id,
  role,
  x: structure.x,
  y: structure.y,
  w: structure.w,
  d: structure.d,
  z0: 0,
  z1: 0.001,
});
const sizeChecks = (_structure, check) => {
  check.number('w', { gt: 0 });
  check.number('d', { gt: 0 });
};
// Flat, walkable test pieces: a slab only shades its footprint; a cover is also a static roof part.
const TEST_KIT = Object.freeze({
  ...KIT,
  slab: {
    keys: ['w', 'd'],
    validate: sizeChecks,
    compile: (s) => ({ parts: [flatPart(s, 'shade')], colliders: [], covers: [] }),
  },
  cover: {
    keys: ['w', 'd'],
    validate: sizeChecks,
    compile: (s) => ({ parts: [flatPart(s, 'roof')], colliders: [], covers: [] }),
  },
});

const BOUNDS = { minX: -10, maxX: 10, minY: -4, maxY: 4 };
const START_COVER = { id: 'start-cover', type: 'cover', x: -8, y: 0, w: 3, d: 3 };
const CORRIDOR = { id: 'corridor', type: 'slab', x: 0, y: 0, w: 19.8, d: 2 };

const synthetic = (overrides = {}) => ({
  schemaVersion: 1,
  id: 'synthetic-yard',
  theme: 'castle',
  bounds: BOUNDS,
  start: { x: -8, y: 0 },
  exit: { x: 8, y: 0, w: 1.6, d: 1.6 },
  time: { min: 6, max: 12 },
  rules: { lethalLight: true },
  structures: [START_COVER],
  ...overrides,
});
const fixture = (overrides, options = {}) => fixtureFromLevel(synthetic(overrides), { kit: TEST_KIT, ...options });
const OPEN_START = { safety: 'window', requireCover: false };

describe('level harness start checks', () => {
  it('reports the first exposed hour when the start leaves shadow inside the window', () => {
    // Without a moon, the night before 06:00 has no active light, so the first exposed tick is sunrise.
    const night = fixture({ structures: [], time: { min: 4, max: 8 }, moon: null }, { startPolicy: OPEN_START });
    expect(() => assertStartSafeThroughWindow(night)).toThrow(/\[start-safe\] at 06:00 \(6\) point \(-8, 0\)/);
  });

  it('accepts a start that is safe at every tick from min to max', () => {
    const covered = fixture({ time: { min: 6, max: 17.75 } });
    expect(() => assertStartClearAndCovered(covered)).not.toThrow();
    expect(() => assertStartSafeThroughWindow(covered)).not.toThrow();
    expect(() => assertStartSurvivesClockSweep(covered)).not.toThrow();
  });

  it('checks only min for a min-only start policy and still rejects a start exposed at min', () => {
    const minOnly = { safety: 'min-only', requireCover: false };
    const nightStart = fixture({ structures: [], time: { min: 4, max: 8 }, moon: null }, { startPolicy: minOnly });
    expect(() => assertStartSafeThroughWindow(nightStart)).not.toThrow();
    expect(() => assertStartSurvivesClockSweep(nightStart)).not.toThrow();
    const exposed = fixture({ structures: [] }, { startPolicy: minOnly });
    expect(() => assertStartSafeThroughWindow(exposed)).toThrow(/\[start-safe\] at 06:00 \(6\)/);
    expect(() => assertStartSurvivesClockSweep(exposed)).toThrow(/\[start-sweep\]/);
  });

  it('rejects a start whose circle overlaps a collider', () => {
    const wall = { id: 'start-wall', type: 'wall', x: -8, y: 0.9, w: 3, d: 0.6, h: 2 };
    expect(() => assertStartClearAndCovered(fixture({ structures: [START_COVER, wall] }))).toThrow(
      /\[start-clear\].*"start-wall"/,
    );
  });

  it('rejects a start without static cover when the policy requires it', () => {
    const shaded = fixture({ structures: [{ ...START_COVER, type: 'slab' }] });
    expect(() => assertStartSafeThroughWindow(shaded)).not.toThrow();
    expect(() => assertStartClearAndCovered(shaded)).toThrow(/\[start-cover\]/);
  });

  it('start safety ignores awning fabric', () => {
    // An always-extended awning whose detached morning shadow covers the start, which lies clear of its rectangle.
    const shade = { x: 0, y: 1.5, w: 4, d: 4, z0: 3, z1: 3.2 };
    const awning = { id: 'start-awning', type: 'awning', ...shade, anchor: 'south', openFrom: 0, openTo: 48 };
    const level = { structures: [], start: { x: -2.1, y: -2.1 }, time: { min: 9, max: 9.25 } };
    const awningShade = fixture({ ...level, mechanisms: [awning] }, { startPolicy: OPEN_START });
    expect(sampleWorld(awningShade, 9).isSafe(awningShade.world.start)).toBe(true);
    expect(() => assertStartSafeThroughWindow(awningShade)).toThrow(/\[start-safe\].*\(awning fabric ignored\)/);
    const roofShade = fixture(
      { ...level, structures: [{ id: 'start-roof', type: 'roof', ...shade }] },
      { startPolicy: OPEN_START },
    );
    expect(() => assertStartSafeThroughWindow(roofShade)).not.toThrow();
  });

  it('fails the clock sweep when holding time kills the creature at the start', () => {
    const dawn = fixture({ structures: [], time: { min: 4, max: 8 }, moon: null }, { startPolicy: OPEN_START });
    expect(() => assertStartSurvivesClockSweep(dawn)).toThrow(/\[start-sweep\] at 06:00 \(6\).*died/);
  });

  it('matches the session death rule at every sampled hour', () => {
    const tower = { id: 'tower', type: 'wall', x: 0, y: 0, w: 1, d: 1, h: 4 };
    const yard = fixture({ structures: [START_COVER, tower], time: { min: 4, max: 17.75 } });
    const advanceInput = { movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1, restart: false };
    const idleInput = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
    let session = createSession(yard.world);
    let compared = 0;
    let exposed = 0;
    for (let hour = 4; hour <= 17.5; hour += 0.5) {
      while (clockHour(session.clock, yard.window) < hour) {
        session = stepSession(session, advanceInput, FIXED_STEP_SECONDS, yard.world).session;
      }
      const sample = sampleWorld(yard, hour);
      for (let x = -6; x <= 6; x += 0.5) {
        for (let y = -3; y <= 3; y += 0.5) {
          const probe = { ...session, player: { ...session.player, x, y } };
          const died = stepSession(probe, idleInput, FIXED_STEP_SECONDS, yard.world).events.some(
            (event) => event.type === 'died',
          );
          expect(died, `hour ${hour}, point (${x}, ${y})`).toBe(!sample.isSafe({ x, y }));
          compared += 1;
          if (died) exposed += 1;
        }
      }
    }
    expect(exposed).toBeGreaterThan(0);
    expect(exposed).toBeLessThan(compared);
  });
});

describe('level harness lighting checks', () => {
  it('reports unlit steps for a night window without moon', () => {
    const dark = fixture({ time: { min: 20, max: 22 }, moon: null });
    const unlit = findUnlitSteps(dark);
    expect(unlit.length).toBe(hourToClockStep(22, dark.window) + 1);
    expect(unlit[0]).toBe(20);
    expect(unlit.at(-1)).toBe(22);
    expect(() => assertNoUnlitSteps(dark)).toThrow(/\[unlit-steps\]: no active light at 20:00-22:00$/);
    const dusk = fixture({ time: { min: 16, max: 20 }, moon: null });
    expect(() => assertNoUnlitSteps(dusk)).toThrow(/no active light at 18:00-20:00$/);
    expect(findUnlitSteps(fixture({ time: { min: 20, max: 22 }, moon: null, rules: { lethalLight: false } }))).toEqual(
      [],
    );
  });

  it('reports no unlit steps for a window crossing dusk with the default moon', () => {
    const dusk = fixture({ time: { min: 15, max: 21 } });
    expect(findUnlitSteps(dusk)).toEqual([]);
    expect(() => assertNoUnlitSteps(dusk)).not.toThrow();
  });

  it('checks an until-moonrise start only through the sunlit ticks before moonrise', () => {
    // A wall west of the start shades it from the afternoon sun; the eastern moon lights it from 18:00.
    const westWall = { id: 'west-wall', type: 'wall', x: -9.2, y: 1, w: 0.6, d: 3, h: 4 };
    const level = { structures: [westWall], time: { min: 15, max: 21 } };
    const untilMoonrise = fixture(level, { startPolicy: { safety: 'until-moonrise', requireCover: false } });
    expect(sampleWorld(untilMoonrise, 18).isSafe(untilMoonrise.world.start)).toBe(false);
    expect(() => assertStartSafeThroughWindow(untilMoonrise)).not.toThrow();
    expect(() => assertStartSurvivesClockSweep(untilMoonrise)).not.toThrow();
    const wholeWindow = fixture(level, { startPolicy: OPEN_START });
    expect(() => assertStartSafeThroughWindow(wholeWindow)).toThrow(/\[start-safe\] at 18:00 \(18\)/);
    const exposedBeforeMoonrise = fixture(
      { structures: [], time: { min: 15, max: 21 } },
      { startPolicy: { safety: 'until-moonrise', requireCover: false } },
    );
    expect(() => assertStartSafeThroughWindow(exposedBeforeMoonrise)).toThrow(/\[start-safe\] at 15:00 \(15\)/);
  });
});

describe('level harness solution replay', () => {
  const corridorYard = (overrides = {}) => fixture({ structures: [START_COVER, CORRIDOR], ...overrides });

  it('completes a synthetic solution and records the completed event', () => {
    const yard = corridorYard({ solution: [{ advanceTo: 7 }, { walkTo: [8, 0] }] });
    const result = assertSolutionCompletes(yard);
    expect(result.completed).toBe(true);
    expect(result.failure).toBeNull();
    expect(result.warnings).toEqual([]);
    expect(result.events.filter((event) => event.type === 'completed')).toHaveLength(1);
    expect(result.final.step).toBe(hourToClockStep(7, yard.window));
  });

  it('completes on flag contact before the center reaches the flag', () => {
    const flag = { kind: 'flag', x: 8, y: 0, radius: 0.5 };
    const result = replaySolution(corridorYard({ exit: flag }), { solution: [{ walkTo: [8, 0] }] });
    expect(result.completed).toBe(true);
    const distance = Math.hypot(result.final.x - flag.x, result.final.y - flag.y);
    expect(distance).toBeGreaterThan(flag.radius);
    expect(distance).toBeLessThanOrEqual(PLAYER.radius + flag.radius);
  });

  it('fails a solution that walks into sunlight with the hour and position', () => {
    const yard = corridorYard({ solution: [{ advanceTo: 8 }, { walkTo: [-4, 3] }] });
    const result = replaySolution(yard);
    expect(result.died).toBe(true);
    expect(result.failure).toMatchObject({ stepIndex: 1, reason: 'died', hour: 8 });
    expect(result.failure.position.y).toBeGreaterThan(CORRIDOR.d / 2);
    expect(() => assertSolutionCompletes(yard)).toThrow(/\[solution\] at 08:00 \(8\) point .*step #1 .*died/);
  });

  it('fails a solution that ends without reaching the exit', () => {
    const result = replaySolution(corridorYard(), { solution: [{ walkTo: [0, 0] }] });
    expect(result.completed).toBe(false);
    expect(result.failure).toMatchObject({ stepIndex: 1, reason: 'not-completed' });
  });

  it('fails a solution step that targets an hour outside the window', () => {
    const yard = corridorYard();
    expect(replaySolution(yard, { solution: [{ advanceTo: 12.5 }] }).failure).toMatchObject({
      stepIndex: 0,
      reason: 'out-of-window',
    });
    expect(replaySolution(yard, { solution: [{ advanceTo: 7 }, { rewindTo: 5.5 }] }).failure).toMatchObject({
      stepIndex: 1,
      reason: 'out-of-window',
    });
  });

  it('reports a blocked walk instead of looping forever', () => {
    const barrier = { id: 'barrier', type: 'wall', x: 0, y: 0, w: 0.6, d: 8, h: 0.5 };
    const result = replaySolution(corridorYard({ structures: [START_COVER, CORRIDOR, barrier] }), {
      solution: [{ walkTo: [8, 0] }],
    });
    expect(result.failure).toMatchObject({ stepIndex: 0, reason: 'blocked' });
    expect(result.failure.position.x).toBeCloseTo(-0.3 - PLAYER.radius, 6);
    expect(result.ticks).toBeLessThan(500);
  });

  it('produces identical results when the same solution replays twice', () => {
    const yard = corridorYard({
      solution: [{ walkTo: [-2, 0] }, { advanceTo: 9.5 }, { rewindTo: 7.25 }, { wait: 12 }, { walkTo: [8, 0] }],
    });
    const first = replaySolution(yard);
    const second = replaySolution(yard);
    expect(first.completed).toBe(true);
    expect(second.final).toEqual(first.final);
    expect(second.events).toEqual(first.events);
    expect(second.hourTrace).toEqual(first.hourTrace);
    expect(() => assertReplayDeterministic(yard)).not.toThrow();
  });

  it('continues from a returned session exactly as the whole solution replays', () => {
    const solution = [{ walkTo: [-2, 0] }, { advanceTo: 9.5 }, { rewindTo: 7.25 }, { walkTo: [8, 0] }];
    const yard = corridorYard({ solution });
    const whole = replaySolution(yard);
    const prefix = replaySolution(yard, { solution: solution.slice(0, 2) });
    const rest = replaySolution(yard, { solution: solution.slice(2), session: prefix.session });
    expect(whole.completed).toBe(true);
    expect(rest.completed).toBe(true);
    expect(rest.final).toEqual(whole.final);
    expect(prefix.hourTrace.concat(rest.hourTrace)).toEqual(whole.hourTrace);
    // The prefix session is never mutated, so it can branch again.
    expect(replaySolution(yard, { solution: solution.slice(2), session: prefix.session }).final).toEqual(whole.final);
  });

  it('keeps every replayed hour on the fixed-tick grid at 30 and 144 frames per second', () => {
    const yard = corridorYard();
    const solution = [{ advanceTo: 9.5 }, { rewindTo: 6.25 }, { walkTo: [8, 0] }];
    for (const frameSeconds of [1 / 30, 1 / 144]) {
      const result = replaySolution(yard, { solution, frameSeconds });
      expect(result.completed).toBe(true);
      expect(result.died).toBe(false);
      for (const hour of result.hourTrace) {
        expect(clockHour({ step: hourToClockStep(hour, yard.window) }, yard.window)).toBe(hour);
      }
      expect(Number.isInteger(result.final.step)).toBe(true);
      expect(result.final.hour).toBe(clockHour({ step: result.final.step }, yard.window));
    }
  });
});

describe('level harness exploit sweep', () => {
  it('finds a static route when shade connects start and exit at that hour', () => {
    const yard = fixture({ structures: [START_COVER, CORRIDOR] });
    const route = staticRoute(yard, sampleWorld(yard, 7));
    expect(route).not.toBeNull();
    expect(Math.hypot(route[0].x - yard.world.start.x, route[0].y - yard.world.start.y)).toBeLessThanOrEqual(0.25);
    const last = route.at(-1);
    expect(Math.abs(last.x - 8)).toBeLessThanOrEqual(0.8);
    const unshaded = fixture({ structures: [START_COVER] });
    expect(staticRoute(unshaded, sampleWorld(unshaded, 7))).toBeNull();
  });

  it('finds no static route across a light strip thinner than one cell', () => {
    // Cell centers sit at x = -0.05 and x = 0.2; the strip [0.03, 0.12] falls between them.
    const west = { id: 'west-slab', type: 'slab', x: -4.935, y: 0, w: 9.93, d: 8 };
    const east = { id: 'east-slab', type: 'slab', x: 5.01, y: 0, w: 9.78, d: 8 };
    const yard = fixture({ structures: [START_COVER, west, east] });
    const sample = sampleWorld(yard, 6);
    expect(sample.isSafe({ x: -0.05, y: 0 })).toBe(true);
    expect(sample.isSafe({ x: 0.2, y: 0 })).toBe(true);
    expect(sample.isSafe({ x: 0.075, y: 0 })).toBe(false);
    expect(staticRoute(yard, sample)).toBeNull();
    const joined = fixture({ structures: [START_COVER, { ...west, x: -0.05, w: 19.7 }] });
    expect(staticRoute(joined, sampleWorld(joined, 6))).not.toBeNull();
  });

  it('groups consecutive routed hours into bands and checks a band within tolerance', () => {
    const yard = fixture();
    const route = [{ x: 0, y: 0 }];
    const results = [6, 6.25, 6.5, 6.75, 7, 7.25, 7.5, 7.75].map((hour) => ({
      hour,
      lampMask: 0,
      route: [6.25, 6.5, 7.25].includes(hour) ? route : null,
    }));
    expect(staticRouteBands(results)).toEqual([
      [6.25, 6.5],
      [7.25, 7.25],
    ]);
    expect(staticRouteBands(results, 1)).toEqual([]);
    expect(() => expectRouteBand(yard, results.slice(0, 4), [6.25, 6.5])).not.toThrow();
    expect(() => expectRouteBand(yard, results, [6.25, 6.5])).toThrow(/\[route-band\] at 07:15 \(7.25\)/);
    const gap = results.map((result) => (result.hour === 6.5 ? { ...result, route: null } : result));
    expect(() => expectRouteBand(yard, gap.slice(0, 6), [6, 7.25], 0.25)).toThrow(/\[route-band\] at 06:30/);
    expect(() =>
      expectRouteBand(
        yard,
        results.map((result) => ({ ...result, route: null })),
        [6, 6],
      ),
    ).toThrow(/found none/);
  });
});

describe('level harness lamps', () => {
  // Night yard without a moon: lamps are the only lights. A pillar taller than the lamp casts a wedge west of it.
  const lampAt = (x, initiallyOn) => ({ id: 'yard-lamp', x, y: 0, h: 3, radius: 4, initiallyOn });
  const PILLAR = { id: 'pillar', type: 'block', x: -1.2, y: 0, w: 0.6, d: 0.6, h: 4 };
  const night = (lamp, overrides = {}) =>
    fixture(
      { structures: [], time: { min: 20, max: 22 }, moon: null, lamps: [lamp], ...overrides },
      { startPolicy: OPEN_START },
    );

  it('checks the safe start with every lamp lit', () => {
    expect(() => assertStartSafeThroughWindow(night(lampAt(-6, false)))).toThrow(
      /\[start-safe\] at 20:00 \(20\) point \(-8, 0\): start is exposed to light/,
    );
    expect(() => assertStartSafeThroughWindow(night(lampAt(5, false)))).not.toThrow();
  });

  it('fails when an hour in the window has no active light', () => {
    const unlit = night(lampAt(5, false));
    expect(findUnlitSteps(unlit)).toHaveLength(121);
    expect(() => assertNoUnlitSteps(unlit)).toThrow(/\[unlit-steps\]: no active light at 20:00-22:00/);
    expect(findUnlitSteps(night(lampAt(5, true)))).toEqual([]);
  });

  it('samples every lamp mask in the exploit sweep', () => {
    const yard = night(lampAt(0, true), { structures: [PILLAR] });
    const results = sweepStaticRoutes(yard, { hours: [20] });
    expect(results.map(({ lampMask, route }) => ({ lampMask, routed: route !== null }))).toEqual([
      { lampMask: 0, routed: true },
      { lampMask: 1, routed: false },
    ]);
    expect(sampleWorld(yard, 20, 1).isSafe({ x: -2.3, y: 0 })).toBe(true);
    expect(sampleWorld(yard, 20, 1).isSafe({ x: -2.3, y: 2 })).toBe(false);
    expect(() => sampleWorld(yard, 20, 2)).toThrow(/lamp mask 2 is outside \[0, 1\]/);
  });

  it('replays an interact operation and records the toggle', () => {
    const solution = [
      { walkTo: [-2.3, 0] },
      { interact: 'yard-lamp' },
      { walkTo: [-2.3, 2.5] },
      { walkTo: [8, 2.5] },
      { walkTo: [8, 0] },
    ];
    const yard = night(lampAt(0, true), { structures: [PILLAR], solution });
    const result = assertSolutionCompletes(yard);
    expect(result.final.lampLog).toEqual([{ lampId: 'yard-lamp', step: 0 }]);
    expect(result.events.filter((event) => event.type === 'lampToggled')).toEqual([
      expect.objectContaining({ type: 'lampToggled', lampId: 'yard-lamp', hour: 20, on: false }),
    ]);
    // One press toggles once at any frame rate, so 30 and 144 fps reach the same log.
    expect(() => assertReplayDeterministic(yard)).not.toThrow();
    for (const fps of [30, 144]) {
      const replay = replaySolution(yard, { frameSeconds: 1 / fps });
      expect(replay.final.lampLog).toEqual(result.final.lampLog);
      expect(replay.events.filter((event) => event.type === 'lampToggled')).toHaveLength(1);
    }
    // Without the toggle, walking past the lamp is lethal.
    const skipped = replaySolution(yard, { solution: solution.filter((step) => !step.interact) });
    expect(skipped.failure?.reason).toBe('died');
  });

  it('fails an interact operation out of reach of its lamp', () => {
    const yard = night(lampAt(0, true), { structures: [PILLAR], solution: [{ interact: 'yard-lamp' }] });
    expect(replaySolution(yard).failure).toMatchObject({ stepIndex: 0, reason: 'lamp-out-of-reach' });
  });
});

describe('level harness push free sides', () => {
  // Test-only gate: solid while the hour is in [closed.from, closed.to), always pushing to `pushTo`.
  const probeGate = {
    type: 'probe-gate',
    validate: () => [],
    evaluate(spec, hour) {
      const closed = hour >= spec.closed.from && hour < spec.closed.to;
      const colliders = closed ? [{ x: spec.x, y: spec.y, w: spec.w, d: spec.d }] : [];
      return { parts: [], colliders, state: { closed } };
    },
    marks: (spec) => [
      { hour: spec.closed.from, kind: 'close' },
      { hour: spec.closed.to, kind: 'open' },
    ],
    pushProbes: (spec, hour) =>
      hour >= spec.closed.from && hour < spec.closed.to ? [{ from: { x: spec.x, y: spec.y }, to: spec.pushTo }] : [],
  };
  const registry = createMechanismRegistry([probeGate, testDoor]);
  const gate = (pushTo) => ({
    id: 'yard-gate',
    type: 'probe-gate',
    x: 0,
    y: 0,
    w: 1,
    d: 8,
    closed: { from: 8, to: 10 },
    pushTo,
  });
  const gateYard = (pushTo, structures = [START_COVER]) =>
    fixture({ structures, mechanisms: [gate(pushTo)] }, { mechanismRegistry: registry });

  it('flags a push target that lands outside bounds or inside a collider', () => {
    expect(() => assertPushFreeSides(gateYard({ x: 9.6, y: 0 }))).toThrow(
      /\[push-free-side\] at 08:00 \(8\).*"yard-gate" pushes \(0, 0\) to \(9.6, 0\), outside the stage bounds/,
    );
    const pillar = { id: 'pillar', type: 'wall', x: 3, y: 0, w: 1, d: 1, h: 2 };
    expect(() => assertPushFreeSides(gateYard({ x: 3.8, y: 0 }, [START_COVER, pillar]))).toThrow(
      /\[push-free-side\].*inside collider "pillar"/,
    );
    expect(() => assertPushFreeSides(gateYard({ x: 0.2, y: 0 }))).toThrow(/inside collider/);
    expect(() => assertPushFreeSides(gateYard({ x: 1.2 + 1e-6, y: 0 }, [START_COVER, pillar]))).not.toThrow();
  });

  it('passes the free-side check when no mechanism declares push probes', () => {
    const door = {
      id: 'door',
      type: 'test-door',
      x: 0,
      y: 0,
      w: 1,
      d: 4,
      h: 0.05,
      closed: { from: 9, to: 12 },
      pushTo: 'east',
    };
    expect(() => assertPushFreeSides(fixture({ mechanisms: [door] }, { mechanismRegistry: registry }))).not.toThrow();
    expect(() => assertPushFreeSides(fixture())).not.toThrow();
  });
});
