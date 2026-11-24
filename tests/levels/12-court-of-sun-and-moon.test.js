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
import { crossingWidth, isOpenAt, legOf, openHours, routeOpen, variantOf, withoutPieces } from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('court-of-sun-and-moon');
const H0 = 13.75;
const H_MAX = 20;
const H_C = 14.7;
const H_A = 16.75;
const H_N = 18.9;
const START = { x: -7.5, y: -1.5 };
const R1 = { x: 4, y: 29 };
const R2 = { x: 28.5, y: 35 };
const EXIT = { x: 48.25, y: 54.25 };
// Court C runs from R2's east doorway along the keep's 60-degree afternoon shadow.
const C_DOOR = { x: 36, y: 35.25 };
const C_AXIS = { x: Math.cos(Math.PI / 3), y: Math.sin(Math.PI / 3) };
const along = (distance) => ({ x: C_DOOR.x + distance * C_AXIS.x, y: C_DOOR.y + distance * C_AXIS.y });
const ON_A = { x: 0, y: 12 };
const ON_B = { x: 10, y: 38.5 };
const ON_C = along(15);
const TOWERS = ['tower-1', 'tower-2', 'tower-3'];
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), { minX: -12, maxX: 6.5, minY: -17.4, maxY: 35.5 }),
  b: sector(legOf(stage, R1, R2), { minX: -17.5, maxX: 36.5, minY: 24.5, maxY: 47.5 }),
  c: sector(legOf(stage, R2, EXIT), { minX: 25.5, maxX: 53, minY: 22, maxY: 59 }),
});
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toR1 = walk([
  [-5.5, 1],
  [0, 1],
  [-1.25, 27],
  [R1.x, R1.y],
]);
const toR2 = walk([
  [-1.25, 33.5],
  [-1.25, 38.5],
  [27.5, 38.5],
  [R2.x, R2.y],
]);
const toExit = walk([
  [34.5, 35.25],
  [37, 35.25],
  [EXIT.x, EXIT.y],
]);
const solutionAt = (a, n, c) => [{ advanceTo: a }, ...toR1, { advanceTo: n }, ...toR2, { rewindTo: c }, ...toExit];
const withoutTowers = (stage, ids) => withoutPieces(stage, `without-${ids.join('-')}`, ids);
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightAt = (stage, hour) => getLighting(hour, stage.world.sky).lights.map((light) => light.kind);

/** Widest band of parallel diagonal lines across court C that stays shaded and clear between two distances. */
function diagonalWidth(sample, [from, to], [low, high]) {
  let widest = 0;
  let run = 0;
  for (let offset = low; offset <= high; offset += 0.25) {
    let clear = true;
    for (let at = from; at <= to && clear; at += 0.25) {
      const point = along(at);
      clear = isOpenAt(sample, point.x - offset * C_AXIS.y, point.y + offset * C_AXIS.x);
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

describe('Stage 12: The Court of Sun and Moon', () => {
  it('crosses sunset with the moon, three static towers, and no lamps, mechanisms, or interactions', () => {
    const { level } = fixture();
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.lamps ?? []).toEqual([]);
    expect(level.mechanisms ?? []).toEqual([]);
    expect(level.structures.filter((item) => item.type === 'tower').map((item) => item.id)).toEqual(TOWERS);
    expect(level.camera.mode).toBe('follow');
  });

  it('solves by advancing at the porch, advancing through sunset at R1, and rewinding into daylight at R2', () => {
    const stage = fixture();
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([{ advanceTo: H_A }, { advanceTo: H_N }, { rewindTo: H_C }]);
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_N, H_C));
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
      expect(lightAt(stage, hour)).toEqual([hour < 18 - 1e-9 ? 'sun' : 'moon']);
      if (index > 0 && lightAt(stage, ticks[index - 1])[0] !== lightAt(stage, hour)[0]) {
        switches++;
        expect(hour).toBeCloseTo(18, 9);
      }
    }
    expect(switches).toBe(1);
    const back = replaySolution(stage, { solution: [{ advanceTo: 19 }, { rewindTo: 17 }] });
    expect(back.hourTrace.filter((hour) => Math.abs(hour - 18) < 1e-9).length).toBe(2);
  });

  it('orders the whole-window leg bands BC before BA before sunset before BN, each target ±0.25 h inside', () => {
    const { a, b, c } = legs(fixture());
    const [bandA, bandN, bandC] = [a, b, c].map((leg) => openHours(leg));
    for (const band of [bandA, bandN, bandC]) expect(contiguous(band)).toBe(true);
    expect(H0).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(18);
    expect(Math.min(...bandN)).toBeGreaterThanOrEqual(18);
    expect(Math.max(...bandN)).toBeLessThanOrEqual(H_MAX);
    for (const [band, target] of [
      [bandC, H_C],
      [bandA, H_A],
      [bandN, H_N],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
  }, 30000);

  it('has no frozen-clock route, refined at every tick around sunset and the band edges', () => {
    const stage = fixture();
    expect(openHours(stage, 0.1)).toEqual([]);
    const ticks = windowTicks(stage);
    for (const hour of ticks.filter((tick) => Math.abs(tick - 18) < 0.06 || Math.abs(tick - 15.1) < 0.06)) {
      expect(routeOpen(stage, hour), `${hour}`).toBe(false);
    }
  }, 30000);

  it('needs the rewind: a forward-only search fails while a rewinding one finishes from the real start', () => {
    const stage = fixture();
    expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true }).found).toBe(false);
    const rewinding = searchTimeExpanded(stage, SEARCH);
    expect(rewinding.found).toBe(true);
    const hours = rewinding.path.map((node) => node.hour);
    expect(hours.some((hour, index) => index > 0 && hour < hours[index - 1])).toBe(true);
    // Forward-only controls reach both recesses.
    expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true, goals: [{ ...R1, w: 1, d: 1 }] }).found).toBe(true);
    expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true, goals: [{ ...R2, w: 1, d: 1 }] }).found).toBe(true);
  }, SEARCH_BUDGET_MS);

  it('cannot finish in daylight alone or at night alone', () => {
    const stage = fixture();
    expect(searchTimeExpanded(stage, { ...SEARCH, hourMax: 18 - 1 / 60 }).found).toBe(false);
    expect(searchTimeExpanded(stage, { ...SEARCH, hourMin: 18 }).found).toBe(false);
    // The daylight-only fixture still reaches R1; the night-only one never leaves the porch's court.
    expect(searchTimeExpanded(stage, { ...SEARCH, hourMax: 18 - 1 / 60, goals: [{ ...R1, w: 1, d: 1 }] }).found).toBe(
      true,
    );
    expect(searchTimeExpanded(stage, { ...SEARCH, hourMin: 18, goals: [{ ...R1, w: 1, d: 1 }] }).found).toBe(false);
  }, SEARCH_BUDGET_MS);

  it('opens B from R1 only at night, and C from R2 only after rewinding into the earlier afternoon', () => {
    const { b, c } = legs(fixture());
    expect(routeOpen(b, H_A)).toBe(false);
    expect(routeOpen(b, H_N)).toBe(true);
    expect(searchTimeExpanded(c, { ...SEARCH, startHour: H_N, forwardOnly: true }).found).toBe(false);
    const back = searchTimeExpanded(c, { ...SEARCH, startHour: H_N });
    expect(back.found).toBe(true);
    expect(Math.min(...back.path.map((node) => node.hour))).toBeLessThan(15.25);
  }, SEARCH_BUDGET_MS);

  it('keeps the porch and both recesses safe at every tick with all three towers removed', () => {
    const bare = withoutTowers(fixture(), TOWERS);
    for (const hour of windowTicks(bare)) {
      const sample = sampleWorld(bare, hour);
      for (const point of [START, R1, R2]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
  });

  it.each([
    ['porch', START],
    ['first recess', R1],
    ['second recess', R2],
  ])('survives real holds across the whole window at the %s without towers', (_name, point) => {
    const bare = variantOf(withoutTowers(fixture(), TOWERS), 'hold', { start: point });
    const result = replaySolution(bare, {
      solution: [{ advanceTo: H_MAX }, { rewindTo: H0 }, { advanceTo: H_N }, { rewindTo: H_C }],
    });
    expect(result.died).toBe(false);
    expect(result.final.step).toBe(Math.round((H_C - H0) * 60));
  });

  it(
    'needs every tower: removing one closes its leg and the rewinding time-expanded search',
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

  it.each([
    ['A', 'sector', [1, 23], [-4, 4], H_A],
    ['B', 'lane', [0, 24], [35, 43], H_N],
  ])('keeps crossing %s 3 units wide, shaded, and clear at the target and its margins', (_name, _kind, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      const axis = _name === 'A' ? 'y' : 'x';
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps diagonal crossing C 3 units wide, shaded, and clear at the target and its margins', () => {
    for (const at of [H_C - 0.25, H_C, H_C + 0.25]) {
      expect(diagonalWidth(sampleWorld(fixture(), at), [3, 19], [-6, 6]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['R1 north doorway', 'y', [20.5, 24.2], [-4, 4], H_A],
    ['R1 south doorway', 'y', [35.8, 37.5], [-4, 6], H_N],
    ['R2 west doorway', 'x', [21, 25.2], [35, 43], H_N],
  ])('keeps a shaded 3-unit approach at the %s', (_name, axis, span, across, h) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('lights each checkpoint at the wrong hour and shades it at its own, with the real light that kills', () => {
    const stage = fixture();
    const safe = (point, hour) => sampleWorld(stage, hour).isSafe(point);
    expect([safe(ON_A, H_A), safe(ON_A, H_N), safe(ON_A, H0)]).toEqual([true, false, false]);
    expect([safe(ON_B, H_N), safe(ON_B, H_A), safe(ON_B, H_C)]).toEqual([true, false, false]);
    expect([safe(ON_C, H_C), safe(ON_C, H_N), safe(ON_C, H_A)]).toEqual([true, false, false]);
  });

  it.each([
    ['A under the moon', [{ advanceTo: H_N }, ...toR1.slice(0, 2), { walkTo: [ON_A.x, ON_A.y] }], 'moon', H_N],
    ['B in daylight', [{ advanceTo: H_A }, ...toR1, ...toR2.slice(0, 2), { walkTo: [ON_B.x, ON_B.y] }], 'sun', H_A],
    [
      'C under the moon',
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2, ...toExit.slice(0, 2), { walkTo: [ON_C.x, ON_C.y] }],
      'moon',
      H_N,
    ],
  ])('dies on %s while the right hour survives', (_name, solution, light, hour) => {
    const stage = fixture();
    const lethal = replaySolution(stage, { solution });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightAt(stage, lethal.failure.hour)).toEqual([light]);
  });

  it('survives the same checkpoints at their own hours', () => {
    const stage = fixture();
    for (const solution of [
      [{ advanceTo: H_A }, ...toR1.slice(0, 2), { walkTo: [ON_A.x, ON_A.y] }],
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2.slice(0, 2), { walkTo: [ON_B.x, ON_B.y] }],
      [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2, { rewindTo: H_C }, ...toExit.slice(0, 2), { walkTo: [ON_C.x, ON_C.y] }],
    ]) {
      expect(replaySolution(stage, { solution }).died).toBe(false);
    }
  });

  it('completes with every target moved by ±0.25 h on its own and in all eight combinations', () => {
    const cases = [];
    for (const d of [-0.25, 0.25]) cases.push([H_A + d, H_N, H_C], [H_A, H_N + d, H_C], [H_A, H_N, H_C + d]);
    for (const a of [-0.25, 0.25]) for (const n of [-0.25, 0.25]) for (const c of [-0.25, 0.25]) {
      cases.push([H_A + a, H_N + n, H_C + c]);
    }
    for (const targets of cases) {
      const result = replaySolution(fixture(), { solution: solutionAt(...targets) });
      expect(result.completed, `${targets}`).toBe(true);
      expect(result.died, `${targets}`).toBe(false);
    }
  }, 30000);

  it('keeps the danger and the connectivity when only the cosmetic moon phase changes', () => {
    const stage = fixture();
    const newMoon = variantOf(stage, 'new-moon', { moon: { ...stage.level.moon, phase: 0 } });
    const b = legs(stage).b;
    const newB = legs(newMoon).b;
    expect(openHours(newB, 0.1)).toEqual(openHours(b, 0.1));
    for (const point of [ON_A, ON_B, ON_C]) {
      expect(sampleWorld(newMoon, H_N).isSafe(point)).toBe(sampleWorld(stage, H_N).isSafe(point));
    }
  });

  it('recovers from overshoots in both directions at the porch and both recesses', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 17.75 },
        { rewindTo: H_A },
        ...toR1,
        { advanceTo: H_MAX },
        { rewindTo: H_N },
        ...toR2,
        { rewindTo: H0 },
        { advanceTo: H_C },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('restores the same light after equal forward and backward steps, without replaying movement', () => {
    const stage = fixture();
    const parked = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1] }).final;
    const back = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1, { advanceTo: 19.5 }, { rewindTo: H_A }] });
    expect(back.died).toBe(false);
    expect({ step: back.final.step, x: back.final.x, y: back.final.y }).toEqual({ step: parked.step, x: parked.x, y: parked.y });
    const there = sampleWorld(stage, H_A);
    for (const point of [ON_A, ON_B, ON_C]) expect(there.isSafe(point)).toBe(sampleWorld(fixture(), H_A).isSafe(point));
  });

  it('resets the whole stage to the afternoon start after a restart in the second recess', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: [{ advanceTo: H_A }, ...toR1, { advanceTo: H_N }, ...toR2] }).session;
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
