// The development overlay must never disagree with the simulation it diagnoses: these tests hold its probes,
// exit outline, and interaction highlight to the session's own death, exit, and interact rules.
import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.js';
import { DEBUG_COPY } from '../src/ui/copy/debug.js';
import { createSession, stepSession } from '../src/game/session.js';
import { isExposed } from '../src/game/exposure.js';
import { hasReachedExit } from '../src/game/objectives.js';
import { createWorld } from '../src/level/world.js';
import { levelRegistry } from './helpers/fixture-registry.js';
import { buildDebugLines, exitSegments, interactTarget, lampSegments, probeStatuses } from '../src/debug/readout.js';
import { sessionAtHour } from './helpers/light-fixtures.js';

const bridgeLevel = levelRegistry.getLevel('lamplit-bridge');
const bridge = createWorld(bridgeLevel);
const snapshotOf = (session, world = bridge, level = bridgeLevel) => ({
  session,
  stage: { levelId: level.id, level, world },
  events: [],
});

describe('debug probes follow the session death rule', () => {
  it('marks the center lit exactly where the creature dies, with edges from the session exposure', () => {
    let lit = 0;
    let shaded = 0;
    for (const hour of [20.5, 21, 23.5, 26, 27.5]) {
      for (let x = -14; x <= 14; x += 1.75) {
        for (let y = -1.6; y <= 1.6; y += 0.8) {
          const session = sessionAtHour(bridge, hour, { x, y });
          const [center, ...edges] = probeStatuses(session, []);
          expect(center.status).toBe(isExposed(session.player, session, session.rules) ? 'lit' : 'shaded');
          expect(edges.map((probe) => probe.status)).toEqual(
            session.exposure.samples.map((sample) => (sample.lit ? 'lit' : 'shaded')),
          );
          expect(buildDebugLines(snapshotOf(session), [], DEBUG_COPY)).not.toContain(DEBUG_COPY.mismatch);
          if (center.status === 'lit') lit += 1;
          else shaded += 1;
        }
      }
    }
    expect(lit).toBeGreaterThan(0);
    expect(shaded).toBeGreaterThan(0);
  });

  it('turns every probe inactive under immunity and while crumbling, where light cannot kill', () => {
    // A deck point lit by a lamp at the window start.
    const spot = { x: -5, y: 0.5 };
    const lethal = sessionAtHour(bridge, 20.5, spot);
    expect(isExposed(lethal.player, lethal, lethal.rules)).toBe(true);

    const immune = createSession(bridge, { ruleOverrides: { lethalLight: false } });
    const exposed = { ...immune, player: { ...immune.player, ...spot } };
    expect(probeStatuses(exposed, [{ dx: 0.4, dy: 0 }]).every((probe) => probe.status === 'inactive')).toBe(true);

    const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
    const { session: dying, events } = stepSession(lethal, idle, 1 / 60, bridge);
    expect(events.map((event) => event.type)).toContain('died');
    expect(probeStatuses(dying, [{ dx: 0.4, dy: 0 }]).every((probe) => probe.status === 'inactive')).toBe(true);
  });
});

describe('debug exit outline matches the exit rule', () => {
  /** Radius of each outline vertex around the exit center. */
  const vertexRadii = (segments, exit) => segments.map(({ a }) => Math.hypot(a.x - exit.x, a.y - exit.y));

  it('draws the flag contact ring where the creature center starts completing the stage', () => {
    const exit = { kind: 'flag', x: 3, y: -2, radius: 0.5 };
    const contact = Math.max(...vertexRadii(exitSegments(exit, PLAYER.radius), exit));
    expect(contact).toBeCloseTo(exit.radius + PLAYER.radius, 9);
    for (const angle of [0, 1, 2.5, 4]) {
      const at = (scale) => ({
        x: exit.x + Math.cos(angle) * contact * scale,
        y: exit.y + Math.sin(angle) * contact * scale,
      });
      expect(hasReachedExit(at(0.999), exit)).toBe(true);
      expect(hasReachedExit(at(1.001), exit)).toBe(false);
    }
  });

  it('draws the rectangle the creature center must enter', () => {
    const exit = { x: -13.5, y: 0, w: 2, d: 3 };
    for (const { a } of exitSegments(exit, PLAYER.radius)) {
      const toward = (scale) => ({ x: exit.x + (a.x - exit.x) * scale, y: exit.y + (a.y - exit.y) * scale });
      expect(hasReachedExit(toward(0.999), exit)).toBe(true);
      expect(hasReachedExit(toward(1.001), exit)).toBe(false);
    }
  });
});

describe('debug interaction highlight', () => {
  const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };

  it('highlights the lamp an interact press toggles, and none where the press does nothing', () => {
    const base = createSession(bridge);
    let toggles = 0;
    for (let x = -9; x <= 13; x += 0.5) {
      for (const y of [-1.75, -0.5, 0.85]) {
        const session = { ...base, player: { ...base.player, x, y } };
        const { events } = stepSession(session, { ...idle, interact: true }, 0, bridge);
        const toggled = events.find((event) => event.type === 'lampToggled')?.lampId ?? null;
        const target = interactTarget(bridge, session.player)?.id ?? null;
        expect(target).toBe(toggled);
        const highlighted = lampSegments(session.lamps, session.player, 2.6, target).some(
          (segment) => segment.kind === 'interact-target',
        );
        expect(highlighted).toBe(toggled !== null);
        if (toggled) toggles += 1;
      }
    }
    expect(toggles).toBeGreaterThan(0);
  });
});
