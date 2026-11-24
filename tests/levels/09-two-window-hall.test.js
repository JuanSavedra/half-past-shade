import { describe, expect, it } from 'vitest';
import { loadRegisteredLevel, replaySolution, sampleWorld, windowTicks } from '../helpers/level-harness.js';
import {
  crossingWidth,
  legOf,
  openHours,
  routeOpen,
  variantOf,
  withGateClosed,
  withoutMechanisms,
} from '../helpers/stage-checks.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('two-window-hall');
const H_A = 8.65;
const H_B = 10;
const GATE_OPEN_LIT = 9.35;
const GATE_CLOSED_DARK = 10.5;
const START = { x: -17.5, y: -29.5 };
const REST = { x: -17, y: -4 };
const EXIT = { x: 13, y: -4.8 };
const BEAM = { x: 0, y: -4 };
const LANDING = { x: 9, y: -4.8 };
const SEARCH = { nodeStepHours: 0.25 };
const SEARCH_BUDGET_MS = 25000;
const SHUTTERS = { 'first-window': 'first-shutter', 'second-window': 'second-shutter' };

const solutionWith = (first, second) => [
  { advanceTo: first },
  { walkTo: [-17, -29] },
  { walkTo: [REST.x, REST.y] },
  { advanceTo: second },
  { walkTo: [-4, -4] },
  { walkTo: [EXIT.x, EXIT.y] },
];

function withSolidWall(stage, wallId) {
  const wall = stage.level.structures.find((item) => item.id === wallId);
  return variantOf(stage, `solid-${wallId}`, {
    mechanisms: stage.level.mechanisms.filter((item) => item.id !== SHUTTERS[wallId]),
    structures: stage.level.structures.map((item) =>
      item.id === wallId ? { id: wallId, type: 'wall', x: wall.x, y: wall.y, w: wall.w, d: wall.d, h: wall.h } : item,
    ),
  });
}

describe('Stage 9: The Two-Window Hall', () => {
  it('uses two shutters and one gate and solves with two advances', () => {
    const stage = fixture();
    expect(stage.level.mechanisms.map((item) => item.type).sort()).toEqual(['gate', 'shutter', 'shutter']);
    expect(stage.level.solution.filter((step) => 'advanceTo' in step)).toHaveLength(2);
    expect(stage.level.solution.some((step) => 'rewindTo' in step || 'interact' in step)).toBe(false);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
  });

  it('measures the first band before the second, around both targets', () => {
    const stage = fixture();
    const first = openHours(legOf(stage, START, REST));
    const second = openHours(legOf(stage, REST, EXIT));
    expect(Math.max(...first)).toBeLessThan(Math.min(...second));
    for (const [band, hour] of [
      [first, H_A],
      [second, H_B],
    ]) {
      for (const at of [hour - 0.25, hour, hour + 0.25]) {
        expect(
          band.some((value) => Math.abs(value - at) < 1e-6),
          `${at}`,
        ).toBe(true);
      }
    }
  });

  it(
    'has no frozen-clock route but a forward-only one',
    () => {
      const stage = fixture();
      expect(openHours(stage)).toEqual([]);
      expect(searchTimeExpanded(stage, { ...SEARCH, forwardOnly: true }).found).toBe(true);
    },
    SEARCH_BUDGET_MS,
  );

  it('keeps the start, the recess, and the gate landing safe with both shutters open and no bar shade', () => {
    const stage = fixture();
    const open = withoutMechanisms(stage, 'shutters-open', ['first-shutter', 'second-shutter']);
    for (const hour of windowTicks(open)) {
      const sample = sampleWorld(open, hour, 0, { excludeRoles: ['gate-bar', 'gate-rail'] });
      for (const point of [START, REST, LANDING]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
    const hold = replaySolution(stage, {
      solution: [
        ...solutionWith(H_A, H_B).slice(0, 3),
        { advanceTo: stage.window.max },
        { rewindTo: stage.window.min },
      ],
    });
    expect(hold.died).toBe(false);
  });

  it('kills in the beam while the gate is open, and blocks the dark approach after the gate closes', () => {
    const stage = fixture();
    const sample = sampleWorld(stage, GATE_OPEN_LIT);
    expect(sample.colliders.some((part) => part.structureId === 'hall-gate')).toBe(false);
    expect(sample.isSafe(BEAM)).toBe(false);
    expect(sample.isSafe(REST)).toBe(true);
    const lit = replaySolution(stage, {
      solution: [...solutionWith(H_A, GATE_OPEN_LIT).slice(0, 4), { walkTo: [BEAM.x, BEAM.y] }],
    });
    expect(lit.died).toBe(true);
    const dark = sampleWorld(stage, GATE_CLOSED_DARK);
    expect(dark.colliders.some((part) => part.structureId === 'hall-gate')).toBe(true);
    expect(dark.isSafe(BEAM)).toBe(true);
    expect(routeOpen(legOf(stage, REST, EXIT), GATE_CLOSED_DARK)).toBe(false);
  });

  it(
    'needs each shutter and the gate',
    () => {
      const stage = fixture();
      for (const id of ['first-shutter', 'second-shutter']) {
        expect(searchTimeExpanded(withoutMechanisms(stage, `open-${id}`, [id]), SEARCH).found, id).toBe(false);
      }
      expect(searchTimeExpanded(withGateClosed(stage, 'gate-closed', 'hall-gate'), SEARCH).found).toBe(false);
    },
    SEARCH_BUDGET_MS * 2,
  );

  it('isolates each closure and the gate with forced controls', () => {
    const stage = fixture();
    expect(routeOpen(withSolidWall(stage, 'first-window'), H_B)).toBe(true);
    const solidSecond = legOf(withSolidWall(stage, 'second-window'), REST, EXIT);
    expect(routeOpen(solidSecond, 9.35)).toBe(true);
    expect(routeOpen(legOf(stage, REST, EXIT), 9.35)).toBe(false);
    const gateOpen = legOf(withoutMechanisms(stage, 'gate-open', ['hall-gate']), REST, EXIT);
    expect(routeOpen(gateOpen, GATE_CLOSED_DARK)).toBe(true);
  });

  it.each([
    ['first', H_A, 'y', [-25, -11], [-20, -15.5]],
    ['second', H_B, 'x', [-5.5, 8.5], [-7, -2.5]],
  ])('keeps the %s crossing 3 units wide at its target and margins', (_name, hour, axis, span, across) => {
    for (const at of [hour - 0.25, hour, hour + 0.25]) {
      expect(crossingWidth(sampleWorld(fixture(), at), axis, span, across), `${at}`).toBeGreaterThanOrEqual(3);
    }
  });

  it.each([
    [H_A - 0.25, H_B],
    [H_A + 0.25, H_B],
    [H_A, H_B - 0.25],
    [H_A, H_B + 0.25],
    [H_A - 0.25, H_B - 0.25],
    [H_A - 0.25, H_B + 0.25],
    [H_A + 0.25, H_B - 0.25],
    [H_A + 0.25, H_B + 0.25],
  ])('completes with targets %s and %s', (first, second) => {
    expect(replaySolution(fixture(), { solution: solutionWith(first, second) }).completed).toBe(true);
  });

  it('recovers from overshooting both closures while sheltered', () => {
    const stage = fixture();
    const steps = solutionWith(H_A, H_B);
    const result = replaySolution(stage, {
      solution: [
        { advanceTo: 9.5 },
        { rewindTo: H_A },
        ...steps.slice(1, 3),
        { advanceTo: stage.window.max },
        { rewindTo: H_B },
        ...steps.slice(4),
      ],
    });
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
  });
});
