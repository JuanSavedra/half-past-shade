import { describe, expect, it } from 'vitest';
import { LAMP, PLAYER, VIEW } from '../../src/config.js';
import { findInteractableLamp } from '../../src/game/lamps.js';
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

const fixture = () => loadRegisteredLevel('lamplit-court');
const H0 = 17.5;
const H_MAX = 21.5;
const H_N = 18.95;
const H_F = 20.75;
const LAMP_ID = 'court-lamp';
const ON = 1;
const OFF = 0;
const START = { x: -7.5, y: 1 };
const Q1 = { x: -2.5, y: 19.5 };
const R = { x: 16, y: 49 };
const Q2 = { x: 30, y: 72 };
const EXIT = { x: 48, y: 90 };
const POST = { x: 16, y: 51.2 };
// R's roofed niche inside its walls, with its open mouth behind the pillar.
const NICHE = { minX: 4.5, maxX: 19.5, minY: 44.5, maxY: 50.5 };
// B1 just past the pillar: inside the lamp's reach and inside tower-2a's moon shadow at H_F.
const IN_POOL = { x: 13.6, y: 56 };
// B1 further down the lane: outside the lamp's reach, lit by the moon at H_N.
const ON_B1 = { x: 16, y: 64 };
const TOWERS = ['tower-1a', 'tower-1b', 'tower-2a', 'tower-2b'];
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTOR_A = { minX: -14, maxX: 21, minY: -12.8, maxY: 50 };
const SECTOR_B = { minX: 3.5, maxX: 53, minY: 34, maxY: 95 };
const legs = (stage) => ({
  a: sector(legOf(stage, START, R), SECTOR_A),
  a1: sector(legOf(stage, START, Q1), { ...SECTOR_A, maxX: 15, maxY: 24.5 }),
  a2: sector(legOf(stage, Q1, R), { ...SECTOR_A, minY: 7 }),
  b: sector(legOf(stage, R, EXIT), SECTOR_B),
  b1: sector(legOf(stage, R, Q2), { ...SECTOR_B, maxX: 45, maxY: 75.5 }),
  b2: sector(legOf(stage, Q2, EXIT), { ...SECTOR_B, minX: 7.5, minY: 55 }),
});
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toQ1 = walk([
  [-3, 0.25],
  [-0.5, 0.25],
  [7.5, 19.75],
  [4.5, 19.75],
  [Q1.x, Q1.y],
]);
const toR = walk([
  [-2.5, 22.5],
  [-2.5, 25],
  [7, 43],
  [7, 45.5],
  [16, 45.5],
  [R.x, R.y],
]);
const toQ2 = walk([
  [13.6, 49],
  [13.6, 53.2],
  [15.35, 65],
  [15.35, 67],
  [13, 69],
  [13, 73],
  [Q2.x, Q2.y],
]);
const toExit = walk([
  [42.5, 72.75],
  [48, 72.75],
  [EXIT.x, EXIT.y],
]);
const toggle = { interact: LAMP_ID };
const solutionAt = (n, f) => [{ advanceTo: n }, ...toQ1, ...toR, toggle, { advanceTo: f }, ...toQ2, ...toExit];
const withoutTowers = (stage, ids) => withoutPieces(stage, `without-${ids.join('-')}`, ids);
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightKinds = (stage, hour) => getLighting(hour, stage.world.sky).lights.map((light) => light.kind);
const hourStep = (hour) => Math.round((hour - H0) * 60);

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

describe('Stage 13: The Lamplit Court', () => {
  it('crosses sunset with the moon, one lit lamp, a taller pillar, four towers, and no mechanisms', () => {
    const { level, world } = fixture();
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(level.time.min).toBeLessThan(18);
    expect(level.time.max).toBeLessThan(24);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.mechanisms ?? []).toEqual([]);
    expect(level.lamps).toEqual([expect.objectContaining({ id: LAMP_ID, ...POST, initiallyOn: true })]);
    const pillar = level.structures.find((item) => item.id === 'lamp-pillar');
    expect(pillar.h).toBeGreaterThan(level.lamps[0].h);
    expect(Math.hypot(pillar.x - POST.x, pillar.y - POST.y)).toBeGreaterThan(LAMP.postWidth);
    expect(level.structures.filter((item) => item.type === 'tower').map((item) => item.id)).toEqual(TOWERS);
    expect(world.lamps.map((lamp) => lamp.id)).toEqual([LAMP_ID]);
    expect(level.camera.mode).toBe('follow');
  });

  it('solves by advancing into the night, turning the lamp off once at R, and advancing again', () => {
    const stage = fixture();
    expect(stage.level.solution).toEqual(solutionAt(H_N, H_F));
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'died'].includes(event.type))).toBe(false);
    const toggles = result.events.filter((event) => event.type === 'lampToggled');
    expect(toggles).toHaveLength(1);
    expect(toggles[0]).toEqual(expect.objectContaining({ lampId: LAMP_ID, on: false }));
    expect(toggles[0].hour).toBeCloseTo(H_N, 9);
    expect(result.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(H_N) }]);
    // The clock only ever moves forward.
    expect(result.hourTrace.every((hour, index) => index === 0 || hour >= result.hourTrace[index - 1])).toBe(true);
  });

  it('keeps exactly one directional light per tick and adds the lamp only while it is lit', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) {
      expect(lightKinds(stage, hour)).toEqual([hour < 18 - 1e-9 ? 'sun' : 'moon']);
    }
    const [lamp] = stage.world.lamps;
    const lit = getLighting(H_N, stage.world.sky, [{ ...lamp, active: true }]).lights.map((light) => light.kind);
    const dark = getLighting(H_N, stage.world.sky, [{ ...lamp, active: false }]).lights.map((light) => light.kind);
    expect(lit.sort()).toEqual(['lamp', 'moon']);
    expect(dark).toEqual(['moon']);
  });

  it('orders the night bands BA (lamp lit) before BB (lamp off), each target ±0.25 h inside', () => {
    const { a, b } = legs(fixture());
    const bandA = openHours(a, 0.05, ON);
    const bandB = openHours(b, 0.05, OFF);
    for (const band of [bandA, bandB]) expect(contiguous(band)).toBe(true);
    expect(Math.min(...bandA)).toBeGreaterThanOrEqual(18);
    expect(Math.max(...bandA)).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThanOrEqual(H_MAX);
    for (const [band, target] of [
      [bandA, H_N],
      [bandB, H_F],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
    // Turning the lamp off never opens A at another hour, and B stays moonlit at the approach hour.
    expect(routeOpen(b, H_N, OFF)).toBe(false);
  }, 30000);

  it('locks the exit side at every hour while the lamp stays lit', () => {
    const { b, b1 } = legs(fixture());
    expect(openHours(b, 0.1, ON)).toEqual([]);
    expect(searchTimeExpanded(b1, { ...SEARCH, startHour: H_N, lampMask: ON }).found).toBe(false);
    expect(searchTimeExpanded(b1, { ...SEARCH, startHour: H_N, lampMask: OFF }).found).toBe(true);
  }, SEARCH_BUDGET_MS);

  it('has no frozen-clock route at any sampled hour with the lamp lit or off', () => {
    const stage = fixture();
    expect(openHours(stage, 0.1, ON)).toEqual([]);
    expect(openHours(stage, 0.1, OFF)).toEqual([]);
  }, 30000);

  it('needs the toggle: forward-only with toggles finishes, a lamp held lit never does even rewinding', () => {
    const stage = fixture();
    const forward = searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true, toggleLamps: true });
    expect(forward.found).toBe(true);
    const masks = forward.path.map((node) => node.lampMask);
    expect(masks[0]).toBe(ON);
    expect(masks.at(-1)).toBe(OFF);
    expect(searchTimeExpanded(stage, { ...SEARCH, lampMask: ON }).found).toBe(false);
    // Positive control: R is reachable with the lamp still lit, but never in daylight, even with toggles.
    const { a } = legs(stage);
    expect(searchTimeExpanded(a, { ...SEARCH, forwardOnly: true }).found).toBe(true);
    const daylight = { ...SEARCH, hourMax: 18 - 1 / 60, forwardOnly: true, toggleLamps: true };
    expect(searchTimeExpanded(a, daylight).found).toBe(false);
  }, SEARCH_BUDGET_MS);

  it('puts every safe, clear interaction point inside R, out of reach from the porch and the landings', () => {
    const stage = fixture();
    const reachable = [];
    for (const hour of [H0, 18, H_N, H_F, H_MAX]) {
      const sample = sampleWorld(stage, hour, ON);
      for (let x = POST.x - LAMP.interactRadius; x <= POST.x + LAMP.interactRadius; x += 0.25) {
        for (let y = POST.y - LAMP.interactRadius; y <= POST.y + LAMP.interactRadius; y += 0.25) {
          if (findInteractableLamp(stage.world.lamps, { x, y })?.id !== LAMP_ID || !isOpenAt(sample, x, y)) continue;
          reachable.push({ x, y });
          expect(x >= NICHE.minX && x <= NICHE.maxX && y >= NICHE.minY && y <= NICHE.maxY, `${x},${y}@${hour}`).toBe(true);
        }
      }
    }
    // A comfortable standing zone, not one exact coordinate.
    const xs = reachable.map((point) => point.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThanOrEqual(2);
    expect(findInteractableLamp(stage.world.lamps, R)?.id).toBe(LAMP_ID);
    for (const point of [START, Q1, Q2, EXIT]) {
      expect(Math.hypot(point.x - POST.x, point.y - POST.y)).toBeGreaterThan(stage.level.lamps[0].radius);
      expect(findInteractableLamp(stage.world.lamps, point)).toBe(null);
    }
  });

  it('keeps S, Q1, R, and Q2 safe at every tick in both lamp states, even without the four towers', () => {
    const stage = fixture();
    const bare = withoutTowers(stage, TOWERS);
    for (const variant of [stage, bare]) {
      for (const hour of windowTicks(variant)) {
        for (const mask of [ON, OFF]) {
          const sample = sampleWorld(variant, hour, mask);
          for (const point of [START, Q1, R, Q2]) expect(sample.isSafe(point), `${hour}/${mask}`).toBe(true);
        }
      }
    }
  });

  it('shields R from the lit lamp only with the pillar, while the moon still cannot reach it', () => {
    const noPillar = withoutPieces(fixture(), 'without-pillar', ['lamp-pillar']);
    for (const hour of [H0, H_N, H_F]) {
      expect(sampleWorld(noPillar, hour, ON).isSafe(R), `${hour}`).toBe(false);
      expect(sampleWorld(noPillar, hour, OFF).isSafe(R), `${hour}`).toBe(true);
    }
    const lethal = replaySolution(noPillar, { solution: [{ advanceTo: H_N }, ...toQ1, ...toR] });
    expect(lethal.died).toBe(true);
  });

  it.each([
    ['R with the lamp lit', [{ advanceTo: H_N }, ...toQ1, ...toR, { advanceTo: H_MAX }, { rewindTo: H0 }]],
    ['R with the lamp off', [{ advanceTo: H_N }, ...toQ1, ...toR, toggle, { advanceTo: H_MAX }, { rewindTo: H_N }]],
  ])('survives real holds across the window at %s', (_name, solution) => {
    const result = replaySolution(fixture(), { solution });
    expect(result.died).toBe(false);
    expect(result.final.step).toBe(hourStep(solution.at(-1).rewindTo));
  });

  it('separates the two sources: the pool kills under the moon shadow, the moon kills past the pool', () => {
    const stage = fixture();
    const [lamp] = stage.level.lamps;
    expect(Math.hypot(IN_POOL.x - POST.x, IN_POOL.y - POST.y)).toBeLessThan(lamp.radius);
    expect(sampleWorld(stage, H_F, ON).isSafe(IN_POOL)).toBe(false);
    expect(sampleWorld(stage, H_F, OFF).isSafe(IN_POOL)).toBe(true);
    // The moon shadow there belongs to tower-2a.
    expect(sampleWorld(withoutTowers(stage, ['tower-2a']), H_F, OFF).isSafe(IN_POOL)).toBe(false);
    // Right after the toggle at H_N the lane past the pool is still moonlit.
    expect(Math.hypot(ON_B1.x - POST.x, ON_B1.y - POST.y)).toBeGreaterThan(lamp.radius);
    expect(sampleWorld(stage, H_N, OFF).isSafe(ON_B1)).toBe(false);
    expect(sampleWorld(stage, H_F, OFF).isSafe(ON_B1)).toBe(true);
  });

  it.each([
    ['the lit pool at the exit hour', [{ advanceTo: H_N }, ...toQ1, ...toR, { advanceTo: H_F }, ...toQ2.slice(0, 2)]],
    ['the moonlit lane right after the toggle', [{ advanceTo: H_N }, ...toQ1, ...toR, toggle, ...toQ2.slice(0, 3)]],
  ])('dies in %s', (_name, solution) => {
    const result = replaySolution(fixture(), { solution });
    expect(result.died).toBe(true);
  });

  it(
    'needs each caster group and each tower for its own subsection at the targets and margins',
    () => {
      const stage = fixture();
      const groups = [
        [['tower-1a', 'tower-1b'], 'a', ON],
        [['tower-2a', 'tower-2b'], 'b', OFF],
      ];
      for (const [ids, key, mask] of groups) {
        const leg = legs(withoutTowers(stage, ids))[key];
        expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: mask }).found, ids.join()).toBe(false);
      }
      for (const [id, key, mask, target] of [
        ['tower-1a', 'a1', ON, H_N],
        ['tower-1b', 'a2', ON, H_N],
        ['tower-2a', 'b1', OFF, H_F],
        ['tower-2b', 'b2', OFF, H_F],
      ]) {
        const leg = legs(withoutTowers(stage, [id]))[key];
        const control = legs(stage)[key];
        for (const hour of [target - 0.25, target, target + 0.25]) {
          expect(routeOpen(leg, hour, mask), `${id}@${hour}`).toBe(false);
          expect(routeOpen(control, hour, mask), `${key} control @${hour}`).toBe(true);
        }
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('closes each subsection at the other target hour', () => {
    const { a1, a2, b1, b2 } = legs(fixture());
    for (const leg of [a1, a2]) expect([routeOpen(leg, H_N, ON), routeOpen(leg, H_F, OFF)]).toEqual([true, false]);
    for (const leg of [b1, b2]) expect([routeOpen(leg, H_F, OFF), routeOpen(leg, H_N, ON)]).toEqual([true, false]);
    expect(routeOpen(b1, H_N, OFF)).toBe(false);
  });

  it.each([
    ['A1', { x: 0.5, y: 2.5 }, { x: 6.5, y: 15.5 }, H_N, ON],
    ['A2', { x: -1.5, y: 27 }, { x: 6.5, y: 42 }, H_N, ON],
  ])('keeps diagonal crossing %s 3 units wide, shaded, and clear at the target and its margins', (_n, a, b, h, mask) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(segmentWidth(sampleWorld(fixture(), at, mask), a, b, [-5, 5]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    ['B1', 'y', [53, 65], [12, 20], H_F, OFF],
    ['B2', 'y', [66.5, 85.5], [44, 52], H_F, OFF],
    ['the Q1 east door approach', 'x', [6.8, 10], [16, 22], H_N, ON],
    ['the R north door approach', 'y', [38, 43.2], [3, 12], H_N, ON],
    ['the Q2 north door approach', 'y', [58, 65.2], [12, 20], H_F, OFF],
    ['the Q2 east door approach', 'x', [44.8, 48], [66, 76], H_F, OFF],
  ])('keeps %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h, mask) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at, mask), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes with each target moved by ±0.25 h, in all four combinations, and with a later toggle', () => {
    const cases = [];
    for (const d of [-0.25, 0.25]) cases.push([H_N + d, H_F], [H_N, H_F + d]);
    for (const n of [-0.25, 0.25]) for (const f of [-0.25, 0.25]) cases.push([H_N + n, H_F + f]);
    for (const targets of cases) {
      const result = replaySolution(fixture(), { solution: solutionAt(...targets) });
      expect(result.completed, `${targets}`).toBe(true);
      expect(result.died, `${targets}`).toBe(false);
    }
    const later = replaySolution(fixture(), {
      solution: [{ advanceTo: H_N }, ...toQ1, ...toR, { advanceTo: 20.25 }, toggle, { advanceTo: H_F }, ...toQ2, ...toExit],
    });
    expect(later.completed).toBe(true);
    expect(later.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(20.25) }]);
  });

  it('keeps the toggle when rewinding exactly to its step and drops it one step earlier, without replaying it', () => {
    const stage = fixture();
    const base = [{ advanceTo: H_N }, ...toQ1, ...toR, toggle, { advanceTo: H_F }];
    const step = hourStep(H_N);
    const exact = replaySolution(stage, { solution: [...base, { rewindTo: H_N }] });
    expect(exact.died).toBe(false);
    expect(exact.final.step).toBe(step);
    expect(exact.final.lampLog).toEqual([{ lampId: LAMP_ID, step }]);
    expect(exact.session.lamps[0].active).toBe(false);
    const before = replaySolution(stage, { solution: [...base, { rewindTo: H_N - 1 / 60 }] });
    expect(before.died).toBe(false);
    expect(before.final.step).toBe(step - 1);
    expect(before.final.lampLog).toEqual([]);
    expect(before.session.lamps[0].active).toBe(true);
    const again = replaySolution(stage, { solution: [...base, { rewindTo: H_N - 1 / 60 }, { advanceTo: H_F }] });
    expect(again.final.lampLog).toEqual([]);
    expect(again.session.lamps[0].active).toBe(true);
    expect(again.events.filter((event) => event.type === 'lampToggled')).toHaveLength(1);
  });

  it('recovers at R by rewinding before the toggle, staying shielded, and turning the lamp off again', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 19.5 },
        { rewindTo: H_N },
        ...toQ1,
        ...toR,
        toggle,
        { rewindTo: H_N - 0.5 },
        { advanceTo: 19.5 },
        toggle,
        { advanceTo: H_MAX },
        { rewindTo: H_F },
        ...toQ2,
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(19.5) }]);
  });

  it('resets the whole stage, its lamp log, and its lamp after a restart past the toggle', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: [{ advanceTo: H_N }, ...toQ1, ...toR, toggle, { advanceTo: H_F }] })
      .session;
    expect(session.lampLog).toHaveLength(1);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps[0].active).toBe(true);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
  });

  it('ignores the interact press at the start, out of reach and with the clock still', () => {
    const stage = fixture();
    const { session, events } = stepSession(
      replaySolution(stage, { solution: [] }).session,
      { ...idle, interact: true },
      FIXED_STEP_SECONDS,
      stage.world,
    );
    expect(events.some((event) => event.type === 'lampToggled')).toBe(false);
    expect(session.lampLog).toEqual([]);
    expect(PLAYER.radius).toBeLessThan(LAMP.interactRadius);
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
