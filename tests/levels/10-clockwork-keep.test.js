import { describe, expect, it } from 'vitest';
import { VIEW } from '../../src/config.js';
import { levelRegistry } from '../../src/level/registry.js';
import { followTarget } from '../../src/world/camera-follow.js';
import { loadRegisteredLevel, replaySolution, sampleWorld, windowTicks } from '../helpers/level-harness.js';
import {
  crossingWidth,
  legOf,
  openHours,
  routeOpen,
  variantOf,
  withGateClosed,
  withoutMechanisms,
  withoutPieces,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('clockwork-keep');
const H_A = 9.8;
const H_B = 9.15;
const H_C = 10.45;
const H_D = 8.5;
const START = { x: -27, y: -60 };
const R1 = { x: -27.5, y: -25 };
const R2 = { x: 11.5, y: -24 };
const R3 = { x: 11.5, y: 20 };
const EXIT = { x: 41, y: 20.2 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 45000;
const SHUTTERS = { 'first-window': 'guard-shutter', 'second-window': 'loggia-shutter', 'third-window': 'inner-shutter' };
const IGNORED = ['awning', 'gate-bar', 'gate-rail'];

// The sectors are closed compartments, so each leg is measured inside its own sector's bounds.
const sector = (leg, bounds) => variantOf(leg, 'sector', { start: leg.level.start, exit: leg.level.exit, bounds });
const legs = (stage) => ({
  a: sector(legOf(stage, START, R1), { minX: -31, maxX: -22, minY: -64, maxY: -20 }),
  b: sector(legOf(stage, R1, R2), { minX: -31, maxX: 17, minY: -31, maxY: -20 }),
  c: sector(legOf(stage, R2, R3), { minX: 6, maxX: 17, minY: -31, maxY: 26 }),
  d: sector(legOf(stage, R3, EXIT), { minX: 6, maxX: 45, minY: 15, maxY: 26 }),
});
const solutionWith = (a, b, c, d) => [
  { advanceTo: a },
  { walkTo: [-27.5, -32] },
  { walkTo: [R1.x, R1.y] },
  { rewindTo: b },
  { walkTo: [-16, -24] },
  { walkTo: [R2.x, R2.y] },
  { advanceTo: c },
  { walkTo: [R3.x, R3.y] },
  { rewindTo: d },
  { walkTo: [24, 20.4] },
  { walkTo: [EXIT.x, EXIT.y] },
];
const closedAt = (stage, id, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === id);

function withSolidWall(stage, wallId) {
  const wall = stage.level.structures.find((item) => item.id === wallId);
  return variantOf(stage, `solid-${wallId}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== SHUTTERS[wallId]),
    structures: stage.level.structures.map((item) =>
      item.id === wallId ? { id: wallId, type: 'wall', x: wall.x, y: wall.y, w: wall.w, d: wall.d, h: wall.h } : item,
    ),
  });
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

describe('Stage 10: The Clockwork Keep', () => {
  it('combines three gates, two awnings, and three shutters and solves with four time segments', () => {
    const stage = fixture();
    const count = (type) => stage.level.mechanisms.filter((item) => item.type === type).length;
    expect([count('gate'), count('awning'), count('shutter')]).toEqual([3, 2, 3]);
    expect(stage.level.solution.filter((step) => !('walkTo' in step)).map((step) => Object.keys(step)[0])).toEqual([
      'advanceTo',
      'rewindTo',
      'advanceTo',
      'rewindTo',
    ]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
  });

  it('orders the measured leg bands D, B, A, C around their targets', () => {
    const { a, b, c, d } = legs(fixture());
    const [bandA, bandB, bandC, bandD] = [a, b, c, d].map((leg) => openHours(leg));
    expect(Math.max(...bandD)).toBeLessThan(Math.min(...bandB));
    expect(Math.max(...bandB)).toBeLessThan(Math.min(...bandA));
    expect(Math.max(...bandA)).toBeLessThan(Math.min(...bandC));
    for (const [band, hour] of [
      [bandA, H_A],
      [bandB, H_B],
      [bandC, H_C],
      [bandD, H_D],
    ]) {
      for (const at of [hour - 0.25, hour, hour + 0.25]) {
        expect(
          band.some((value) => Math.abs(value - at) < 1e-6),
          `${at}`,
        ).toBe(true);
      }
    }
  }, 30000);

  it(
    'needs every direction change: each continuation fails forward and the rewinding control succeeds',
    () => {
      const stage = fixture();
      const { a, b, c, d } = legs(stage);
      expect(searchTimeExpanded(a, { ...SEARCH, forwardOnly: true }).found).toBe(true);
      expect(searchTimeExpanded(b, { ...SEARCH, forwardOnly: true, hourMin: H_A }).found).toBe(false);
      expect(searchTimeExpanded(b, SEARCH).found).toBe(true);
      expect(searchTimeExpanded(c, { ...SEARCH, hourMax: H_A }).found).toBe(false);
      expect(searchTimeExpanded(c, { ...SEARCH, forwardOnly: true, hourMin: H_B }).found).toBe(true);
      expect(searchTimeExpanded(d, { ...SEARCH, forwardOnly: true, hourMin: H_C }).found).toBe(false);
      expect(searchTimeExpanded(d, SEARCH).found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps the start and the three rests safe at every tick without fabric, shutters, or bar shade', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'no-shutters', Object.values(SHUTTERS));
    for (const hour of windowTicks(open)) {
      const sample = sampleWorld(open, hour, 0, { excludeRoles: IGNORED });
      for (const point of [START, R1, R2, R3]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
  });

  it('needs every awning, gate, and shutter on its own leg', () => {
    const stage = fixture();
    const noCourt = withoutMechanisms(stage, 'no-court-awning', ['court-awning']);
    expect(openHours(legs(noCourt).a, 0.1)).toEqual([]);
    const noLoggia = withoutMechanisms(stage, 'no-loggia-awning', ['loggia-awning']);
    expect(openHours(legs(noLoggia).c, 0.1)).toEqual([]);
    expect(openHours(legs(withGateClosed(stage, 'closed-1', 'court-gate')).a, 0.1)).toEqual([]);
    expect(openHours(legs(withGateClosed(stage, 'closed-2', 'guard-gate')).b, 0.1)).toEqual([]);
    expect(openHours(legs(withGateClosed(stage, 'closed-3', 'inner-gate')).d, 0.1)).toEqual([]);
    expect(openHours(legs(withoutMechanisms(stage, 'open-1', ['guard-shutter'])).b, 0.1)).toEqual([]);
    expect(openHours(legs(withoutMechanisms(stage, 'open-2', ['loggia-shutter'])).c, 0.1)).toEqual([]);
    expect(openHours(legs(withoutMechanisms(stage, 'open-3', ['inner-shutter'])).d, 0.1)).toEqual([]);
  }, 45000);

  it('needs the approach wall to join the first awning shadow', () => {
    const stage = fixture();
    const noWall = withoutPieces(stage, 'no-approach-wall', ['approach-wall']);
    for (const hour of [H_A - 0.25, H_A, H_A + 0.25]) expect(routeOpen(legs(noWall).a, hour), `${hour}`).toBe(false);
  });

  it('has open-but-lit and closed-but-shaded witnesses on every gated leg', () => {
    const stage = fixture();
    const { a, b, d } = legs(stage);
    expect(closedAt(stage, 'court-gate', 9.15)).toBe(false);
    expect(routeOpen(a, 9.15)).toBe(false);
    expect(closedAt(stage, 'court-gate', 10.15)).toBe(true);
    expect(routeOpen(a, 10.15)).toBe(false);
    expect(routeOpen(legs(withoutMechanisms(stage, 'gate-1-open', ['court-gate'])).a, 10.15)).toBe(true);

    expect(closedAt(stage, 'guard-gate', 8.82)).toBe(false);
    expect(routeOpen(b, 8.82)).toBe(false);
    expect(routeOpen(legs(withSolidWall(stage, 'first-window')).b, 8.82)).toBe(true);
    expect(closedAt(stage, 'guard-gate', 9.5)).toBe(true);
    expect(routeOpen(legs(withoutMechanisms(stage, 'gate-2-open', ['guard-gate'])).b, 9.5)).toBe(true);

    expect(closedAt(stage, 'inner-gate', 8.2)).toBe(false);
    expect(routeOpen(d, 8.2)).toBe(false);
    expect(routeOpen(legs(withSolidWall(stage, 'third-window')).d, 8.2)).toBe(true);
    expect(closedAt(stage, 'inner-gate', 8.82)).toBe(true);
    expect(routeOpen(legs(withoutMechanisms(stage, 'gate-3-open', ['inner-gate'])).d, 8.82)).toBe(true);
  });

  it('needs both the fabric and the shutter on the loggia leg', () => {
    const stage = fixture();
    const { c } = legs(stage);
    expect(routeOpen(c, 10.1)).toBe(false);
    expect(routeOpen(legs(withSolidWall(stage, 'second-window')).c, 10.1)).toBe(true);
    expect(sampleWorld(stage, 10.87).isSafe({ x: 11, y: 0 })).toBe(false);
    expect(routeOpen(c, 10.87)).toBe(false);
  });

  it.each([
    ['A', H_A, 'y', [-48, -32], [-30, -25]],
    ['B', H_B, 'x', [-16.5, 4.5], [-27, -22.5]],
    ['C window', H_C, 'y', [-17, -9], [8, 13]],
    ['C span', H_C, 'y', [-5, 14], [8, 13]],
    ['D', H_D, 'x', [22, 36.5], [18, 22.5]],
  ])('keeps the %s crossing 3 units wide at its target and margins', (_name, hour, axis, span, across) => {
    for (const at of [hour - 0.25, hour, hour + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('completes for all sixteen margin combinations', () => {
    for (const a of [H_A - 0.25, H_A + 0.25]) {
      for (const b of [H_B - 0.25, H_B + 0.25]) {
        for (const c of [H_C - 0.25, H_C + 0.25]) {
          for (const d of [H_D - 0.25, H_D + 0.25]) {
            const result = replaySolution(fixture(), { solution: solutionWith(a, b, c, d) });
            expect(result.completed, `${a} ${b} ${c} ${d}`).toBe(true);
          }
        }
      }
    }
  }, 20000);

  it('recovers from an overshoot at every shelter', () => {
    const stage = fixture();
    const steps = solutionWith(H_A, H_B, H_C, H_D);
    const result = replaySolution(stage, {
      solution: [
        { advanceTo: stage.window.max },
        { rewindTo: H_A },
        ...steps.slice(1, 3),
        { rewindTo: stage.window.min },
        { advanceTo: H_B },
        ...steps.slice(4, 6),
        { advanceTo: stage.window.max },
        { rewindTo: H_C },
        steps[7],
        { rewindTo: stage.window.min },
        { advanceTo: H_D },
        ...steps.slice(9),
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });

  it('meets the Stage 10 scale contract against the first nine stages', () => {
    const stage = fixture();
    const first = levelRegistry.order.slice(0, 9).map((id) => walkingPoints(levelRegistry.getLevel(id)));
    const points = walkingPoints(stage.level);
    const length = routeLength(points);
    const diameter = routeDiameter(points);
    const span = stage.level.camera.horizontalSpan;
    expect(stage.level.camera.mode).toBe('follow');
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
