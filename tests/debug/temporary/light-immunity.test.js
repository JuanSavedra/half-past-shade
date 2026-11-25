import { describe, expect, it } from 'vitest';
import { attachLightImmunityShortcut } from '../../../src/debug/temporary/light-immunity.js';
import { createSession, stepSession } from '../../../src/game/session.js';
import { isPointSafe } from '../../../src/shadow/query.js';
import { fixtureFromLevel } from '../../helpers/level-harness.js';
import { DEATH, SIM } from '../../../src/config.js';

const IDLE = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false, interact: false };
function worldAt(hour, extra = {}) {
  return fixtureFromLevel({
    schemaVersion: 1,
    id: 'temporary-immunity',
    theme: 'castle',
    bounds: { minX: -10, maxX: 10, minY: -10, maxY: 10 },
    start: { x: 0, y: 0 },
    exit: { x: 8, y: 8, w: 1, d: 1 },
    time: { min: hour, max: hour + 1 },
    structures: [],
    ...extra,
  }).world;
}
function setup(world = worldAt(12), initial = createSession(world)) {
  const listeners = new Set();
  let session = initial,
    available = true,
    changes = 0;
  const dispose = attachLightImmunityShortcut({
    target: {
      addEventListener: (_type, listener) => listeners.add(listener),
      removeEventListener: (_type, listener) => listeners.delete(listener),
    },
    getGame: () => (available ? { session, world } : null),
    onChange: (next) => {
      session = next;
      changes++;
    },
  });
  const press = (patch = {}) => {
    let prevented = false;
    const event = {
      code: 'Digit1',
      shiftKey: true,
      preventDefault() {
        prevented = true;
      },
      ...patch,
    };
    for (const listener of listeners) listener(event);
    return prevented;
  };
  return {
    press,
    dispose,
    listeners,
    unavailable() {
      available = false;
    },
    get session() {
      return session;
    },
    get changes() {
      return changes;
    },
  };
}

describe('temporary Shift+1 light immunity', () => {
  it.each([
    ['sun', 12, {}],
    ['moon', 20, {}],
    [
      'lamp',
      20,
      { moon: null, start: { x: 1.5, y: 0 }, lamps: [{ id: 'lamp', x: 0, y: 0, h: 3, radius: 5, initiallyOn: true }] },
    ],
  ])('disables actual %s death without changing the clock, player, field, or mechanism state', (_name, hour, extra) => {
    const world = worldAt(hour, extra),
      shortcut = setup(world),
      initial = shortcut.session;
    expect(isPointSafe(initial.player, initial.field)).toBe(false);
    expect(stepSession(initial, IDLE, SIM.stepSeconds, world).events).toContainEqual({ type: 'died' });
    expect(shortcut.press()).toBe(true);
    const immune = shortcut.session;
    expect(initial.rules.lethalLight).toBe(true);
    expect(immune.rules.lethalLight).toBe(false);
    for (const key of ['clock', 'player', 'field', 'lighting', 'mechanisms', 'lampLog', 'lamps'])
      expect(immune[key]).toBe(initial[key]);
    const result = stepSession(immune, IDLE, SIM.stepSeconds, world);
    expect(result.session.phase).toBe('alive');
    expect(result.events.some((e) => e.type === 'died')).toBe(false);
    expect(stepSession(immune, { ...IDLE, restart: true }, SIM.stepSeconds, world).session.rules.lethalLight).toBe(
      false,
    );
    expect(createSession(world).rules.lethalLight).toBe(true);
    shortcut.press();
    expect(shortcut.changes).toBe(1);
    shortcut.dispose();
  });

  it('keeps an in-progress death intact and makes the subsequent respawn immune', () => {
    const world = worldAt(12);
    const dying = stepSession(createSession(world), IDLE, SIM.stepSeconds, world).session;
    const shortcut = setup(world, dying);
    shortcut.press();
    expect(shortcut.session.phase).toBe('dying');
    expect(shortcut.session.deathElapsed).toBe(dying.deathElapsed);
    const reset = stepSession(shortcut.session, IDLE, DEATH.durationSeconds, world);
    expect(reset.events).toEqual([{ type: 'reset', cause: 'death' }]);
    expect(reset.session.rules.lethalLight).toBe(false);
    expect(stepSession(reset.session, IDLE, SIM.stepSeconds, world).session.phase).toBe('alive');
    shortcut.dispose();
  });

  it('ignores other keys, extra modifiers, repeats, IME, and editable targets', () => {
    const shortcut = setup();
    for (const patch of [
      { shiftKey: false },
      { code: 'Digit2' },
      { code: 'Numpad1' },
      { ctrlKey: true },
      { altKey: true },
      { metaKey: true },
      { repeat: true },
      { isComposing: true },
      { target: { tagName: 'INPUT' } },
      { target: { tagName: 'TEXTAREA' } },
      { target: { tagName: 'SELECT' } },
      { target: { isContentEditable: true } },
    ])
      expect(shortcut.press(patch)).toBe(false);
    expect(shortcut.session.rules.lethalLight).toBe(true);
    expect(shortcut.changes).toBe(0);
    shortcut.dispose();
  });

  it('does nothing outside gameplay and removes its listener on disposal', () => {
    const shortcut = setup();
    shortcut.unavailable();
    expect(shortcut.press()).toBe(false);
    expect(shortcut.changes).toBe(0);
    expect(shortcut.listeners.size).toBe(1);
    shortcut.dispose();
    shortcut.dispose();
    expect(shortcut.listeners.size).toBe(0);
    expect(shortcut.press()).toBe(false);
  });
});
