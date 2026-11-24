import { describe, expect, it } from 'vitest';
import {
  createRewindPrompt,
  findRewindPromptGate,
  isOnWrongSide,
  stepRewindPrompt,
  REWIND_CARD_FLAG,
} from '../src/game/rewind-prompt.js';
import { createDefaultSave } from '../src/save/schema.js';
import { createProfile, selectProfile, getActiveProfile, getFlag, setFlag } from '../src/game/progress.js';
import { createSession, stepSession } from '../src/game/session.js';
import { SIM } from '../src/config.js';
import { fixtureFromLevel } from './helpers/level-harness.js';
import gatehouseLevel from './fixtures/levels/03-gatehouse.json';

const gate = {
  id: 'portcullis',
  type: 'gate',
  x: 7.2,
  y: 1,
  w: 0.3,
  d: 3,
  h: 4.6,
  openFrom: 9,
  openTo: 10.5,
  pushTo: '-x',
  rewindPrompt: true,
};
const level = { start: { x: -14.5, y: 1.5 }, exit: { x: 15, y: 1 }, mechanisms: [gate] };
const armed = () => createRewindPrompt(level, { seen: false });
const session = (step, open, x = 0, phase = 'alive') => ({
  phase,
  clock: { step },
  player: { x, y: 1 },
  mechanisms: { states: { portcullis: { open, lift: 0 } } },
});
const trigger = (state = armed(), events = []) =>
  stepRewindPrompt(state, session(269, true), session(270, false), events);

describe('one-time rewind lesson', () => {
  it('stays off without an explicitly opted-in gate, and starts done when already seen', () => {
    for (const mechanisms of [undefined, [], [{ ...gate, rewindPrompt: false }], [{ ...gate, type: 'other' }]]) {
      const noPrompt = { ...level, mechanisms };
      expect(findRewindPromptGate(noPrompt)).toBeNull();
      const state = createRewindPrompt(noPrompt, { seen: false });
      expect(state.status).toBe('off');
      expect(trigger(state)).toEqual({ state, shown: false });
    }
    const seen = createRewindPrompt(level, { seen: true });
    expect(seen.status).toBe('done');
    expect(trigger(seen).state).toBe(seen);
  });
  it('shows once on a forward close on the wrong side, including the pushed center', () => {
    const state = Object.freeze(armed());
    const result = trigger(state);
    expect(result.shown).toBe(true);
    expect(result.state.status).toBe('visible');
    expect(state.status).toBe('armed');
    const pushed = stepRewindPrompt(state, session(269, true, gate.x), session(270, false, 6.349), []);
    expect(pushed.shown).toBe(true);
    expect(trigger(result.state).shown).toBe(false);
  });
  it('ignores the exit side, non-alive previous steps, backward closes, opening, and unchanged gates', () => {
    const state = armed();
    const cases = [
      [session(269, true), session(270, false, 10)],
      [session(181, true), session(179, false)],
      [session(179, false), session(180, true)],
      [session(270, false), session(271, false)],
      [session(269, true, 0, 'dying'), session(270, false)],
      [session(269, true), session(269, false)],
    ];
    for (const [before, after] of cases)
      expect(stepRewindPrompt(state, before, after, [])).toEqual({ state, shown: false });
  });
  it.each(['restart', 'death'])('ignores a %s reset as a close or learned rewind', (cause) => {
    const state = armed();
    const events = [{ type: 'reset', cause }];
    expect(stepRewindPrompt(state, session(210, true), session(0, false), events).state).toBe(state);
    // Even an inconsistent forward reset cannot act as a close.
    expect(trigger(state, events).shown).toBe(false);
    const visible = trigger().state;
    expect(stepRewindPrompt(visible, session(270, false), session(0, false), events).state).toBe(visible);
  });
  it('accumulates only actual rewound steps and stays done on subsequent closes', () => {
    let state = Object.freeze(trigger().state);
    state = stepRewindPrompt(state, session(270, false), session(264, false), []).state;
    expect(state).toMatchObject({ status: 'visible', rewoundSteps: 6 });
    expect(stepRewindPrompt(state, session(264, false), session(267, false), []).state).toBe(state);
    state = stepRewindPrompt(state, session(267, false), session(259, false), []).state;
    expect(state).toMatchObject({ status: 'visible', rewoundSteps: 14 });
    state = stepRewindPrompt(state, session(259, false), session(258, false), []).state;
    expect(state).toMatchObject({ status: 'done', rewoundSteps: 15 });
    expect(trigger(state)).toEqual({ state, shown: false });
  });
  it('keeps the lesson through a death and its reset, and hides on completion', () => {
    const result = stepRewindPrompt(armed(), session(269, true), session(270, false, 0, 'dying'), [{ type: 'died' }]);
    expect(result.shown).toBe(true);
    const reset = stepRewindPrompt(result.state, session(270, false, 0, 'dying'), session(0, false), [
      { type: 'reset', cause: 'death' },
    ]);
    expect(reset.state).toBe(result.state);
    expect(stepRewindPrompt(reset.state, session(0, false), session(0, false, 0, 'complete'), []).state.status).toBe(
      'done',
    );
    expect(
      stepRewindPrompt(reset.state, session(0, false), session(0, false), [{ type: 'completed' }]).state.status,
    ).toBe('done');
  });
  it('uses the thickness axis, includes the plane, and supports either exit side', () => {
    const horizontal = { ...gate, w: 3, d: 0.3 };
    expect(isOnWrongSide(horizontal, { x: 15, y: 5 }, { x: 20, y: 1 })).toBe(true);
    expect(isOnWrongSide(horizontal, { x: 15, y: 5 }, { x: 20, y: 2 })).toBe(false);
    expect(isOnWrongSide(horizontal, { x: 15, y: -5 }, { x: 20, y: 2 })).toBe(true);
    expect(isOnWrongSide(gate, { x: -5, y: 1 }, { x: 6, y: 1 })).toBe(false);
  });
  it('persists the seen flag per profile, with no write when no profile is active', () => {
    const now = '2026-11-06T12:00:00.000Z';
    const empty = createDefaultSave(now);
    expect(setFlag(empty, REWIND_CARD_FLAG, true, now)).toBe(empty);
    let save = createProfile(empty, 0, 'First', now);
    save = setFlag(save, REWIND_CARD_FLAG, true, now);
    expect(createRewindPrompt(level, { seen: getFlag(getActiveProfile(save), REWIND_CARD_FLAG) }).status).toBe('done');
    save = createProfile(save, 1, 'Second', now);
    expect(createRewindPrompt(level, { seen: getFlag(getActiveProfile(save), REWIND_CARD_FLAG) }).status).toBe('armed');
    save = selectProfile(save, 0);
    expect(getFlag(getActiveProfile(save), REWIND_CARD_FLAG)).toBe(true);
  });
  it('fires exactly once across real gate closes, reopening, and rewinding in a real stage fixture', () => {
    const fixture = fixtureFromLevel(gatehouseLevel);
    let current = createSession(fixture.world);
    let state = createRewindPrompt(fixture.level, { seen: false });
    let shown = 0;
    const advance = (direction, ticks) => {
      for (let i = 0; i < ticks; i++) {
        const result = stepSession(
          current,
          { movement: { x: 0, y: 0, timeMode: true }, timeDirection: direction },
          SIM.stepSeconds,
          fixture.world,
        );
        const prompt = stepRewindPrompt(state, current, result.session, result.events);
        shown += Number(prompt.shown);
        state = prompt.state;
        current = result.session;
      }
    };
    advance(1, 270);
    expect(state.status).toBe('visible');
    expect(shown).toBe(1);
    advance(-1, 60);
    expect(state.status).toBe('done');
    advance(1, 60);
    expect(shown).toBe(1);
    expect(current.phase).toBe('alive');
  });
});
