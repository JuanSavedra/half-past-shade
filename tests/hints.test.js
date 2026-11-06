import { describe, expect, it } from 'vitest';
import { createHintState, stepHints, revealNextHint, isHintOffered, getHintView } from '../src/game/hints.js';

const rules = { offerAfterDeaths: 3, available: 2 };
const deaths = (state, n) =>
  stepHints(
    state,
    Array.from({ length: n }, () => ({ type: 'died' })),
  );

describe('progressive hints for one loaded stage attempt', () => {
  it('starts with no deaths and no revealed hints', () => {
    expect(createHintState()).toEqual({ deaths: 0, revealed: 0 });
    expect(getHintView(createHintState(), rules)).toEqual({
      hasHints: true,
      offered: false,
      revealed: 0,
      canRevealMore: true,
      nextLevel: 'vague',
    });
  });
  it('counts every died event including several in one frame', () => {
    expect(deaths(deaths(createHintState(), 1), 3)).toEqual({ deaths: 4, revealed: 0 });
  });
  it('ignores reset, completed, hourCrossed and timeLimitReached events', () => {
    const state = deaths(createHintState(), 2);
    expect(
      stepHints(state, [
        { type: 'reset' },
        { type: 'completed' },
        { type: 'hourCrossed' },
        { type: 'timeLimitReached' },
      ]),
    ).toBe(state);
    expect(stepHints(state, [])).toBe(state);
  });
  it('keeps deaths and revealed hints through death resets and manual restarts', () => {
    const state = revealNextHint(createHintState(), rules);
    const next = stepHints(state, [
      { type: 'died' },
      { type: 'reset', cause: 'death' },
      { type: 'reset', cause: 'restart' },
      { type: 'died' },
    ]);
    expect(next).toEqual({ deaths: 2, revealed: 1 });
  });
  it('offers the first hint on the third death, never before it', () => {
    expect(isHintOffered(deaths(createHintState(), 2), rules)).toBe(false);
    expect(getHintView(deaths(createHintState(), 3), rules)).toMatchObject({ offered: true, nextLevel: 'vague' });
  });
  it('never offers or reveals hints for a stage without them', () => {
    const none = { ...rules, available: 0 };
    const state = deaths(createHintState(), 10);
    expect(getHintView(state, none)).toEqual({
      hasHints: false,
      offered: false,
      revealed: 0,
      canRevealMore: false,
      nextLevel: null,
    });
    expect(revealNextHint(state, none)).toBe(state);
  });
  it('reveals vague before direct and stops at the final hint', () => {
    const vague = revealNextHint(createHintState(), rules);
    expect(vague.revealed).toBe(1);
    expect(getHintView(vague, rules).nextLevel).toBe('direct');
    const direct = revealNextHint(vague, rules);
    expect(direct.revealed).toBe(2);
    expect(getHintView(direct, rules)).toMatchObject({ canRevealMore: false, nextLevel: null });
    expect(revealNextHint(direct, rules)).toBe(direct);
  });
  it('lets the pause menu reveal hints before an offer without lowering the next threshold', () => {
    const state = revealNextHint(createHintState(), rules);
    expect(state).toEqual({ deaths: 0, revealed: 1 });
    expect(isHintOffered(deaths(state, 3), rules)).toBe(false);
    expect(isHintOffered(deaths(state, 6), rules)).toBe(true);
  });
  it('hides the notice after revealing and offers direct only on the sixth death', () => {
    const state = revealNextHint(deaths(createHintState(), 3), rules);
    for (let n = 0; n < 3; n++) expect(isHintOffered(deaths(state, n), rules)).toBe(false);
    const sixth = deaths(state, 3);
    expect(getHintView(sixth, rules)).toMatchObject({ offered: true, nextLevel: 'direct' });
    const all = revealNextHint(sixth, rules);
    expect(isHintOffered(deaths(all, 30), rules)).toBe(false);
  });
  it('does not mutate previous state or events', () => {
    const state = Object.freeze({ deaths: 2, revealed: 0 });
    const events = Object.freeze([Object.freeze({ type: 'died' })]);
    expect(stepHints(state, events)).toEqual({ deaths: 3, revealed: 0 });
    expect(revealNextHint(state, rules)).toEqual({ deaths: 2, revealed: 1 });
    expect(state).toEqual({ deaths: 2, revealed: 0 });
  });
  it.each([0, -4, NaN, Infinity])('treats invalid threshold %s as one death', (offerAfterDeaths) => {
    const options = { ...rules, offerAfterDeaths };
    expect(isHintOffered(createHintState(), options)).toBe(false);
    expect(isHintOffered(deaths(createHintState(), 1), options)).toBe(true);
  });
  it('normalizes rule counts and clamps the displayed reveal count to available hints', () => {
    expect(isHintOffered(deaths(createHintState(), 2), { offerAfterDeaths: 2.8, available: 2 })).toBe(true);
    for (const available of [-1, NaN, Infinity])
      expect(getHintView(createHintState(), { ...rules, available }).hasHints).toBe(false);
    expect(getHintView({ deaths: 6, revealed: 5 }, rules)).toMatchObject({
      revealed: 2,
      offered: false,
      nextLevel: null,
    });
  });
});
