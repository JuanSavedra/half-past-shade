import { describe, expect, it } from 'vitest';
import { LAMP, VIEW } from '../../src/config.js';
import { findInteractableLamp } from '../../src/game/lamps.js';
import { stepSession } from '../../src/game/session.js';
import { levelRegistry } from '../../src/level/registry.js';
import { awningExtent } from '../../src/mechanisms/awning.js';
import { gatePushProbes, isGateOpen } from '../../src/mechanisms/gate.js';
import { isShutterClosed } from '../../src/mechanisms/shutter.js';
import { windmillBladeAnglesDegrees } from '../../src/mechanisms/windmill.js';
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
  withoutPieces,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('upper-service-rooms');
const H0 = 13.5;
const H_MAX = 22.75;
const H_A = 14.25;
const H_B = 15.5;
const H_C = 19.5;
const H_D = 21.5;
const ON = 1;
const OFF = 0;
const LAMP_ID = 'gallery-lamp';
const LANDING_MILL = 'landing-mill';
const AWNING = 'linen-awning';
const SHUTTER = 'service-shutter';
const GATE = 'service-gate';
const MILL = 'mill';
const WINDOW = 'service-window';
const PILLAR = 'switch-pillar';
const BAR_ROLES = ['gate-bar', 'gate-rail'];
const START = { x: -4, y: -2.25 };
const R1 = { x: 17, y: -3 };
// R2 is the switch nook: shielded from the lamp by the pillar and within reach of its post.
const R2 = { x: 44.8, y: 2 };
const R3 = { x: 70, y: 2.5 };
const EXIT = { x: 88.5, y: 1 };
// The covered exit's back corner, away from its west doorway.
const E_INSIDE = { x: 91.5, y: -2 };
const POST = { x: 47, y: 2 };
// The roofed landing just west of the gate.
const LANDING = { x: 65.5, y: -1.5 };
// Required checkpoints on each crossing, lit outside its own condition.
// The landing's checkpoints: the mill's buck and post shade sweep over each of them at some hours, never over all.
const ON_A = [
  { x: 1, y: 0.5 },
  { x: 3, y: 0.5 },
  { x: 7, y: 0.5 },
  { x: 10, y: 0.5 },
  { x: 12, y: 0.5 },
];
const ON_B = { x: 29, y: 0 };
const IN_POOL = { x: 50, y: -1.5 };
const IN_BEAM = { x: 57.5, y: -3.2 };
const ON_D = { x: 80.3, y: -0.26 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 30000;
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, interact: false, restart: false };

// Each leg is measured inside its own sector so the sweeps and searches stay small.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const SECTORS = {
  a: { minX: -8.5, maxX: 21.5, minY: -5, maxY: 5 },
  b: { minX: 12.5, maxX: 49.5, minY: -5, maxY: 8 },
  c: { minX: 36.5, maxX: 76, minY: -5, maxY: 4.5 },
  d: { minX: 67, maxX: 94, minY: -5, maxY: 6 },
};
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), SECTORS.a),
  b: sector(legOf(stage, R1, R2), SECTORS.b),
  c: sector(legOf(stage, R2, R3), SECTORS.c),
  d: sector(legOf(stage, R3, EXIT), SECTORS.d),
});
/**
 * Hours on the 0.05 h grid with a static route through a leg: the whole window is swept every 0.1 h, and every
 * 0.05 h step within 0.2 h of an open sample is measured too.
 */
function legHours(leg, mask) {
  const grid = (step) => {
    const hours = [];
    for (let index = 0; ; index++) {
      const hour = Number((leg.window.min + index * step).toFixed(3));
      if (hour > leg.window.max) return hours;
      hours.push(hour);
    }
  };
  const isOpen = (hour) => routeOpen(leg, hour, mask);
  const coarse = grid(0.1).filter(isOpen);
  return grid(0.05).filter((hour) =>
    coarse.some((open) => Math.abs(open - hour) < 1e-9) ? true : coarse.some((open) => Math.abs(open - hour) < 0.2 + 1e-9) && isOpen(hour),
  );
}
let measured = null;
/** Whole-window bands of the four legs (C with the lamp off, the others as they are met), measured once. */
const bands = () => {
  if (!measured) {
    const { a, b, c, d } = legs(fixture());
    measured = { a: legHours(a, ON), b: legHours(b, ON), c: legHours(c, OFF), d: legHours(d, ON) };
  }
  return measured;
};
const walk = (points) => points.map((point) => ({ walkTo: point }));
const toR1 = walk([
  [-1, 0.5],
  [14.5, 0.5],
  [R1.x, R1.y],
]);
const toR2 = walk([
  [19.5, 0],
  [38.5, 0],
  [R2.x, R2.y],
]);
const toGate = walk([
  [44.8, -1.5],
  [65.5, -1.5],
]);
const toR3 = [
  ...walk([
    [44.8, -1.5],
    [68.5, -1.5],
    [70, -1.5],
  ]),
  { walkTo: [R3.x, R3.y] },
];
// The mill court lane runs across the moon's light at hD, from the watch room's east door to the covered exit.
const LANE_FROM = { x: 76.5, y: -1.3 };
const LANE_TO = { x: 84.01, y: 1.47 };
const toExit = walk([
  [74, -1.3],
  [LANE_FROM.x, LANE_FROM.y],
  [LANE_TO.x, LANE_TO.y],
  [84.25, 1],
  [EXIT.x, EXIT.y],
]);
const toggle = { interact: LAMP_ID };
const solutionAt = (a, b, c, d) => [
  { advanceTo: a },
  ...toR1,
  { advanceTo: b },
  ...toR2,
  { advanceTo: c },
  toggle,
  ...toR3,
  { advanceTo: d },
  ...toExit,
];
const toShelter2 = [{ advanceTo: H_A }, ...toR1, { advanceTo: H_B }, ...toR2];
const toShelter3 = [...toShelter2, { advanceTo: H_C }, toggle, ...toR3];
const spec = (stage, id) => stage.level.mechanisms.find((item) => item.id === id);
// One rotor without its hub and sails: plain blocks keep that mill's collider and shade (a raised buck floats on its
// post).
function withoutSails(stage, id) {
  const { x, y, w, d, h, z0, post } = spec(stage, id).body;
  const pieces = post
    ? [
        { id: `${id}-buck`, type: 'block', x, y, w, d, z0, h },
        { id: `${id}-post`, type: 'block', x, y, w: post, d: post, h: z0 },
      ]
    : [{ id: `${id}-body`, type: 'block', x, y, w, d, h }];
  return variantOf(stage, `no-sails-${id}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== id),
    structures: [...stage.level.structures, ...pieces],
  });
}
// Permanent geometry only: no sails or fabric, and the shutter forced open; callers exclude bar shade.
let bareFixture = null;
/** Shared so every per-tick check on permanent geometry reuses the same sample cache. */
const bare = () =>
  (bareFixture ??= withoutSails(withoutSails(withoutMechanisms(fixture(), 'bare', [AWNING, SHUTTER]), LANDING_MILL), MILL));
/** Each sail's angle from the nearest horizontal, in degrees. */
const offFlat = (stage, id, hour) =>
  windmillBladeAnglesDegrees(spec(stage, id), hour).map((angle) => Math.min(angle % 90, 90 - (angle % 90)));
// A plain opaque block on the window wall's footprint: a valid closure control without a shutter schedule.
function withSolidWall(stage) {
  const wall = stage.level.structures.find((item) => item.id === WINDOW);
  return variantOf(stage, 'solid-window', {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== SHUTTER),
    structures: stage.level.structures.map((item) =>
      item.id === WINDOW ? { id: WINDOW, type: 'block', x: wall.x, y: wall.y, w: wall.w, d: wall.d, h: wall.h } : item,
    ),
  });
}
const has = (band, hour) => band.some((value) => Math.abs(value - hour) < 1e-6);
const contiguous = (band, step = 0.05) => band.every((hour, index) => index === 0 || hour - band[index - 1] < step * 1.5);
const lightKinds = (stage, hour, mask = OFF) =>
  getLighting(hour, stage.world.sky, mask ? stage.world.lamps.map((lamp) => ({ ...lamp, active: true })) : []).lights.map(
    (light) => light.kind,
  );
const closedAt = (stage, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === GATE);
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

describe('Stage 17: The Upper Service Rooms', () => {
  it('has exactly one gate, awning, window shutter, and initially lit lamp, and two windmills, in four sectors', () => {
    const { level } = fixture();
    expect(level.time).toEqual({ min: H0, max: H_MAX });
    expect(12 <= H0 && H0 < 18 && 18 < H_MAX && H_MAX < 24).toBe(true);
    expect(level.moon).toEqual(expect.objectContaining({ phase: 0.5 }));
    expect(level.mechanisms.map((item) => [item.id, item.type])).toEqual([
      [LANDING_MILL, 'windmill'],
      [AWNING, 'awning'],
      [SHUTTER, 'shutter'],
      [GATE, 'gate'],
      [MILL, 'windmill'],
    ]);
    // No clock hand (user decision, November 26, 2026): each mill's body carries its hub, and the fabric has no posts.
    expect(level.mechanisms.some((item) => item.type === 'clock-hand')).toBe(false);
    for (const id of [LANDING_MILL, MILL]) expect(spec(fixture(), id).body.h).toBeGreaterThan(spec(fixture(), id).hub.z);
    // The landing mill is a post mill: its sails turn just south of the buck's face, and the buck rides on its post.
    const landing = spec(fixture(), LANDING_MILL);
    expect(landing.axisDegrees).toBe(90);
    expect(Math.min(landing.body.w, landing.body.d)).toBeGreaterThanOrEqual(2.5);
    expect(landing.body.z0 < landing.hub.z && landing.hub.z < landing.body.h).toBe(true);
    expect(landing.hub.y - (landing.body.y + landing.body.d / 2)).toBeCloseTo(0.2, 9);
    expect(spec(fixture(), AWNING).posts).toBe('none');
    // One axis-aligned, unrotated window wall with exactly one opening, closed by the only shutter.
    const windows = level.structures.filter((item) => item.type === 'window-wall');
    expect(windows.map((item) => item.id)).toEqual([WINDOW]);
    expect(windows[0].openings).toHaveLength(1);
    expect(windows[0].rotationDegrees ?? 0).toBe(0);
    expect(spec(fixture(), SHUTTER)).toEqual(expect.objectContaining({ wallId: WINDOW, opening: 0 }));
    // The gate spans a doorway in a north-south partition, crossed along +x and pushing back to -x.
    expect(spec(fixture(), GATE).d).toBeGreaterThan(spec(fixture(), GATE).w);
    expect(spec(fixture(), GATE).pushTo).toBe('-x');
    // One lamp, lit at the start, and a separate pillar taller than the lamp.
    expect(level.lamps).toEqual([expect.objectContaining({ id: LAMP_ID, initiallyOn: true })]);
    const pillar = level.structures.find((item) => item.id === PILLAR);
    expect(pillar.h).toBeGreaterThan(level.lamps[0].h);
    expect(level.camera.mode).toBe('follow');
    // A preparation stage: no ending data, reunion, or immunity.
    expect(level.ending).toBeUndefined();
    expect(level.rules).toEqual({ lethalLight: true });
  });

  it('solves with four forward clock changes and one lamp-off toggle after the third, and nothing else', () => {
    const stage = fixture();
    expect(stage.level.solution).toEqual(solutionAt(H_A, H_B, H_C, H_D));
    const clock = stage.level.solution.filter((step) => !step.walkTo);
    expect(clock).toEqual([{ advanceTo: H_A }, { advanceTo: H_B }, { advanceTo: H_C }, toggle, { advanceTo: H_D }]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => ['pushed', 'reset', 'died'].includes(event.type))).toBe(false);
    const toggles = result.events.filter((event) => event.type === 'lampToggled');
    expect(toggles).toEqual([expect.objectContaining({ lampId: LAMP_ID, on: false })]);
    expect(toggles[0].hour).toBeCloseTo(H_C, 9);
    expect(result.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(H_C) }]);
  });

  it('keeps exactly one celestial light at every tick, switching once at 18:00, plus the lamp only while lit', () => {
    const stage = fixture();
    let switches = 0;
    let previous = null;
    for (const hour of windowTicks(stage)) {
      const kind = hour < 18 - 1e-9 ? 'sun' : 'moon';
      expect(lightKinds(stage, hour)).toEqual([kind]);
      if (previous && previous !== kind) {
        switches++;
        expect(hour).toBeCloseTo(18, 9);
      }
      previous = kind;
    }
    expect(switches).toBe(1);
    expect(lightKinds(stage, H_C, ON)).toEqual(['moon', 'lamp']);
    for (const [target, kind] of [
      [H_A, 'sun'],
      [H_B, 'sun'],
      [H_C, 'moon'],
      [H_D, 'moon'],
    ]) {
      for (const at of [target - 0.25, target + 0.25]) expect(lightKinds(stage, at)).toEqual([kind]);
    }
  });

  it('starts closed, retracted, open, and lit, and schedules the gate and shutter as overlapping intervals', () => {
    const stage = fixture();
    const [awning, shutter, gate] = [AWNING, SHUTTER, GATE].map((id) => spec(stage, id));
    expect([isGateOpen(gate, H0), awningExtent(awning, H0), isShutterClosed(shutter, H0)]).toEqual([false, 0, false]);
    // The fabric hangs only in the afternoon, after the landing leg, with hB's margins inside its full plateau.
    const plateau = [awning.openFrom + awning.transitionHours, awning.openTo - awning.transitionHours];
    expect(plateau[0] <= H_B - 0.25 && H_B + 0.25 <= plateau[1] && awning.openTo < 18).toBe(true);
    expect(awning.openFrom).toBeGreaterThan(Math.max(...bands().a));
    // G1 opens only at night, before J1 closes, and closes again while J1 is still closed.
    expect(18 < gate.openFrom && gate.openFrom < shutter.closeFrom && shutter.closeFrom < H_C - 0.25).toBe(true);
    expect(H_C + 0.25 < gate.openTo && gate.openTo < shutter.closeTo && shutter.closeTo < Math.min(...bands().d)).toBe(true);
    for (const hour of [H_C - 0.25, H_C, H_C + 0.25]) {
      expect([isShutterClosed(shutter, hour), isGateOpen(gate, hour)], `${hour}`).toEqual([true, true]);
    }
  });

  it('orders the whole-window bands BA before BB before sunset before BC before BD, each target ±0.25 h inside', () => {
    const { a: bandA, b: bandB, c: bandC, d: bandD } = bands();
    for (const band of [bandA, bandB, bandC, bandD]) expect(contiguous(band) && band.length > 0).toBe(true);
    expect(H0).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(18);
    expect(18).toBeLessThan(Math.min(...bandC));
    expect(Math.max(...bandC)).toBeLessThan(Math.min(...bandD));
    expect(Math.max(...bandD)).toBeLessThan(H_MAX);
    for (const [band, target] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
    ]) {
      for (const hour of [target - 0.25, target, target + 0.25]) expect(has(band, hour), `${target}@${hour}`).toBe(true);
    }
    // C opens only inside the shutter closure and the gate opening, and never while the lamp is lit.
    const stage = fixture();
    for (const hour of bandC) {
      expect(isShutterClosed(spec(stage, SHUTTER), hour) && isGateOpen(spec(stage, GATE), hour), `${hour}`).toBe(true);
    }
    expect(legHours(legs(stage).c, ON)).toEqual([]);
  });

  it('has no frozen-clock route at any sampled hour with the lamp lit or off', () => {
    const stage = fixture();
    expect(openHours(stage, 0.1, ON)).toEqual([]);
    expect(openHours(stage, 0.1, OFF)).toEqual([]);
  });

  it(
    'finds a forward-only route through the four sectors in order, toggling the lamp in the gallery',
    () => {
      const { a, b, c, d } = legs(fixture());
      const landing = searchTimeExpanded(a, { ...SEARCH, forwardOnly: true, hourMax: 15 });
      expect(landing.found).toBe(true);
      const linen = searchTimeExpanded(b, { ...SEARCH, startHour: landing.path.at(-1).hour, forwardOnly: true, hourMax: 17 });
      expect(linen.found).toBe(true);
      expect(linen.path.at(-1).hour).toBeLessThan(18);
      const gallery = searchTimeExpanded(c, {
        ...SEARCH,
        startHour: linen.path.at(-1).hour,
        forwardOnly: true,
        toggleLamps: true,
        hourMax: 20.5,
      });
      expect(gallery.found).toBe(true);
      expect([gallery.path[0].lampMask, gallery.path.at(-1).lampMask]).toEqual([ON, OFF]);
      expect(gallery.path.at(-1).hour).toBeGreaterThan(18);
      const court = searchTimeExpanded(d, { ...SEARCH, startHour: gallery.path.at(-1).hour, forwardOnly: true });
      expect(court.found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'cannot finish in daylight: the gallery and the court stay closed before sunset even with toggles',
    () => {
      const { c, d } = legs(fixture());
      const day = { ...SEARCH, hourMax: 18 - 1 / 60, forwardOnly: true, toggleLamps: true };
      expect(searchTimeExpanded(c, day).found).toBe(false);
      expect(searchTimeExpanded(d, { ...SEARCH, hourMax: 18 - 1 / 60 }).found).toBe(false);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs the lamp off: held lit, the gallery never opens even rewinding, while the off control does',
    () => {
      const { c } = legs(fixture());
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: ON, hourMin: 18 }).found).toBe(false);
      expect(searchTimeExpanded(c, { ...SEARCH, lampMask: OFF, hourMin: 18 }).found).toBe(true);
      const held = replaySolution(variantOf(fixture(), 'from', { start: R2 }), { solution: [{ advanceTo: H_C }, ...toR3] });
      expect(held.died).toBe(true);
      expect(held.failure.hour).toBeCloseTo(H_C, 9);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps S, R1, R2, R3, and E safe at every tick without crossing occluders, with the shutter open', () => {
    // A lit lamp only adds light, so safety with it lit covers both lamp states.
    const stage = bare();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, ON, { excludeRoles: BAR_ROLES });
      for (const point of [START, R1, R2, LANDING, R3, E_INSIDE]) {
        expect(sample.isSafe(point), `${point.x},${point.y}@${hour}`).toBe(true);
      }
    }
  });

  it.each([
    ['porch', START],
    ['lodge', R1],
    ['switch nook', R2],
    ['watch room', R3],
    ['covered exit', E_INSIDE],
  ])('survives a real hold through the whole window at the %s with the lamp lit', (_name, point) => {
    const result = replaySolution(variantOf(bare(), 'hold', { start: point }), { solution: [{ advanceTo: H_MAX }] });
    expect(result.died).toBe(false);
    expect(result.session.lamps[0].active).toBe(true);
  });

  it('survives a real hold at the switch nook after turning the lamp off', () => {
    const result = replaySolution(variantOf(bare(), 'hold', { start: R2 }), {
      solution: [{ advanceTo: H_C }, toggle, { advanceTo: H_MAX }, { rewindTo: H_C }],
    });
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(H_C) }]);
  });

  it('puts every safe, clear interaction point in the pillar shadow, where the lamp would otherwise kill', () => {
    const stage = fixture();
    const noPillar = withoutPieces(stage, 'without-pillar', [PILLAR]);
    const reachable = [];
    for (const hour of [H0, H_B, 18, H_C, H_MAX]) {
      const sample = sampleWorld(stage, hour, ON);
      const exposed = sampleWorld(noPillar, hour, ON);
      for (let x = POST.x - LAMP.interactRadius; x <= POST.x + LAMP.interactRadius; x += 0.25) {
        for (let y = POST.y - LAMP.interactRadius; y <= POST.y + LAMP.interactRadius; y += 0.25) {
          if (findInteractableLamp(stage.world.lamps, { x, y })?.id !== LAMP_ID || !isOpenAt(sample, x, y)) continue;
          reachable.push({ x, y });
          expect(exposed.isSafe({ x, y }), `${x},${y}@${hour}`).toBe(false);
        }
      }
    }
    // A comfortable standing zone, not one exact coordinate.
    const ys = reachable.map((point) => point.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(2);
    expect(findInteractableLamp(stage.world.lamps, R2)?.id).toBe(LAMP_ID);
    for (const point of [START, R1, R3, EXIT, E_INSIDE]) expect(findInteractableLamp(stage.world.lamps, point)).toBe(null);
  });

  it('shields the switch nook from the lit lamp only with the pillar, with a lamp-off survival control', () => {
    const noPillar = withoutPieces(fixture(), 'without-pillar', [PILLAR]);
    for (const hour of [H_B, H_C]) {
      expect(sampleWorld(noPillar, hour, ON).isSafe(R2), `${hour}`).toBe(false);
      expect(sampleWorld(noPillar, hour, OFF).isSafe(R2), `${hour}`).toBe(true);
    }
    expect(replaySolution(noPillar, { solution: toShelter2 }).died).toBe(true);
    const off = variantOf(noPillar, 'pillar-lamp-off', {
      lamps: fixture().level.lamps.map((lamp) => ({ ...lamp, initiallyOn: false })),
    });
    expect(replaySolution(off, { solution: toShelter2 }).died).toBe(false);
  });

  it('keeps R3 and the rest of the route outside the lamp disk, where a later prune is safe', () => {
    const stage = fixture();
    const radius = stage.level.lamps[0].radius;
    const after = [R3, ...toExit.map(({ walkTo: [x, y] }) => ({ x, y }))];
    for (const point of after) expect(Math.hypot(point.x - POST.x, point.y - POST.y)).toBeGreaterThan(radius + 1);
    // Rewinding at R3 to before the toggle relights the lamp behind the creature, and the route still finishes.
    const pruned = replaySolution(stage, {
      solution: [...toShelter3, { rewindTo: H_C - 0.5 }, { advanceTo: H_D }, ...toExit],
    });
    expect(pruned.completed).toBe(true);
    expect(pruned.died).toBe(false);
    expect(pruned.final.lampLog).toEqual([]);
    expect(pruned.session.lamps[0].active).toBe(true);
    // The exposed control: the same prune while standing in the pool kills under the relit lamp.
    const exposed = replaySolution(stage, {
      solution: [...toShelter2, { advanceTo: H_C }, toggle, { walkTo: [IN_POOL.x, IN_POOL.y] }, { rewindTo: H_C - 0.5 }],
    });
    expect(exposed.died).toBe(true);
    expect(exposed.failure.hour).toBeCloseTo(H_C - 1 / 60, 9);
  });

  it('keeps the toggle when rewinding exactly to its step and drops it one step earlier, without replaying it', () => {
    const stage = fixture();
    const base = [...toShelter2, { advanceTo: H_C }, toggle, { advanceTo: 20 }];
    const step = hourStep(H_C);
    const exact = replaySolution(stage, { solution: [...base, { rewindTo: H_C }] });
    expect(exact.died).toBe(false);
    expect(exact.final.lampLog).toEqual([{ lampId: LAMP_ID, step }]);
    expect(exact.session.lamps[0].active).toBe(false);
    const before = replaySolution(stage, { solution: [...base, { rewindTo: H_C - 1 / 60 }] });
    expect(before.died).toBe(false);
    expect(before.final.lampLog).toEqual([]);
    expect(before.session.lamps[0].active).toBe(true);
    const again = replaySolution(stage, { solution: [...base, { rewindTo: H_C - 1 / 60 }, { advanceTo: 20 }] });
    expect(again.final.lampLog).toEqual([]);
    expect(again.session.lamps[0].active).toBe(true);
    expect(again.events.filter((event) => event.type === 'lampToggled')).toHaveLength(1);
  });

  it('recovers at R2 by rewinding before the toggle, staying shielded, and turning the lamp off again', () => {
    const result = replaySolution(fixture(), {
      solution: [
        ...toShelter2,
        { advanceTo: 19.25 },
        toggle,
        { rewindTo: 18.5 },
        { advanceTo: H_C },
        toggle,
        ...toR3,
        { advanceTo: H_D },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.final.lampLog).toEqual([{ lampId: LAMP_ID, step: hourStep(H_C) }]);
    expect(result.events.filter((event) => event.type === 'lampToggled')).toHaveLength(2);
  });

  it(
    'needs the landing sails, the fabric, and the court sails: removing each closes its leg and the real route',
    () => {
      const stage = fixture();
      for (const [variant, key, target, mask, from, steps] of [
        [withoutSails(stage, LANDING_MILL), 'a', H_A, ON, START, toR1],
        [withoutMechanisms(stage, 'no-fabric', [AWNING]), 'b', H_B, ON, R1, toR2],
        [withoutSails(stage, MILL), 'd', H_D, OFF, R3, toExit],
      ]) {
        const leg = legs(variant)[key];
        expect(searchTimeExpanded(leg, { ...SEARCH, lampMask: mask }).found, key).toBe(false);
        expect(routeOpen(legs(stage)[key], target, mask), `${key} control`).toBe(true);
        // Support colliders stay: the facade and both mill bodies.
        expect(sampleWorld(leg, target).colliders.length, key).toBe(sampleWorld(legs(stage)[key], target).colliders.length);
        // The real route dies on that leg, starting from the shelter it leaves.
        const result = replaySolution(variantOf(variant, 'from', { start: from }), {
          solution: [{ advanceTo: target }, ...steps],
        });
        expect([result.completed, result.died], key).toEqual([false, true]);
      }
    },
    SEARCH_BUDGET_MS,
  );

  it('lets each rotating shadow cross its leg only around its own target, frozen with the clock', () => {
    const stage = fixture();
    // The landing sails lie nearly flat along A at hA and the court sails flat across D at hD; each pair stands well
    // off flat at every other target.
    expect(offFlat(stage, LANDING_MILL, H_A).every((angle) => angle < 5)).toBe(true);
    expect(offFlat(stage, MILL, H_D).every((angle) => angle < 1e-9)).toBe(true);
    for (const hour of [H_B, H_C, H_D]) expect(offFlat(stage, LANDING_MILL, hour).every((angle) => angle > 20)).toBe(true);
    expect(offFlat(stage, MILL, H_C).every((angle) => angle > 20)).toBe(true);
    // The landing and linen checkpoints are lit at every sampled hour away from their own measured bands.
    const away = (band, hour) => hour < Math.min(...band) - 0.15 || hour > Math.max(...band) + 0.15;
    const { a, b } = bands();
    for (let index = 0; index <= (H_MAX - H0) * 10; index++) {
      const hour = Number((H0 + index * 0.1).toFixed(3));
      const sample = sampleWorld(stage, hour, ON);
      if (away(a, hour)) expect(ON_A.every((point) => sample.isSafe(point)), `A ${hour}`).toBe(false);
      if (away(b, hour)) expect(sample.isSafe(ON_B), `B ${hour}`).toBe(false);
    }
    // Each crossing checkpoint (at least one of the landing's) is lit at every other target hour.
    for (const hour of [H_B, H_C, H_D]) {
      expect(ON_A.every((point) => sampleWorld(stage, hour, OFF).isSafe(point)), `A@${hour}`).toBe(false);
    }
    for (const [point, own] of [
      [ON_B, H_B],
      [IN_BEAM, H_C],
      [ON_D, H_D],
    ]) {
      for (const hour of [H_A, H_B, H_C, H_D].filter((value) => value !== own)) {
        const lit = point === IN_BEAM ? withoutMechanisms(stage, 'open', [SHUTTER]) : stage;
        if (point !== IN_BEAM || hour >= 18) expect(sampleWorld(lit, hour, OFF).isSafe(point), `${point.x}@${hour}`).toBe(false);
      }
    }
  });

  it('keeps the window wall a full collider whose closed shutter adds only an occluder', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'shutter-open', [SHUTTER]);
    const box = (part) => [part.structureId, part.x, part.y, part.w, part.d];
    const wall = stage.level.structures.find((item) => item.id === WINDOW);
    const sample = sampleWorld(stage, H_C);
    expect(sample.colliders.filter((part) => part.structureId === WINDOW).map(box)).toEqual([
      [WINDOW, wall.x, wall.y, wall.w, wall.d],
    ]);
    expect(sample.colliders.map(box)).toEqual(sampleWorld(open, H_C).colliders.map(box));
  });

  it(
    'needs the shutter: forced open, the beam blocks the gallery through the whole gate opening and the search',
    () => {
      const stage = fixture();
      const gate = spec(stage, GATE);
      const forced = legs(withoutMechanisms(stage, 'forced', [SHUTTER, GATE])).c;
      for (let hour = gate.openFrom; hour < gate.openTo; hour += 1 / 60) {
        expect(routeOpen(forced, hour, OFF), `${hour}`).toBe(false);
      }
      expect(searchTimeExpanded(legs(withoutMechanisms(stage, 'open', [SHUTTER])).c, { ...SEARCH, lampMask: OFF }).found).toBe(
        false,
      );
      const open = withoutMechanisms(stage, 'open', [SHUTTER]);
      const inGallery = replaySolution(variantOf(open, 'from', { start: R2 }), { solution: [{ advanceTo: H_C }, toggle, ...toR3] });
      expect(inGallery.died).toBe(true);
      // The moon lights the beam while the shutter is open; an opaque wall instead opens the gallery then.
      expect(sampleWorld(withoutMechanisms(stage, 'open', [SHUTTER]), H_C).isSafe(IN_BEAM)).toBe(false);
      expect(sampleWorld(stage, H_C).isSafe(IN_BEAM)).toBe(true);
      expect(routeOpen(legs(withSolidWall(stage)).c, 19.1, OFF)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it(
    'needs the gate: forced closed, the gallery never opens; witnesses show open-but-moonlit and closed-but-shaded',
    () => {
      const stage = fixture();
      const closed = legs(withGateClosed(stage, 'closed', GATE)).c;
      expect(routeOpen(closed, H_C, OFF)).toBe(false);
      expect(searchTimeExpanded(closed, { ...SEARCH, lampMask: OFF }).found).toBe(false);
      const { c } = legs(stage);
      const open = legs(withoutMechanisms(stage, 'gate-open', [GATE])).c;
      // 19:06: the gate is open but the shutter is not yet closed, so the moon beam crosses the gallery.
      expect(closedAt(stage, 19.1)).toBe(false);
      expect(isShutterClosed(spec(stage, SHUTTER), 19.1)).toBe(false);
      expect(sampleWorld(stage, 19.1).isSafe(IN_BEAM)).toBe(false);
      expect(routeOpen(c, 19.1, OFF)).toBe(false);
      // 19:57: the shutter is still closed but the gate has closed again; forcing it open reopens the gallery.
      expect(closedAt(stage, 19.95)).toBe(true);
      expect(isShutterClosed(spec(stage, SHUTTER), 19.95)).toBe(true);
      expect(routeOpen(c, 19.95, OFF)).toBe(false);
      expect(routeOpen(open, 19.95, OFF)).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('lands every push of the gate on a permanently sheltered, clear spot west of its bars', () => {
    const stage = fixture();
    const gate = spec(stage, GATE);
    const open = sampleWorld(stage, H_C);
    const reachable = gatePushProbes(gate, gate.openTo).filter(({ from }) =>
      open.colliders.every(
        (part) => Math.abs(from.x - part.x) >= part.w / 2 + 0.7 || Math.abs(from.y - part.y) >= part.d / 2 + 0.7,
      ),
    );
    expect(reachable.length).toBeGreaterThan(0);
    const targets = [...new Map(reachable.map(({ to }) => [`${to.x},${to.y}`, to])).values()];
    for (const to of targets) expect(to.x).toBeLessThan(gate.x);
    const shelter = bare();
    for (const hour of windowTicks(shelter)) {
      const sample = sampleWorld(shelter, hour, ON, { excludeRoles: BAR_ROLES });
      for (const to of targets) expect(isOpenAt(sample, to.x, to.y), `${to.x},${to.y}@${hour}`).toBe(true);
    }
  });

  it.each([
    ['advancing', { advanceTo: 20 }],
    ['rewinding', { rewindTo: 18.9 }],
  ])('pushes once to the sheltered landing when the gate closes on the creature %s', (_name, clock) => {
    const solution = [...toShelter2, { advanceTo: H_C }, toggle, ...toGate, { walkTo: [67.25, -1.5] }, { ...clock, expectPush: true }];
    const result = replaySolution(fixture(), { solution });
    expect(result.died).toBe(false);
    const pushes = result.events.filter((event) => event.type === 'pushed');
    expect(pushes).toHaveLength(1);
    expect(pushes[0].to.x).toBeLessThan(pushes[0].from.x);
  });

  it('kills under the lit lamp in the gallery even with the shutter closed and the gate open', () => {
    const stage = fixture();
    expect(sampleWorld(stage, H_C, ON).isSafe(IN_POOL)).toBe(false);
    expect(sampleWorld(stage, H_C, OFF).isSafe(IN_POOL)).toBe(true);
    const lethal = replaySolution(stage, { solution: [...toShelter2, { advanceTo: H_C }, ...toGate] });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(H_C, 9);
  });

  it.each([
    ['the windmill landing before the sails lie flat', [{ advanceTo: 13.6 }, ...toR1], 13.6, 'sun'],
    ['the linen terrace before the fabric unrolls', [{ advanceTo: H_A }, ...toR1, ...toR2], H_A, 'sun'],
    ['the gallery beam before the shutter closes', [...toShelter2, { advanceTo: 19.1 }, toggle, ...toGate], 19.1, 'moon'],
    ['the mill court at the gallery hour', [...toShelter3, ...toExit], H_C, 'moon'],
  ])('dies on %s', (_name, solution, hour, kind) => {
    const stage = fixture();
    const lethal = replaySolution(stage, { solution });
    expect(lethal.died).toBe(true);
    expect(lethal.failure.hour).toBeCloseTo(hour, 9);
    expect(lightKinds(stage, lethal.failure.hour)).toEqual([kind]);
  });

  it.each([
    ['windmill landing', 'x', [1, 12], [-2.5, 3.5], H_A, ON],
    ['linen terrace', 'x', [22, 36], [-2.8, 1.8], H_B, ON],
    ['switch room to gallery junction', 'x', [43, 52], [-3.3, 0.1], H_C, OFF],
    ['service gallery', 'x', [50, 66], [-3.3, 0.3], H_C, OFF],
    ['porch doorway', 'x', [-2, 1.5], [-2, 3], H_A, ON],
    ['lodge west doorway', 'x', [12, 15], [-2, 3], H_A, ON],
    ['lodge east doorway', 'x', [19.5, 22.5], [-2.5, 1.8], H_B, ON],
    ['switch room west doorway', 'x', [36, 39], [-2.75, 2.25], H_B, ON],
    ['gate doorway', 'x', [64, 70], [-3.7, 0.7], H_C, OFF],
    ['watch room east doorway', 'x', [73.5, 77], [-2.9, 0.3], H_D, ON],
    ['covered exit west doorway', 'x', [83.5, 87], [-1.5, 3.5], H_D, ON],
  ])('keeps the %s 3 units wide, shaded, and clear at the target and its margins', (_name, axis, span, across, h, mask) => {
    for (const at of [h - 0.25, h, h + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at, mask), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps the diagonal mill court lane and its doorways 3 units wide at the target and its margins', () => {
    for (const at of [H_D - 0.25, H_D, H_D + 0.25]) {
      const sample = sampleWorld(fixture(), at, ON);
      expect(segmentWidth(sample, LANE_FROM, LANE_TO, [-4, 4]), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes the whole stage in all sixteen ±0.25 h target combinations without a push', () => {
    const stage = fixture();
    for (let mask = 0; mask < 16; mask++) {
      const hours = [H_A, H_B, H_C, H_D].map((value, k) => value + ((mask >> k) & 1 ? 0.25 : -0.25));
      const result = replaySolution(stage, { solution: solutionAt(...hours) });
      expect(result.completed, `${hours} ${JSON.stringify(result.failure)}`).toBe(true);
      expect(result.died, `${hours}`).toBe(false);
      expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
    }
  });

  it('recovers from overshoots and accidental rewinds at every shelter', () => {
    const result = replaySolution(fixture(), {
      solution: [
        { advanceTo: 14.75 },
        { rewindTo: H_A },
        ...toR1,
        { advanceTo: 17 },
        { rewindTo: H_B },
        ...toR2,
        { advanceTo: 20.5 },
        { rewindTo: H_C },
        toggle,
        ...toR3,
        { advanceTo: H_MAX },
        { rewindTo: H_D },
        ...toExit,
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('resets the whole stage, its lamp, and its log after a restart in the watch room', () => {
    const stage = fixture();
    let session = replaySolution(stage, { solution: toShelter3 }).session;
    expect(session.lampLog).toHaveLength(1);
    for (const restart of [true, false]) {
      session = stepSession(session, { ...idle, restart }, FIXED_STEP_SECONDS, stage.world).session;
    }
    expect(session.clock.step).toBe(0);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps[0].active).toBe(true);
    expect({ x: session.player.x, y: session.player.y }).toEqual(START);
    expect(session.phase).toBe('alive');
    expect(session.mechanisms.colliders.some((part) => part.structureId === GATE)).toBe(true);
  });

  it('ignores an interact press at the start, out of the lamp post reach', () => {
    const stage = fixture();
    const { session, events } = stepSession(
      replaySolution(stage, { solution: [] }).session,
      { ...idle, interact: true },
      FIXED_STEP_SECONDS,
      stage.world,
    );
    expect(events.some((event) => event.type === 'lampToggled')).toBe(false);
    expect(session.lampLog).toEqual([]);
    expect(session.lamps[0].active).toBe(true);
  });

  it('meets the Stage 10+ scale contract against the first nine stages with four sectors', () => {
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
    // Four functional sectors, each wider than one local view would need to show the next one.
    const centers = Object.values(SECTORS).map((box) => ({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 }));
    expect(routeLength(centers)).toBeGreaterThanOrEqual(span);
  });
});
