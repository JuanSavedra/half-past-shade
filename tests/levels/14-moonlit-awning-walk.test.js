import { describe, expect, it } from 'vitest';
import { VIEW } from '../../src/config.js';
import { stepSession } from '../../src/game/session.js';
import { levelRegistry } from '../../src/level/registry.js';
import { awningExtent } from '../../src/mechanisms/awning.js';
import { getLighting } from '../../src/time/lighting.js';
import { followTarget } from '../../src/world/camera-follow.js';
import {
  FIXED_STEP_SECONDS,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  windowTicks,
} from '../helpers/level-harness.js';
import {
  crossingWidth,
  isOpenAt,
  legOf,
  openHours,
  routeOpen,
  variantOf,
  withoutMechanisms,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('moonlit-awning-walk');
const H0 = 15.75;
const H_MAX = 23.5;
const H_A = 16.55;
const H_B = 20.3;
const H_C = 19;
const H_D = 21.7;
const START = { x: -6, y: 1 };
const R1 = { x: 19.5, y: -2 };
const R2 = { x: 23.5, y: 29 };
const R3 = { x: 7, y: 29 };
const EXIT = { x: 0.5, y: 59.5 };
// The covered exit's back corner, away from its north doorway.
const E_INSIDE = { x: -2, y: 60.5 };
const FABRICS = ['supply-awning', 'service-awning'];
const TOWERS = ['terrace-tower', 'watch-tower'];
// Lane B runs from R1's south door along the moon shadow direction at H_B (69 degrees).
const B_FROM = { x: 18.29, y: 7.4 };
const B_TO = { x: 24.38, y: 23.27 };
const ON_A = { x: 6, y: -0.5 };
const ON_B = { x: 21.3, y: 15.3 };
const ON_C = { x: 17, y: 35.75 };
const ON_D = { x: 0.5, y: 52 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -10.5, maxX: 22.5, minY: -4.5, maxY: 6.5 },
  b: { minX: 13.5, maxX: 29.5, minY: -4.5, maxY: 33.5 },
  c: { minX: 0.5, maxX: 29.5, minY: 24.5, maxY: 47 },
  d: { minX: -5, maxX: 9.5, minY: 24.5, maxY: 62.5 },
};
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, R3), SECTORS.c),
  d: sector(legOf(stage, R3, EXIT), SECTORS.d),
});
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toR1 = walk([
  [-3, -0.5],
  [13, -1.75],
  [15.25, -1.75],
  [17, -2.6],
  [R1.x, R1.y],
]);
const toR2 = walk([
  [17.75, 4.5],
  [B_FROM.x, B_FROM.y],
  [B_TO.x, B_TO.y],
  [25.25, 24.75],
  [25.25, 26.5],
  [24, 28],
  [R2.x, R2.y],
]);
const toR3 = walk([
  [26.75, 31.5],
  [26.75, 35.75],
  [7.5, 35.75],
  [R3.x, R3.y],
]);
const toExit = walk([
  [7, 43.25],
  [-0.5, 43.25],
  [0.5, 47.5],
  [0.5, 54.5],
  [EXIT.x, EXIT.y],
]);
const solutionAt = (a, b, c, d) => [
  { advanceTo: a },
  ...toR1,
  { advanceTo: b },
  ...toR2,
  { rewindTo: c },
  ...toR3,
  { advanceTo: d },
  ...toExit,
];
const lowered = (stage, ids) =>
  variantOf(stage, `flat-${ids.join('-')}`, {
    // A tower ablation keeps its square collider: the tower becomes a slab too low to shade a lane.
    structures: stage.level.structures.map((item) =>
      ids.includes(item.id)
        ? { id: item.id, type: 'block', x: item.x, y: item.y, w: 2 * item.radius, d: 2 * item.radius, h: 0.05 }
        : item,
    ),
  });
const bare = (stage) => lowered(withoutMechanisms(stage, 'no-fabric', FABRICS), TOWERS);
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightKinds = (stage, hour) => getLighting(hour, stage.world.sky).lights.map((light) => light.kind);
const spec = (stage, id) => stage.level.mechanisms.find((item) => item.id === id);

/** Widest band of lines parallel to from -> to that stays shaded and clear along its whole length. */
function segmentWidth(sample, from, to, [low, high]) {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const axis = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  let widest = 0;
  let run = 0;
  for (let offset = low; offset <= high; offset += 0.25) {
    let clear = true;
    for (let at = 0; at <= length && clear; at += 0.25) {
      clear = isOpenAt(sample, from.x + at * axis.x - offset * axis.y, from.y + at * axis.y + offset * axis.x);
    }
    run = clear ? run + 0.25 : 0;
    widest = Math.max(widest, run);
  }
  return widest;
}

function walkingPoints(level) {
  const points = [level.start];
  for (const step of level.solution) if (step.walkTo) points.push({ x: step.walkTo[0], y: step.walkTo[1] });
  return points;
}
const routeLength = (points) =>
  points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
const routeDiameter = (points) => Math.max(...points.flatMap((a) => points.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

describe('Stage 14: The Moonlit Awning Walk', () => {
  it('crosses sunset with the moon, two facade awnings, two static towers, and nothing else that moves', () => {
    const { level } = fixture();
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(6 <= H0 && H0 < 18 && 18 < H_MAX && H_MAX < 24).toBe(true);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.lamps ?? []).toEqual([]);
    expect(level.mechanisms.map((item) => [item.id, item.type, item.posts])).toEqual([
      [FABRICS[0], 'awning', 'none'],
      [FABRICS[1], 'awning', 'none'],
    ]);
    for (const item of level.mechanisms) expect(item.transitionHours).toBeGreaterThan(0);
    expect(level.structures.filter((item) => item.type === 'tower').map((item) => item.id)).toEqual(TOWERS);
    expect(level.camera.mode).toBe('follow');
  });

  it('solves by advancing to day, advancing into the night, rewinding to an earlier night hour, and advancing', () => {
    const stage = fixture();
    expect(stage.level.solution.filter((step) => !step.walkTo)).toEqual([
      { advanceTo: H_A },
      { advanceTo: H_B },
      { rewindTo: H_C },
      { advanceTo: H_D },
    ]);
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_B, H_C, H_D));
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'lampToggled', 'died'].includes(event.type))).toBe(false);
  });

  it('keeps exactly one directional light at every tick, switching at 18:00 the same way in both directions', () => {
    const stage = fixture();
    const ticks = windowTicks(stage);
    let switches = 0;
    for (const [index, hour] of ticks.entries()) {
      expect(lightKinds(stage, hour)).toEqual([hour < 18 - 1e-9 ? 'sun' : 'moon']);
      if (index > 0 && lightKinds(stage, ticks[index - 1])[0] !== lightKinds(stage, hour)[0]) {
        switches++;
        expect(hour).toBeCloseTo(18, 9);
      }
    }
    expect(switches).toBe(1);
    const back = replaySolution(stage, { solution: [{ advanceTo: 18.5 }, { rewindTo: 17.5 }] });
    expect(back.died).toBe(false);
    expect(back.hourTrace.filter((hour) => Math.abs(hour - 18) < 1e-9).length).toBe(2);
  });

  it('starts with both fabrics rolled up, keeps each on its full plateau around its target, and away elsewhere', () => {
    const stage = fixture();
    const [t1, t2] = FABRICS.map((id) => spec(stage, id));
    expect([awningExtent(t1, H0), awningExtent(t2, H0)]).toEqual([0, 0]);
    for (const hour of [H_A - 0.25, H_A, H_A + 0.25]) expect(awningExtent(t1, hour)).toBe(1);
    for (const hour of [H_C - 0.25, H_C, H_C + 0.25]) expect(awningExtent(t2, hour)).toBe(1);
    expect(t1.openTo).toBeLessThan(18);
    expect(t2.openFrom).toBeGreaterThanOrEqual(18);
    for (const hour of [H_C, H_B, H_D]) expect(awningExtent(t1, hour)).toBe(0);
    expect(awningExtent(t2, H_A)).toBe(0);
    // Fully extended fabric adds occluders only: never a collider.
    const bareFabric = withoutMechanisms(stage, 'no-fabric', FABRICS);
    for (const hour of [H_A, H_C]) {
      const box = (part) => [part.x, part.y, part.w, part.d];
      expect(sampleWorld(stage, hour).colliders.map(box)).toEqual(sampleWorld(bareFabric, hour).colliders.map(box));
    }
  });

  it('orders the whole-window leg bands BA before sunset before BC before BB before BD, targets ±0.25 h inside', () => {
    const stage = fixture();
    const { a, b, c, d } = legs(stage);
    const [bandA, bandB, bandC, bandD] = [a, b, c, d].map((leg) => openHours(leg));
    for (const band of [bandA, bandB, bandC, bandD]) expect(contiguous(band)).toBe(true);
    // Each fabric is rolled up through every other leg's band.
    const [t1, t2] = FABRICS.map((id) => spec(stage, id));
    for (const hour of [...bandB, ...bandC, ...bandD]) expect(awningExtent(t1, hour), `${hour}`).toBe(0);
    for (const hour of [...bandA, ...bandB, ...bandD]) expect(awningExtent(t2, hour), `${hour}`).toBe(0);
    expect(H0).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(18);
    expect(18).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandD));
    expect(Math.max(...bandD)).toBeLessThan(H_MAX);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
  }, 30000);

  it('has no frozen-clock route every 0.05 h, refined at every tick around sunset and the band edges', () => {
    const stage = fixture();
    expect(openHours(stage)).toEqual([]);
    const { a, b, c, d } = legs(stage);
    const ticks = windowTicks(stage);
    const near = (hour) => ticks.filter((tick) => Math.abs(tick - hour) < 0.06);
    // Around sunset and each leg's band edges, the other legs stay closed at every fixed tick.
    for (const hour of near(18)) expect([a, b, c, d].some((leg) => routeOpen(leg, hour)), `${hour}`).toBe(false);
    for (const hour of [...near(17), ...near(19.45), ...near(19.95), ...near(20.8), ...near(21.2)]) {
      const open = [a, b, c, d].filter((leg) => routeOpen(leg, hour));
      expect(open.length, `${hour}`).toBeLessThanOrEqual(1);
    }
  }, 30000);

  it('needs the rewind: forward-only reaches R2 but never R3 from there, while rewinding at R2 does', () => {
    const stage = fixture();
    const { a, b, c } = legs(stage);
    // Forward-only controls: the supply court in daylight, then the terrace at night from R1.
    expect(searchTimeExpanded(a, { ...SEARCH, forwardOnly: true, hourMax: 18 }).found).toBe(true);
    const terrace = searchTimeExpanded(b, { ...SEARCH, startHour: H_A, forwardOnly: true });
    expect(terrace.found).toBe(true);
    const arrival = terrace.path.at(-1).hour;
    expect(arrival).toBeGreaterThan(18);
    expect(arrival).toBeLessThanOrEqual(H_B);
    // From R2 at the earliest terrace arrival (so also at H_B), C never opens going forward, but does after a rewind.
    expect(searchTimeExpanded(c, { ...SEARCH, startHour: arrival, forwardOnly: true }).found).toBe(false);
    const back = searchTimeExpanded(c, { ...SEARCH, startHour: H_B });
    expect(back.found).toBe(true);
    expect(Math.min(...back.path.map((node) => node.hour))).toBeLessThan(H_B);
    expect(Math.min(...back.path.map((node) => node.hour))).toBeGreaterThan(18);
  }, SEARCH_BUDGET_MS);

  it('cannot cross the terrace in daylight or the watch court until after BB', () => {
    const { a, b, d } = legs(fixture());
    expect(searchTimeExpanded(b, { ...SEARCH, hourMax: 18 - 1 / 60 }).found).toBe(false);
    expect(searchTimeExpanded(a, { ...SEARCH, hourMax: 18 - 1 / 60 }).found).toBe(true);
    expect(searchTimeExpanded(d, { ...SEARCH, hourMax: H_B }).found).toBe(false);
    expect(searchTimeExpanded(d, { ...SEARCH, startHour: H_B }).found).toBe(true);
    for (const hour of [H_C, H_B, H_A]) expect(routeOpen(d, hour), `${hour}`).toBe(false);
  }, SEARCH_BUDGET_MS);

  it('keeps the porch, the three shelters, and the exit safe at every tick without fabrics or crossing towers', () => {
    const stage = bare(fixture());
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour);
      for (const point of [START, R1, R2, R3, E_INSIDE]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
  });

  it.each([
    ['porch', START],
    ['terrace shelter', R1],
    ['service lodge', R2],
    ['watch shelter', R3],
  ])('survives real holds across the whole window at the %s without fabrics or towers', (_name, point) => {
    const stage = variantOf(bare(fixture()), 'hold', { start: point });
    const result = replaySolution(stage, {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }, { advanceTo: H_B }, { rewindTo: H_C }],
    });
    expect(result.died).toBe(false);
    expect(result.final.step).toBe(Math.round((H_C - H0) * 60));
  });

  it(
    'needs each fabric: removing one closes its leg at every hour and its rewinding search',
    () => {
      const stage = fixture();
      for (const [index, key] of ['a', 'c'].entries()) {
        const leg = legs(withoutMechanisms(stage, `no-${FABRICS[index]}`, [FABRICS[index]]))[key];
        expect(openHours(leg, 0.1), FABRICS[index]).toEqual([]);
        expect(searchTimeExpanded(leg, SEARCH).found, FABRICS[index]).toBe(false);
        expect(routeOpen(legs(stage)[key], [H_A, H_C][index]), `${key} control`).toBe(true);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs each crossing tower: flattening one but keeping its collider closes its leg and its rewinding search',
    () => {
      const stage = fixture();
      for (const [index, key] of ['b', 'd'].entries()) {
        const leg = legs(lowered(stage, [TOWERS[index]]))[key];
        expect(openHours(leg, 0.1), TOWERS[index]).toEqual([]);
        expect(searchTimeExpanded(leg, SEARCH).found, TOWERS[index]).toBe(false);
        expect(routeOpen(legs(stage)[key], [H_B, H_D][index]), `${key} control`).toBe(true);
        const box = (part) => [part.x, part.y, part.w, part.d];
        expect(sampleWorld(leg, H0).colliders.map(box)).toEqual(sampleWorld(legs(stage)[key], H0).colliders.map(box));
      }
    },
    SEARCH_BUDGET_MS,
  );

  it.each([
    ['A', 'x', [-1.25, 13], [-3.5, 2.5], H_A],
    ['C', 'x', [10, 25.5], [33, 38.5], H_C],
    ['D', 'y', [47.5, 55.25], [-4.5, 5.5], H_D],
  ])('keeps crossing %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps diagonal crossing B 3 units wide, shaded, and clear at the target and its margins', () => {
    for (const at of [H_B - 0.25, H_B, H_B + 0.25]) {
      expect(segmentWidth(sampleWorld(fixture(), at), B_FROM, B_TO, [-4, 4]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['porch east doorway', 'x', [-1.3, 1], [-3.5, 2.5], H_A],
    ['terrace shelter west doorway', 'x', [10.5, 13.3], [-3.5, 2.5], H_A],
    ['terrace shelter south doorway', 'y', [6.7, 8.5], [14, 22], H_B],
    ['service lodge north doorway', 'y', [22, 24.3], [20, 29], H_B],
    ['service lodge south doorway', 'y', [33.7, 36], [24.5, 29.5], H_C],
    ['watch shelter east doorway', 'x', [9.7, 12], [33, 38.5], H_C],
    ['watch shelter west doorway', 'x', [-3, 0.3], [40.5, 46.5], H_D],
    ['watch court bend', 'y', [41.5, 47.5], [-4.5, 1], H_D],
    ['covered exit', 'y', [50, 55.25], [-4.5, 5.5], H_D],
  ])('keeps a shaded 3-unit approach at the %s', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('lights each checkpoint at the wrong hours and shades it at its own', () => {
    const stage = fixture();
    const safe = (point, hour) => sampleWorld(stage, hour).isSafe(point);
    expect([H_A, H0, H_C, H_B, H_D].map((hour) => safe(ON_A, hour))).toEqual([true, false, false, false, false]);
    expect([H_B, H_A, H_C, H_D].map((hour) => safe(ON_B, hour))).toEqual([true, false, false, false]);
    expect([H_C, H_A, H_B, H_D].map((hour) => safe(ON_C, hour))).toEqual([true, false, false, false]);
    expect([H_D, H_A, H_C, H_B].map((hour) => safe(ON_D, hour))).toEqual([true, false, false, false]);
  });

  it.each([
    ['A at night', [{ advanceTo: H_C }, ...toR1.slice(0, 1), { walkTo: [ON_A.x, ON_A.y] }], 'moon', H_C],
    ['B in daylight', [{ advanceTo: H_A }, ...toR1, ...toR2.slice(0, 2), { walkTo: [ON_B.x, ON_B.y] }], 'sun', H_A],
    [
      'C at the later night hour',
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2, ...toR3.slice(0, 2), { walkTo: [ON_C.x, ON_C.y] }],
      'moon',
      H_B,
    ],
    [
      'D at the earlier night hour',
      [
        { advanceTo: H_A },
        ...toR1,
        { advanceTo: H_B },
        ...toR2,
        { rewindTo: H_C },
        ...toR3,
        ...toExit.slice(0, 2),
        { walkTo: [ON_D.x, ON_D.y] },
      ],
      'moon',
      H_C,
    ],
  ])('dies on %s under the real light', (_name, solution, light, hour) => {
    const stage = fixture();
    const lethal = replaySolution(stage, { solution });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual([light]);
  });

  it('survives the same checkpoints at their own hours', () => {
    const stage = fixture();
    for (const solution of [
      [{ advanceTo: H_A }, ...toR1.slice(0, 1), { walkTo: [ON_A.x, ON_A.y] }],
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2.slice(0, 2), { walkTo: [ON_B.x, ON_B.y] }],
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2, { rewindTo: H_C }, ...toR3.slice(0, 2), { walkTo: [ON_C.x, ON_C.y] }],
      [...solutionAt(H_A, H_B, H_C, H_D).slice(0, -3), { walkTo: [ON_D.x, ON_D.y] }],
    ]) {
      expect(replaySolution(stage, { solution }).died).toBe(false);
    }
  });

  it.each([-0.25, 0.25])('crosses each leg with its own target moved by %s h from the previous shelter', (delta) => {
    const stage = fixture();
    const from = (start, solution) => replaySolution(variantOf(stage, 'from-shelter', { start }), { solution });
    const legRuns = [
      [START, [{ advanceTo: H_A + delta }, ...toR1], R1],
      [R1, [{ advanceTo: H_B + delta }, ...toR2], R2],
      [R2, [{ advanceTo: H_B }, { rewindTo: H_C + delta }, ...toR3], R3],
    ];
    for (const [start, solution, rest] of legRuns) {
      const result = from(start, solution);
      expect(result.died, `${rest.x},${rest.y}`).toBe(false);
      expect(Math.hypot(result.final.x - rest.x, result.final.y - rest.y)).toBeLessThan(0.25);
    }
    const last = from(R3, [{ advanceTo: H_D + delta }, ...toExit]);
    expect([last.completed, last.died]).toEqual([true, false]);
  });

  it('completes the whole stage in all sixteen ±0.25 h target combinations', () => {
    const stage = fixture();
    for (let mask = 0; mask < 16; mask++) {
      const hours = [H_A, H_B, H_C, H_D].map((value, k) => value + ((mask >> k) & 1 ? 0.25 : -0.25));
      const result = replaySolution(stage, { solution: solutionAt(...hours) });
      expect(result.completed, `${hours} ${JSON.stringify(result.failure)}`).toBe(true);
      expect(result.died, `${hours}`).toBe(false);
    }
  }, 60000);

  it('keeps the danger and the connectivity when only the cosmetic moon phase changes', () => {
    const stage = fixture();
    const newMoon = variantOf(stage, 'new-moon', { moon: { ...stage.level.moon, phase: 0 } });
    for (const hour of [H_C, H_B, H_D]) expect(routeOpen(legs(newMoon).b, hour)).toBe(routeOpen(legs(stage).b, hour));
    for (const point of [ON_B, ON_C, ON_D]) {
      for (const hour of [H_C, H_B, H_D]) {
        expect(sampleWorld(newMoon, hour).isSafe(point)).toBe(sampleWorld(stage, hour).isSafe(point));
      }
    }
  });

  it('recovers from overshoots and accidental rewinds into daylight at every shelter', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 17.5 },
        { rewindTo: H_A },
        ...toR1,
        { advanceTo: H_MAX },
        { rewindTo: H_B },
        ...toR2,
        { rewindTo: 17 },
        { advanceTo: H_C },
        ...toR3,
        { rewindTo: 16 },
        { advanceTo: H_MAX },
        { rewindTo: H_D },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('restores the same light, fabric, and position after equal forward and backward clock steps', () => {
    const stage = fixture();
    const parked = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2] });
    const back = replaySolution(stage, {
      solution: [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2, { rewindTo: H_C }, { advanceTo: H_B }],
    });
    expect(back.died).toBe(false);
    const { final } = parked;
    expect({ step: back.final.step, x: back.final.x, y: back.final.y }).toEqual({ step: final.step, x: final.x, y: final.y });
    const fresh = sampleWorld(fixture(), H_B);
    for (const point of [ON_A, ON_B, ON_C, ON_D]) expect(sampleWorld(stage, H_B).isSafe(point)).toBe(fresh.isSafe(point));
  });

  it('resets the whole stage to the afternoon start after a restart in the service lodge', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2] }).session;
    expect(session.clock.step).toBeGreaterThan(0);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
    for (const id of FABRICS) expect(awningExtent(spec(stage, id), H0)).toBe(0);
  });

  it('meets the Stage 10+ scale contract against the first nine stages', () => {
    const stage = fixture();
    const first = levelRegistry.order.slice(0, 9).map((id) => walkingPoints(levelRegistry.getLevel(id)));
    const points = walkingPoints(stage.level);
    const length = routeLength(points);
    const diameter = routeDiameter(points);
    const span = stage.level.camera.horizontalSpan;
    expect(length).toBeGreaterThanOrEqual(1.5 * median(first.map(routeLength)));
    expect(diameter).toBeGreaterThanOrEqual(1.5 * median(first.map(routeDiameter)));
    expect(length / span).toBeGreaterThanOrEqual(2.5);
    const inset = {
      x: (span * VIEW.cameraFollowInset) / 2,
      y: (stage.level.camera.verticalSpan * VIEW.cameraFollowInset) / 2,
    };
    const targets = points.map((point) => followTarget(point, stage.level.bounds, inset));
    expect(routeLength(targets)).toBeGreaterThanOrEqual(span);
  });
});
