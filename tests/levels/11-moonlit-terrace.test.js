import { describe, expect, it } from 'vitest';
import { VIEW } from '../../src/config.js';
import { stepSession } from '../../src/game/session.js';
import { levelRegistry } from '../../src/level/registry.js';
import { getLighting } from '../../src/time/lighting.js';
import { followTarget } from '../../src/world/camera-follow.js';
import {
  FIXED_STEP_SECONDS,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  windowTicks,
} from '../helpers/level-harness.js';
import { crossingWidth, legOf, openHours, routeOpen, variantOf, withoutPieces } from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('moonlit-terrace');
const H0 = 17;
const H_N = 18.75;
const START = { x: -9, y: -1.5 };
const Q1 = { x: 7.5, y: 25.5 };
const Q2 = { x: 22.5, y: 55.5 };
const EXIT = { x: 30, y: 86 };
const ON_A = { x: 0, y: 12 };
const BESIDE_A = { x: 4.7, y: 10 };
const TOWERS = ['tower-1', 'tower-2', 'tower-3'];
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const legs = (stage) => ({
  a: sector(legOf(stage, START, Q1), { minX: -13.5, maxX: 9.5, minY: -16.6, maxY: 32 }),
  b: sector(legOf(stage, Q1, Q2), { minX: -5.5, maxX: 24.5, minY: 6, maxY: 62 }),
  c: sector(legOf(stage, Q2, EXIT), { minX: 9.5, maxX: 36.5, minY: 36, maxY: 91 }),
});
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toQ1 = walk([
  [-6.5, 1.5],
  [0, 1.5],
  [0, 25.5],
  [Q1.x, Q1.y],
]);
const toQ2 = walk([
  [Q1.x, 29.25],
  [15, 29.25],
  [15, 55.5],
  [Q2.x, Q2.y],
]);
const toExit = walk([
  [Q2.x, 59.25],
  [30, 59.25],
  [EXIT.x, EXIT.y],
]);
const solutionAt = (hour) => [{ advanceTo: hour }, ...toQ1, ...toQ2, ...toExit];
const withoutTowers = (stage, ids) => withoutPieces(stage, `without-${ids.join('-')}`, ids);
// The north walls of the porch and both landings run 2.5 past their east faces over the next lane head, and each
// stub casts a narrow edge strip of shade down that lane: it shades the doorstep between the shelter door and the
// tower shadow. One checkpoint per strip, shaded at the target.
const STUBS = [
  ['porch-north', -5.5, { x: -4.5, y: 3 }],
  ['landing-1-north', 9.5, { x: 10.5, y: 28 }],
  ['landing-2-north', 24.5, { x: 25.5, y: 58 }],
];
// A wall with its stub turned into a shadowless collider of the same footprint: no strip, same collision.
function withoutStubShade(stage, wallId) {
  return variantOf(stage, `no-${wallId}-stub-shade`, {
    structures: stage.level.structures.flatMap((item) => {
      const stub = STUBS.find(([id]) => id === item.id && id === wallId);
      if (!stub) return [item];
      const [, edge] = stub;
      const [x0, x1] = [item.x - item.w / 2, item.x + item.w / 2];
      return [
        { ...item, x: (x0 + edge) / 2, w: edge - x0 },
        { id: `${item.id}-stub`, type: 'chasm', x: (edge + x1) / 2, y: item.y, w: x1 - edge, d: item.d },
      ];
    }),
  });
}
const isOn = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);

function walkingPoints(level) {
  const points = [level.start];
  for (const step of level.solution) if (step.walkTo) points.push({ x: step.walkTo[0], y: step.walkTo[1] });
  return points;
}
const routeLength = (points) =>
  points.slice(1).reduce((sum, point, index) => sum + Math.hypot(point.x - points[index].x, point.y - points[index].y), 0);
const routeDiameter = (points) => Math.max(...points.flatMap((a) => points.map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

describe('Stage 11: The Moonlit Terrace', () => {
  it('crosses sunset with the moon present, three towers, and no lamps or mechanisms', () => {
    const { level } = fixture();
    expect(level.time.min).toBe(H0);
    expect(level.time.min).toBeLessThan(18);
    expect(level.time.max).toBeGreaterThan(H_N + 0.25);
    expect(level.time.max).toBeLessThan(24);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.lamps ?? []).toEqual([]);
    expect(level.mechanisms ?? []).toEqual([]);
    expect(level.structures.filter((item) => item.type === 'tower').map((item) => item.id)).toEqual(TOWERS);
    expect(level.camera.mode).toBe('follow');
  });

  it('solves with one advance through sunset and then walks every leg at that clock step', () => {
    const stage = fixture();
    const steps = stage.level.solution;
    expect(steps[0]).toEqual({ advanceTo: H_N });
    expect(steps.slice(1).every((step) => Object.keys(step).join() === 'walkTo')).toBe(true);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'lampToggled'].includes(event.type))).toBe(false);
    const advanced = result.hourTrace.findIndex((hour) => Math.abs(hour - H_N) < 1e-9);
    expect(advanced).toBeGreaterThan(0);
    expect(new Set(result.hourTrace.slice(advanced)).size).toBe(1);
  });

  it('keeps exactly one directional light at every tick, switching from sun to moon in one tick', () => {
    const stage = fixture();
    let previous = null;
    for (const hour of windowTicks(stage)) {
      const { lights } = getLighting(hour, stage.world.sky);
      expect(lights.map((light) => light.kind)).toEqual([hour < 18 - 1e-9 ? 'sun' : 'moon']);
      if (previous === 'sun' && lights[0].kind === 'moon') expect(hour).toBeCloseTo(18, 9);
      previous = lights[0].kind;
    }
  });

  it('measures the three night leg bands and their shared band around the target', () => {
    const stage = fixture();
    const { a, b, c } = legs(stage);
    const bands = [a, b, c].map((leg) => openHours(leg));
    const shared = bands[0].filter((hour) => isOn(bands[1], hour) && isOn(bands[2], hour));
    for (const band of bands) expect(Math.min(...band)).toBeGreaterThan(18);
    for (const hour of [H_N - 0.25, H_N, H_N + 0.25]) expect(isOn(shared, hour), `${hour}`).toBe(true);
    for (const hour of [H_N - 0.25, H_N, H_N + 0.25]) expect(routeOpen(stage, hour), `${hour}`).toBe(true);
  }, 30000);

  it('has no complete route in daylight, including a fine sweep up to the last tick before sunset', () => {
    const stage = fixture();
    expect(openHours(stage).every((hour) => hour >= 18)).toBe(true);
    const lastDaylight = windowTicks(stage).filter((hour) => hour < 18).at(-1);
    for (const hour of [H0, 17.5, 17.9, 17.95, lastDaylight]) expect(routeOpen(stage, hour), `${hour}`).toBe(false);
    for (let hour = 18; hour < 18.3; hour += 0.01) expect(routeOpen(stage, hour), `${hour}`).toBe(false);
    for (let hour = 19.25; hour <= 19.5; hour += 0.01) expect(routeOpen(stage, hour), `${hour}`).toBe(false);
  }, 30000);

  it('never completes while holding the clock at the window start', () => {
    const { world } = fixture();
    let session = replaySolution(fixture(), { solution: [{ walkTo: [-6.5, 1.5] }] }).session;
    for (let tick = 0; tick < 1200; tick++) {
      const result = stepSession(session, idle, FIXED_STEP_SECONDS, world);
      session = result.session;
      expect(result.events.some((event) => event.type === 'completed' || event.type === 'died')).toBe(false);
    }
    expect(session.clock.step).toBe(0);
    const daylight = { ...SEARCH, hourMax: 17.75 };
    for (const leg of Object.values(legs(fixture()))) expect(searchTimeExpanded(leg, daylight).found).toBe(false);
  }, SEARCH_BUDGET_MS);

  it('finishes a forward-only time-expanded control on every leg', () => {
    for (const leg of Object.values(legs(fixture()))) {
      expect(searchTimeExpanded(leg, { ...SEARCH, forwardOnly: true }).found).toBe(true);
    }
  }, SEARCH_BUDGET_MS);

  it('lights a lane checkpoint by the sun at the start but shades it by tower 1 at night; beside the shade the moon kills', () => {
    const stage = fixture();
    const dawn = sampleWorld(stage, H0);
    expect(getLighting(H0, stage.world.sky).lights.map((light) => light.kind)).toEqual(['sun']);
    expect(dawn.isSafe(ON_A)).toBe(false);
    expect(sampleWorld(stage, H_N).isSafe(ON_A)).toBe(true);
    expect(sampleWorld(withoutTowers(stage, ['tower-1']), H_N).isSafe(ON_A)).toBe(false);
    expect(sampleWorld(stage, H_N).isSafe(BESIDE_A)).toBe(false);
    const survivor = replaySolution(stage, { solution: [{ advanceTo: H_N }, ...toQ1.slice(0, 2), { walkTo: [0, 12] }] });
    expect(survivor.died).toBe(false);
    const lethal = replaySolution(stage, {
      solution: [{ advanceTo: H_N }, ...toQ1.slice(0, 2), { walkTo: [0, 10] }, { walkTo: [BESIDE_A.x, BESIDE_A.y] }],
    });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(H_N, 9);
  });

  it('keeps the porch and both landings safe at every tick with all three towers removed', () => {
    const bare = withoutTowers(fixture(), TOWERS);
    for (const hour of windowTicks(bare)) {
      const sample = sampleWorld(bare, hour);
      for (const point of [START, Q1, Q2]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
  });

  it.each([
    ['porch', START],
    ['first landing', Q1],
    ['second landing', Q2],
  ])('survives real holds across the whole window at the %s without towers', (_name, point) => {
    const bare = variantOf(withoutTowers(fixture(), TOWERS), 'hold', { start: point });
    const result = replaySolution(bare, {
      solution: [{ advanceTo: 20 }, { rewindTo: H0 }, { advanceTo: H_N }, { rewindTo: H0 }],
    });
    expect(result.died).toBe(false);
    expect(result.events.some((event) => event.type === 'died')).toBe(false);
    expect(result.final.step).toBe(0);
  });

  it(
    'needs every tower: removing one closes its leg and the time-expanded search, even rewinding',
    () => {
      const stage = fixture();
      for (const [index, key] of ['a', 'b', 'c'].entries()) {
        const leg = legs(withoutTowers(stage, [TOWERS[index]]))[key];
        expect(openHours(leg, 0.1), TOWERS[index]).toEqual([]);
        expect(searchTimeExpanded(leg, SEARCH).found, TOWERS[index]).toBe(false);
        expect(searchTimeExpanded(legs(stage)[key], SEARCH).found, `${key} control`).toBe(true);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it.each(STUBS.map(([id, , point], index) => [id, ['a', 'b', 'c'][index], TOWERS[index], point]))(
    'needs the %s stub only at its doorstep: without its shade leg %s has no band, and its strip never replaces %s',
    (id, key, tower, point) => {
      const stage = fixture();
      // The stub's strip is real shade at the target, cast by the stub alone.
      const bare = withoutStubShade(stage, id);
      expect(sampleWorld(stage, H_N).isSafe(point)).toBe(true);
      expect(sampleWorld(bare, H_N).isSafe(point)).toBe(false);
      expect(sampleWorld(bare, H_N).colliders.length).toBe(sampleWorld(stage, H_N).colliders.length + 1);
      // Without that shade the doorstep between the shelter door and the tower shadow is lit at the frozen target
      // clock: the leg has no static band, while the other legs keep theirs.
      expect(openHours(legs(bare)[key], 0.1)).toEqual([]);
      for (const other of ['a', 'b', 'c'].filter((name) => name !== key)) {
        expect(openHours(legs(bare)[other], 0.1), other).toEqual(openHours(legs(stage)[other], 0.1));
      }
      // With the strip and without the tower, no route exists at any hour, even rewinding: the strip is no bypass.
      expect(searchTimeExpanded(legs(withoutTowers(stage, [tower]))[key], SEARCH).found).toBe(false);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps the danger and the connectivity when only the cosmetic moon phase changes', () => {
    const stage = fixture();
    const newMoon = variantOf(stage, 'new-moon', { moon: { ...stage.level.moon, phase: 0 } });
    expect(openHours(newMoon, 0.1)).toEqual(openHours(stage, 0.1));
    for (const point of [ON_A, BESIDE_A]) {
      expect(sampleWorld(newMoon, H_N).isSafe(point)).toBe(sampleWorld(stage, H_N).isSafe(point));
    }
  }, 20000);

  it.each([
    ['A', [-1, 21], [-5.5, 5.5]],
    ['B', [33, 51], [9.5, 20.5]],
    ['C', [63, 81], [24.5, 35.5]],
  ])('keeps lane %s 3 units wide, shaded, and clear at the target and its margins', (_name, span, across) => {
    for (const at of [H_N - 0.25, H_N, H_N + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), 'y', span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([H_N - 0.25, H_N + 0.25])('completes with the night target at %s', (hour) => {
    const result = replaySolution(fixture(), { solution: solutionAt(hour) });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('recovers from overshoots and early rewinds at the porch and both landings', () => {
    const stage = fixture();
    const result = replaySolution(stage, {
      solution: [
        { advanceTo: stage.window.max },
        { rewindTo: H0 },
        { advanceTo: H_N },
        ...toQ1,
        { advanceTo: stage.window.max },
        { rewindTo: H_N },
        ...toQ2,
        { rewindTo: H0 },
        { advanceTo: H_N },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('restores the same night after equal forward and backward steps, without replaying movement', () => {
    const stage = fixture();
    const direct = replaySolution(stage);
    const detour = replaySolution(stage, { solution: [{ advanceTo: 19.5 }, { rewindTo: H_N }, ...stage.level.solution.slice(1)] });
    expect(detour.completed).toBe(true);
    expect(detour.final.step).toBe(direct.final.step);
    const parked = replaySolution(stage, { solution: [{ walkTo: [-6.5, 1.5] }] }).final;
    const back = replaySolution(stage, { solution: [{ walkTo: [-6.5, 1.5] }, { advanceTo: 19.5 }, { rewindTo: H_N }] });
    expect(back.died).toBe(false);
    expect({ x: back.final.x, y: back.final.y }).toEqual({ x: parked.x, y: parked.y });
  });

  it('resets the whole stage to the daylight start after a restart on the far landing', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: [{ advanceTo: H_N }, ...toQ1, ...toQ2] }).session;
    expect(session.clock.step).toBeGreaterThan(0);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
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
