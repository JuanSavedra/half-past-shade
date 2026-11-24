import { describe, expect, it } from 'vitest';
import { VIEW } from '../../src/config.js';
import { stepSession } from '../../src/game/session.js';
import { levelRegistry } from '../../src/level/registry.js';
import { awningExtent } from '../../src/mechanisms/awning.js';
import { gatePushProbes, isGateOpen } from '../../src/mechanisms/gate.js';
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
  withGateClosed,
  withoutMechanisms,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('night-market-gates');
const H0 = 17.5;
const H_MAX = 23.75;
const H_A = 21.4;
const H_B = 19.1;
const H_C = 23;
const H_D = 20.2;
const START = { x: -6, y: 1 };
const R1 = { x: 30.5, y: -2 };
const R2 = { x: 44.5, y: 30.25 };
const R3 = { x: 81.5, y: 23.5 };
const EXIT = { x: 92, y: 55.5 };
// The covered exit's back corner, away from its north doorway.
const E_INSIDE = { x: 87.5, y: 57.5 };
// The roofed landings just west of each gate.
const LANDING_1 = { x: 24.5, y: -0.75 };
const LANDING_2 = { x: 75.5, y: 29.25 };
const FABRICS = ['market-awning', 'inner-awning'];
const GATES = ['market-gate', 'inner-gate'];
const TOWERS = ['wall-tower', 'exit-tower'];
const BAR_ROLES = ['gate-bar', 'gate-rail'];
// Lanes B and D run from the lodges' south doors along the moon shadow directions at H_B and H_D.
const B_FROM = { x: 37.97, y: 7.32 };
const B_TO = { x: 46.08, y: 22.26 };
const D_FROM = { x: 88.56, y: 33.47 };
const D_TO = { x: 92.1, y: 50.1 };
const ON_A = { x: 8, y: -0.5 };
const ON_B = { x: 42, y: 14.8 };
const ON_C = { x: 61, y: 29.25 };
const ON_D = { x: 92.5, y: 46 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -10.5, maxX: 40.5, minY: -4.5, maxY: 6.5 },
  b: { minX: 26.5, maxX: 51.5, minY: -4.5, maxY: 32.5 },
  c: { minX: 42.5, maxX: 91.5, minY: 21, maxY: 32.5 },
  d: { minX: 77.5, maxX: 97.5, minY: 21, maxY: 59.5 },
};
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, R3), SECTORS.c),
  d: sector(legOf(stage, R3, EXIT), SECTORS.d),
});
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toGate1 = walk([
  [-3, -0.75],
  [24, -0.75],
]);
const toR1 = [
  ...toGate1,
  ...walk([
    [28, -0.75],
    [R1.x, R1.y],
  ]),
];
const toR2 = walk([
  [37.25, 4.5],
  [B_FROM.x, B_FROM.y],
  [B_TO.x, B_TO.y],
  [48.25, 23.75],
  [48.25, 25.5],
  [R2.x, R2.y],
]);
const toGate2 = walk([
  [49.5, 29.25],
  [75, 29.25],
]);
const toR3 = [
  ...toGate2,
  ...walk([
    [79, 29.25],
    [R3.x, R3.y],
  ]),
];
const toExit = walk([
  [88.25, 30.5],
  [D_FROM.x, D_FROM.y],
  [D_TO.x, D_TO.y],
  [92, 51.75],
  [EXIT.x, EXIT.y],
]);
const solutionAt = (a, b, c, d) => [
  { advanceTo: a },
  ...toR1,
  { rewindTo: b },
  ...toR2,
  { advanceTo: c },
  ...toR3,
  { rewindTo: d },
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
// Permanent geometry only: no fabric, crossing towers flattened; callers also exclude the gate bars' shade.
const bare = (stage) => lowered(withoutMechanisms(stage, 'no-fabric', FABRICS), TOWERS);
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightKinds = (stage, hour) => getLighting(hour, stage.world.sky).lights.map((light) => light.kind);
const spec = (stage, id) => stage.level.mechanisms.find((item) => item.id === id);
const closedAt = (stage, id, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === id);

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

describe('Stage 15: The Night Market Gates', () => {
  it('crosses sunset with the moon, two facade awnings, two gates, two static towers, and nothing else', () => {
    const { level } = fixture();
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(6 <= H0 && H0 < 18 && 18 < H_MAX && H_MAX < 24).toBe(true);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.lamps ?? []).toEqual([]);
    expect(level.mechanisms.map((item) => [item.id, item.type, item.posts ?? item.pushTo])).toEqual([
      [FABRICS[0], 'awning', 'none'],
      [GATES[0], 'gate', '-x'],
      [FABRICS[1], 'awning', 'none'],
      [GATES[1], 'gate', '-x'],
    ]);
    for (const id of FABRICS) expect(spec(fixture(), id).transitionHours).toBeGreaterThan(0);
    // Both gates span a doorway in a north-south partition, so their crossing runs along +x.
    for (const id of GATES) expect(spec(fixture(), id).d).toBeGreaterThan(spec(fixture(), id).w);
    expect(level.structures.filter((item) => item.type === 'tower').map((item) => item.id)).toEqual(TOWERS);
    expect(level.camera.mode).toBe('follow');
  });

  it('solves by advancing, rewinding, advancing, and rewinding, with three reversals and nothing else', () => {
    const stage = fixture();
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([{ advanceTo: H_A }, { rewindTo: H_B }, { advanceTo: H_C }, { rewindTo: H_D }]);
    expect(H_B < H_A && H_A < H_C && H_D < H_C && H_B !== H_D).toBe(true);
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_B, H_C, H_D));
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'lampToggled', 'died'].includes(event.type))).toBe(false);
  });

  it('keeps exactly one directional light at every tick, the moon at every target, and one switch at 18:00', () => {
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
    for (const hour of [H_A, H_B, H_C, H_D]) {
      for (const at of [hour - 0.25, hour + 0.25]) expect(lightKinds(stage, at)).toEqual(['moon']);
    }
    const back = replaySolution(stage, { solution: [{ advanceTo: 18.5 }, { rewindTo: 17.75 }] });
    expect(back.died).toBe(false);
    expect(back.hourTrace.filter((hour) => Math.abs(hour - 18) < 1e-9).length).toBe(2);
  });

  it('starts closed and rolled up, with each gated target margin inside its gate interval and fabric plateau', () => {
    const stage = fixture();
    const [t1, t2] = FABRICS.map((id) => spec(stage, id));
    const [g1, g2] = GATES.map((id) => spec(stage, id));
    expect([awningExtent(t1, H0), awningExtent(t2, H0), isGateOpen(g1, H0), isGateOpen(g2, H0)]).toEqual([
      0,
      0,
      false,
      false,
    ]);
    expect(closedAt(stage, GATES[0], H0) && closedAt(stage, GATES[1], H0)).toBe(true);
    // Gates open at openFrom inclusive and close at openTo exclusive.
    for (const g of [g1, g2]) {
      expect([isGateOpen(g, g.openFrom - 1e-9), isGateOpen(g, g.openFrom), isGateOpen(g, g.openTo - 1e-9)]).toEqual([
        false,
        true,
        true,
      ]);
      expect(isGateOpen(g, g.openTo)).toBe(false);
    }
    for (const hour of [H_A - 0.25, H_A, H_A + 0.25]) {
      expect([awningExtent(t1, hour), isGateOpen(g1, hour)]).toEqual([1, true]);
    }
    for (const hour of [H_C - 0.25, H_C, H_C + 0.25]) {
      expect([awningExtent(t2, hour), isGateOpen(g2, hour)]).toEqual([1, true]);
    }
    for (const target of [H_B, H_D, H_C]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(awningExtent(t1, hour), `${hour}`).toBe(0);
    }
    for (const target of [H_B, H_D, H_A]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(awningExtent(t2, hour), `${hour}`).toBe(0);
    }
    // Fully extended fabric adds occluders only: never a collider.
    const bareFabric = withoutMechanisms(stage, 'no-fabric', FABRICS);
    for (const hour of [H_A, H_C]) {
      const box = (part) => [part.x, part.y, part.w, part.d];
      expect(sampleWorld(stage, hour).colliders.map(box)).toEqual(sampleWorld(bareFabric, hour).colliders.map(box));
    }
  });

  it('orders the whole-window leg bands BB, BD, BA, BC after sunset, with every target ±0.25 h inside', () => {
    const stage = fixture();
    const { a, b, c, d } = legs(stage);
    const [bandA, bandB, bandC, bandD] = [a, b, c, d].map((leg) => openHours(leg));
    for (const band of [bandA, bandB, bandC, bandD]) expect(contiguous(band)).toBe(true);
    expect(18).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandD));
    expect(Math.max(...bandD)).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(H_MAX);
    // Whole-window exclusions: B and D never open from a0 on, C never up to a1.
    const [a0, a1] = [Math.min(...bandA), Math.max(...bandA)];
    expect(bandB.every((hour) => hour < a0) && bandD.every((hour) => hour < a0)).toBe(true);
    expect(bandC.every((hour) => hour > a1)).toBe(true);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
    // Each fabric is rolled up through every other leg's band.
    const [t1, t2] = FABRICS.map((id) => spec(stage, id));
    for (const hour of [...bandB, ...bandC, ...bandD]) expect(awningExtent(t1, hour), `${hour}`).toBe(0);
    for (const hour of [...bandA, ...bandB, ...bandD]) expect(awningExtent(t2, hour), `${hour}`).toBe(0);
  }, 30000);

  it('has no frozen-clock route every 0.05 h, refined at every tick around sunset, gate edges, and band edges', () => {
    const stage = fixture();
    expect(openHours(stage)).toEqual([]);
    const { a, b, c, d } = legs(stage);
    const ticks = windowTicks(stage);
    const near = (hour) => ticks.filter((tick) => Math.abs(tick - hour) < 0.06);
    for (const hour of near(18)) expect([a, b, c, d].some((leg) => routeOpen(leg, hour)), `${hour}`).toBe(false);
    const edges = [19.5, 19.85, 20.5, 20.95, 21.9, 22.25, 22.55, 23.35];
    for (const hour of edges.flatMap(near)) {
      expect([a, b, c, d].filter((leg) => routeOpen(leg, hour)).length, `${hour}`).toBeLessThanOrEqual(1);
    }
  }, 30000);

  it(
    'needs both rewinds: forward-only reaches R1 but never R2 from there, and never E from R3 at H_C',
    () => {
      const stage = fixture();
      const { a, b, c, d } = legs(stage);
      const market = searchTimeExpanded(a, { ...SEARCH, forwardOnly: true });
      expect(market.found).toBe(true);
      const arrival = market.path.at(-1).hour;
      expect(arrival).toBeGreaterThan(18);
      for (const startHour of [arrival, H_A]) {
        expect(searchTimeExpanded(b, { ...SEARCH, startHour, forwardOnly: true }).found, `${startHour}`).toBe(false);
      }
      const back = searchTimeExpanded(b, { ...SEARCH, startHour: H_A });
      expect(back.found).toBe(true);
      expect(Math.min(...back.path.map((node) => node.hour))).toBeLessThan(H_A);
      // C opens going forward from the wall-side court's hour; D then needs the final rewind.
      expect(searchTimeExpanded(c, { ...SEARCH, startHour: H_B, forwardOnly: true }).found).toBe(true);
      expect(searchTimeExpanded(d, { ...SEARCH, startHour: H_C, forwardOnly: true }).found).toBe(false);
      const last = searchTimeExpanded(d, { ...SEARCH, startHour: H_C });
      expect(last.found).toBe(true);
      expect(Math.min(...last.path.map((node) => node.hour))).toBeLessThan(H_C);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot cross the gated courts in daylight, while their night searches succeed',
    () => {
      const { a, c } = legs(fixture());
      for (const leg of [a, c]) {
        expect(searchTimeExpanded(leg, { ...SEARCH, hourMax: 18 - 1 / 60 }).found).toBe(false);
        expect(searchTimeExpanded(leg, { ...SEARCH, hourMin: 18 }).found).toBe(true);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps the porch, both landings, the three shelters, and the exit safe at every tick on permanent geometry', () => {
    const stage = bare(fixture());
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, 0, { excludeRoles: BAR_ROLES });
      for (const point of [START, LANDING_1, R1, R2, LANDING_2, R3, E_INSIDE]) {
        expect(sample.isSafe(point), `${point.x},${point.y}@${hour}`).toBe(true);
      }
    }
  });

  it.each([
    ['porch', START],
    ['guard lodge', R1],
    ['service shelter', R2],
    ['gate lodge', R3],
    ['covered exit', E_INSIDE],
  ])('survives real holds across the whole window at the %s without fabrics or towers', (_name, point) => {
    const stage = variantOf(bare(fixture()), 'hold', { start: point });
    const result = replaySolution(stage, {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }, { advanceTo: H_A }, { rewindTo: H_B }],
    });
    expect(result.died).toBe(false);
    expect(result.final.step).toBe(Math.round((H_B - H0) * 60));
  });

  it.each(GATES.map((id, index) => [id, index]))(
    'lands every push of %s on a permanently sheltered, clear spot west of its bars',
    (id, index) => {
      const stage = fixture();
      const gate = spec(stage, id);
      const open = sampleWorld(stage, [H_A, H_C][index]);
      const reachable = gatePushProbes(gate, gate.openTo).filter(({ from }) =>
        open.colliders.every(
          (part) => Math.abs(from.x - part.x) >= part.w / 2 + 0.7 || Math.abs(from.y - part.y) >= part.d / 2 + 0.7,
        ),
      );
      expect(reachable.length).toBeGreaterThan(0);
      const targets = [...new Map(reachable.map(({ to }) => [`${to.x},${to.y}`, to])).values()];
      for (const to of targets) expect(to.x).toBeLessThan(gate.x);
      const shelter = bare(stage);
      for (const hour of windowTicks(shelter)) {
        const sample = sampleWorld(shelter, hour, 0, { excludeRoles: BAR_ROLES });
        for (const to of targets) expect(isOpenAt(sample, to.x, to.y), `${to.x},${to.y}@${hour}`).toBe(true);
      }
    },
  );

  it.each([
    ['market gate advancing', [{ advanceTo: H_A }, ...toGate1, { walkTo: [26, -0.75] }, { advanceTo: 22.2, expectPush: true }]],
    ['market gate rewinding', [{ advanceTo: H_A }, ...toGate1, { walkTo: [26, -0.75] }, { rewindTo: 20.2, expectPush: true }]],
    [
      'inner gate advancing',
      [...solutionAt(H_A, H_B, H_C, H_D).slice(0, 15), { walkTo: [77, 29.25] }, { advanceTo: 23.6, expectPush: true }],
    ],
    [
      'inner gate rewinding',
      [...solutionAt(H_A, H_B, H_C, H_D).slice(0, 15), { walkTo: [77, 29.25] }, { rewindTo: 22, expectPush: true }],
    ],
  ])('pushes once to the sheltered landing when the %s closes on the creature', (_name, solution) => {
    const result = replaySolution(fixture(), { solution });
    expect(result.died).toBe(false);
    const pushes = result.events.filter((event) => event.type === 'pushed');
    expect(pushes).toHaveLength(1);
    expect(pushes[0].to.x).toBeLessThan(pushes[0].from.x);
  });

  it(
    'needs each fabric: removing one closes its leg at every hour even with both gates forced open',
    () => {
      const stage = fixture();
      for (const [index, key] of ['a', 'c'].entries()) {
        const ablated = withoutMechanisms(stage, `no-${FABRICS[index]}`, [FABRICS[index], ...GATES]);
        const leg = legs(ablated)[key];
        expect(openHours(leg, 0.1), FABRICS[index]).toEqual([]);
        expect(searchTimeExpanded(leg, SEARCH).found, FABRICS[index]).toBe(false);
        const control = legs(withoutMechanisms(stage, 'gates-open', GATES))[key];
        expect(routeOpen(control, [H_A, H_C][index]), `${key} control`).toBe(true);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs each gate open: forcing one closed blocks its leg at every hour and its rewinding search',
    () => {
      const stage = fixture();
      for (const [index, key] of ['a', 'c'].entries()) {
        const leg = legs(withGateClosed(stage, `closed-${GATES[index]}`, GATES[index]))[key];
        expect(openHours(leg, 0.1), GATES[index]).toEqual([]);
        expect(searchTimeExpanded(leg, SEARCH).found, GATES[index]).toBe(false);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('has open-but-lit and closed-but-shaded witnesses for each gate', () => {
    const stage = fixture();
    const { a, c } = legs(stage);
    const open = legs(withoutMechanisms(stage, 'gates-open', GATES));
    // Market gate: open at 20:36 with the fabric still rolled up; closed at 22:06 under the full fabric.
    expect(closedAt(stage, GATES[0], 20.6)).toBe(false);
    expect(sampleWorld(stage, 20.6).isSafe(ON_A)).toBe(false);
    expect(routeOpen(a, 20.6)).toBe(false);
    expect(closedAt(stage, GATES[0], 22.1)).toBe(true);
    expect(awningExtent(spec(stage, FABRICS[0]), 22.1)).toBe(1);
    expect(routeOpen(a, 22.1)).toBe(false);
    expect(routeOpen(open.a, 22.1)).toBe(true);
    // Inner gate: open at 22:18 before its fabric unrolls; closed at 23:27 under the full fabric.
    expect(closedAt(stage, GATES[1], 22.3)).toBe(false);
    expect(sampleWorld(stage, 22.3).isSafe(ON_C)).toBe(false);
    expect(routeOpen(c, 22.3)).toBe(false);
    expect(closedAt(stage, GATES[1], 23.45)).toBe(true);
    expect(awningExtent(spec(stage, FABRICS[1]), 23.45)).toBe(1);
    expect(routeOpen(c, 23.45)).toBe(false);
    expect(routeOpen(open.c, 23.45)).toBe(true);
  });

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
    ['A', 'x', [-1.3, 19.3], [-3.5, 2], H_A],
    ['C', 'x', [51.7, 70.3], [26.5, 31.5], H_C],
  ])('keeps crossing %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['B', B_FROM, B_TO, H_B],
    ['D', D_FROM, D_TO, H_D],
  ])('keeps diagonal crossing %s 3 units wide, shaded, and clear at the target and its margins', (_name, from, to, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(segmentWidth(sampleWorld(fixture(), at), from, to, [-4, 4]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['porch east doorway', 'x', [-1.3, 1], [-3.5, 2], H_A],
    ['gatehouse west doorway', 'x', [17, 19.3], [-3.5, 2], H_A],
    ['guard lodge south doorway', 'y', [6.7, 8.5], [34, 42], H_B],
    ['service shelter north doorway', 'y', [21.5, 23.3], [43, 51], H_B],
    ['service shelter east doorway', 'x', [51.7, 54], [26.5, 31.5], H_C],
    ['gate lodge west doorway', 'x', [68, 70.3], [26.5, 31.5], H_C],
    ['gate lodge south doorway', 'y', [32.7, 34.5], [84, 94], H_D],
    ['covered exit north doorway', 'y', [48.5, 51.3], [86, 97], H_D],
  ])('keeps a shaded 3-unit approach at the %s', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('lights each checkpoint at the other targets and in daylight, and shades it at its own', () => {
    const stage = fixture();
    const safe = (point, hour) => sampleWorld(stage, hour).isSafe(point);
    expect([H_A, H0, H_B, H_D, H_C].map((hour) => safe(ON_A, hour)), 'A').toEqual([true, false, false, false, false]);
    expect([H_B, H0, H_D, H_A, H_C].map((hour) => safe(ON_B, hour)), 'B').toEqual([true, false, false, false, false]);
    expect([H_C, H0, H_B, H_D, H_A].map((hour) => safe(ON_C, hour)), 'C').toEqual([true, false, false, false, false]);
    expect([H_D, H0, H_B, H_A, H_C].map((hour) => safe(ON_D, hour)), 'D').toEqual([true, false, false, false, false]);
  });

  it.each([
    ['A at the wall-side hour', [{ advanceTo: H_D }, ...toR1.slice(0, 1), { walkTo: [ON_A.x, ON_A.y] }], H_D],
    ['B at the market hour', [{ advanceTo: H_A }, ...toR1, ...toR2.slice(0, 2), { walkTo: [ON_B.x, ON_B.y] }], H_A],
    [
      'C at the earlier market hour',
      [
        { advanceTo: H_A },
        ...toR1,
        { rewindTo: H_B },
        ...toR2,
        { advanceTo: H_A },
        ...toR3.slice(0, 1),
        { walkTo: [ON_C.x, ON_C.y] },
      ],
      H_A,
    ],
    ['D without the last rewind', [...solutionAt(H_A, H_B, H_C, H_D).slice(0, 17), ...toExit.slice(0, 2), { walkTo: [ON_D.x, ON_D.y] }], H_C],
  ])('dies on %s under the real moon', (_name, solution, hour) => {
    const stage = fixture();
    const lethal = replaySolution(stage, { solution });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual(['moon']);
  });

  it('survives the same checkpoints at their own hours', () => {
    const stage = fixture();
    const full = solutionAt(H_A, H_B, H_C, H_D);
    for (const solution of [
      [{ advanceTo: H_A }, ...toR1.slice(0, 1), { walkTo: [ON_A.x, ON_A.y] }],
      [...full.slice(0, 6), ...toR2.slice(0, 2), { walkTo: [ON_B.x, ON_B.y] }],
      [...full.slice(0, 13), ...toR3.slice(0, 1), { walkTo: [ON_C.x, ON_C.y] }],
      [...full.slice(0, 18), ...toExit.slice(0, 2), { walkTo: [ON_D.x, ON_D.y] }],
    ]) {
      expect(replaySolution(stage, { solution }).died).toBe(false);
    }
  });

  it.each([-0.25, 0.25])('crosses each leg with its own target moved by %s h from the previous shelter', (delta) => {
    const stage = fixture();
    const from = (start, solution) => replaySolution(variantOf(stage, 'from-shelter', { start }), { solution });
    const legRuns = [
      [START, [{ advanceTo: H_A + delta }, ...toR1], R1],
      [R1, [{ advanceTo: H_A }, { rewindTo: H_B + delta }, ...toR2], R2],
      [R2, [{ advanceTo: H_C + delta }, ...toR3], R3],
    ];
    for (const [start, solution, rest] of legRuns) {
      const result = from(start, solution);
      expect(result.died, `${rest.x},${rest.y}`).toBe(false);
      expect(Math.hypot(result.final.x - rest.x, result.final.y - rest.y)).toBeLessThan(0.25);
    }
    const last = from(R3, [{ advanceTo: H_C }, { rewindTo: H_D + delta }, ...toExit]);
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

  it('recovers from overshoots and accidental rewinds into daylight at every shelter', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 22.5 },
        { rewindTo: H_A },
        ...toR1,
        { rewindTo: 17.6 },
        { advanceTo: H_B },
        ...toR2,
        { advanceTo: H_MAX },
        { rewindTo: 17.75 },
        { advanceTo: H_C },
        ...toR3,
        { rewindTo: 17.6 },
        { advanceTo: H_D },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('restores the same gates, fabric, light, and position after equal forward and backward clock steps', () => {
    const stage = fixture();
    const toShelter = [{ advanceTo: H_A }, ...toR1, { rewindTo: H_B }, ...toR2];
    const parked = replaySolution(stage, { solution: [...toShelter, { advanceTo: H_C }] });
    const back = replaySolution(stage, { solution: [...toShelter, { advanceTo: H_MAX }, { rewindTo: H0 }, { advanceTo: H_C }] });
    expect(back.died).toBe(false);
    const { final } = parked;
    expect({ step: back.final.step, x: back.final.x, y: back.final.y }).toEqual({ step: final.step, x: final.x, y: final.y });
    const fresh = sampleWorld(fixture(), H_C);
    const box = (part) => [part.structureId, part.x, part.y, part.w, part.d];
    expect(sampleWorld(stage, H_C).colliders.map(box)).toEqual(fresh.colliders.map(box));
    for (const point of [ON_A, ON_B, ON_C, ON_D]) expect(sampleWorld(stage, H_C).isSafe(point)).toBe(fresh.isSafe(point));
  });

  it('resets the whole stage to the afternoon start with both gates closed after a restart in the service shelter', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1, { rewindTo: H_B }, ...toR2] }).session;
    expect(session.clock.step).toBeGreaterThan(0);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
    for (const id of GATES) expect(session.mechanisms.colliders.some((part) => part.structureId === id)).toBe(true);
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
