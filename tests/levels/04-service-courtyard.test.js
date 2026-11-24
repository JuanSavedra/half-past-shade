import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config.js';
import {
  fixtureFromLevel,
  loadRegisteredLevel,
  replaySolution,
  sampleWorld,
  staticRoute,
  windowTicks,
} from '../helpers/level-harness.js';
import { searchTimeExpanded } from '../helpers/time-expanded-search.js';

const fixture = () => loadRegisteredLevel('service-courtyard');
const H0 = 7;
const OPEN_FROM = 9;
const OPEN_TO = 11;
const H_OPEN = 10;
const REST = { x: -8, y: 4 };
const EXIT = { x: -14.5, y: 3.5 };
const PUSH_LANDING = { x: -10.2, y: 3.5 };
const YARD = { x: 0, y: -0.5 };
const TICK = 1 / 60;

const variant = (id, patch) => fixtureFromLevel({ ...fixture().level, id, solution: undefined, ...patch });
const startToRest = () => variant('start-to-rest', { exit: { x: REST.x, y: REST.y, w: 1, d: 1 } });
const routeOpen = (stage, hour) => staticRoute(stage, sampleWorld(stage, hour)) !== null;
const sweep = (stage) => {
  const open = [];
  for (let step = 0; ; step++) {
    const hour = Number((stage.window.min + step * 0.05).toFixed(2));
    if (hour > stage.window.max) return open;
    if (routeOpen(stage, hour)) open.push(hour);
  }
};
const toRest = [{ walkTo: [9, -0.5] }, { walkTo: [-8, -0.5] }, { walkTo: [REST.x, REST.y] }];
const solutionWith = (hour) => [...toRest, { advanceTo: hour }, { walkTo: [EXIT.x, EXIT.y] }];
const gateClosedAt = (stage, hour) => sampleWorld(stage, hour).colliders.some((part) => part.structureId === 'portcullis');

describe('Stage 4: The Service Courtyard', () => {
  it('walks to the recess, advances once there, and walks through the gate', () => {
    const stage = fixture();
    expect(stage.level.solution.map((step) => Object.keys(step)[0])).toEqual([
      'walkTo',
      'walkTo',
      'walkTo',
      'advanceTo',
      'walkTo',
    ]);
    const result = replaySolution(stage);
    expect(result.completed).toBe(true);
    expect(result.died).toBe(false);
    expect(result.events.some((event) => event.type === 'pushed')).toBe(false);
  });

  it('opens the yard crossing at the start and closes it before the gate opens, without reopening', () => {
    const band = sweep(startToRest());
    expect(band).toContain(H0);
    expect(band).toContain(H0 + 0.25);
    expect(Math.max(...band)).toBeLessThan(OPEN_FROM);
  });

  it('has no frozen-clock route but a forward-only route from the real start', () => {
    const stage = fixture();
    expect(sweep(stage)).toEqual([]);
    for (const hour of [OPEN_FROM - TICK, OPEN_FROM, OPEN_TO - TICK, OPEN_TO]) {
      expect(routeOpen(stage, hour), `${hour}`).toBe(false);
    }
    expect(searchTimeExpanded(stage, { forwardOnly: true }).found).toBe(true);
  });

  it('keeps the start, the recess, and the push landing safe at every tick without bar shade', () => {
    const stage = fixture();
    for (const hour of windowTicks(stage)) {
      const sample = sampleWorld(stage, hour, 0, { excludeRoles: ['gate-bar', 'gate-rail'] });
      for (const point of [stage.level.start, REST, PUSH_LANDING]) expect(sample.isSafe(point), `${hour}`).toBe(true);
    }
    const hold = replaySolution(stage, {
      solution: [...toRest, { advanceTo: stage.window.max }, { rewindTo: stage.window.min }],
    });
    expect(hold.died).toBe(false);
  });

  it.each([H_OPEN - 0.25, H_OPEN, H_OPEN + 0.25])('completes with the open target at %s', (hour) => {
    expect(replaySolution(fixture(), { solution: solutionWith(hour) }).completed).toBe(true);
  });

  it.each([H0, H0 + 0.25])('keeps the yard crossing 3 units wide at %s', (hour) => {
    const sample = sampleWorld(fixture(), hour);
    const clear = (x, y) =>
      sample.isSafe({ x, y }) &&
      !sample.colliders.some(
        (part) =>
          Math.abs(x - part.x) < part.w / 2 + PLAYER.radius && Math.abs(y - part.y) < part.d / 2 + PLAYER.radius,
      );
    let widest = 0;
    let run = 0;
    for (let y = -5; y <= 3; y += 0.25) {
      let open = true;
      for (let x = -9; x <= 9 && open; x += 0.25) open = clear(x, y);
      run = open ? run + 0.25 : 0;
      widest = Math.max(widest, run);
    }
    expect(widest).toBeGreaterThanOrEqual(3);
  });

  it('opens the gate exactly on [openFrom, openTo)', () => {
    const stage = fixture();
    expect(gateClosedAt(stage, OPEN_FROM - TICK)).toBe(true);
    expect(gateClosedAt(stage, OPEN_FROM)).toBe(false);
    expect(gateClosedAt(stage, OPEN_TO - TICK)).toBe(false);
    expect(gateClosedAt(stage, OPEN_TO)).toBe(true);
  });

  it('needs the gate: forced closed blocks the exit and forced open allows a route at the start', () => {
    const { level } = fixture();
    const closed = variant('gate-closed', {
      mechanisms: [],
      structures: [...level.structures, { id: 'gate-plug', type: 'wall', x: -11.25, y: 3.5, w: 0.3, d: 3, h: 4.4 }],
    });
    expect(searchTimeExpanded(closed).found).toBe(false);
    const open = variant('gate-open', { mechanisms: [] });
    expect(routeOpen(open, H0)).toBe(true);
  });

  it('needs the tower for the first crossing', () => {
    const { level } = fixture();
    const stage = variant('no-tower', {
      exit: { x: REST.x, y: REST.y, w: 1, d: 1 },
      structures: level.structures.filter((part) => part.id !== 'shadow-tower'),
    });
    expect(routeOpen(stage, H0)).toBe(false);
    expect(routeOpen(startToRest(), H0)).toBe(true);
  });

  it('kills in the sunlit yard while the gate is open, and the shelters survive', () => {
    const stage = fixture();
    expect(sampleWorld(stage, H_OPEN).isSafe(YARD)).toBe(false);
    expect(sampleWorld(stage, H_OPEN).isSafe(REST)).toBe(true);
    const result = replaySolution(stage, {
      solution: [{ advanceTo: H_OPEN }, { walkTo: [9, -0.5] }, { walkTo: [YARD.x, YARD.y] }],
    });
    expect(result.died).toBe(true);
  });

  it('recovers from an early advance at the start and from an overshoot in the recess', () => {
    const stage = fixture();
    const early = replaySolution(stage, {
      solution: [{ advanceTo: H_OPEN }, { rewindTo: H0 }, ...solutionWith(H_OPEN)],
    });
    expect(early.completed).toBe(true);
    const overshoot = replaySolution(stage, {
      solution: [...toRest, { advanceTo: 12 }, { rewindTo: H_OPEN }, { walkTo: [EXIT.x, EXIT.y] }],
    });
    expect(overshoot.completed).toBe(true);
    expect(overshoot.died).toBe(false);
  });
});
