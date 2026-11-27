import { describe, expect, it } from 'vitest';
import { FLOW, GRAPHICS } from '../src/config.js';
import { createFlowState, reduce } from '../src/app/flow.js';
import {
  createGraphicsRecovery,
  isGraphicsReady,
  pauseEventForContextLoss,
  reduceGraphicsRecovery,
} from '../src/app/graphics-recovery.js';

const LIMITS = Object.freeze({ restoreTimeoutSeconds: 1, maxContextLosses: 2, maxTickSeconds: 0.25 });
const FAIL = { type: 'fail', reason: 'contextLost' };

/** Applies events in order and returns the final state with every effect, in order. */
function run(events, state = createGraphicsRecovery(), limits = LIMITS) {
  const effects = [];
  for (const event of events) {
    const result = reduceGraphicsRecovery(Object.freeze(state), event, limits);
    state = result.state;
    effects.push(...result.effects);
  }
  return { state, effects };
}

const ticks = (count, seconds = 0.25) => Array.from({ length: count }, () => ({ type: 'tick', seconds }));

const ctx = {
  order: ['first', 'second'],
  finalStageId: 'second',
  isUnlocked: () => true,
  activeProfileId: 'p1',
  profileCount: 1,
  maxProfiles: 3,
  isValidName: () => true,
  canSkipReunion: false,
};

function flow(events, state = createFlowState()) {
  for (const event of events) state = reduce(state, event, ctx).state;
  return state;
}

const playing = () =>
  flow([
    { type: 'booted', webgl: true },
    { type: 'activate' },
    { type: 'levels' },
    { type: 'chooseStage', stageId: 'first' },
    { type: 'stageReady', stageId: 'first' },
    { type: 'tick', seconds: FLOW.transitionSeconds },
  ]);

describe('graphics recovery', () => {
  it('starts ready with no losses', () => {
    const state = createGraphicsRecovery();
    expect(state).toEqual({ status: 'ok', lostSeconds: 0, losses: 0 });
    expect(isGraphicsReady(state)).toBe(true);
  });

  it('suspends on the first context loss', () => {
    const { state, effects } = run([{ type: 'lost' }]);
    expect(state).toEqual({ status: 'lost', lostSeconds: 0, losses: 1 });
    expect(isGraphicsReady(state)).toBe(false);
    expect(effects).toEqual([{ type: 'suspend' }]);
  });

  it('restores and requests a view rebuild after a loss', () => {
    const { state, effects } = run([{ type: 'lost' }, ...ticks(2), { type: 'restored' }]);
    expect(state).toEqual({ status: 'ok', lostSeconds: 0, losses: 1 });
    expect(effects).toEqual([{ type: 'suspend' }, { type: 'rebuild' }]);
  });

  it('ignores a restore without a previous loss', () => {
    const state = createGraphicsRecovery();
    expect(reduceGraphicsRecovery(state, { type: 'restored' }, LIMITS)).toEqual({ state, effects: [] });
  });

  it('ignores a duplicate loss while already lost', () => {
    const lost = run([{ type: 'lost' }]).state;
    const result = reduceGraphicsRecovery(lost, { type: 'lost' }, LIMITS);
    expect(result.state).toBe(lost);
    expect(result.effects).toEqual([]);
  });

  it('fails with contextLost after the restore timeout of visible seconds', () => {
    const almost = run([{ type: 'lost' }, ...ticks(3)]);
    expect(almost.state).toMatchObject({ status: 'lost', lostSeconds: 0.75 });
    expect(almost.effects).toEqual([{ type: 'suspend' }]);
    const failed = run([{ type: 'tick', seconds: 0.25 }], almost.state);
    expect(failed.state).toMatchObject({ status: 'failed', lostSeconds: 1 });
    expect(failed.effects).toEqual([FAIL]);
  });

  it('clamps a single long tick to maxTickSeconds', () => {
    // A hidden tab or a stall must not consume the whole timeout in one frame.
    const { state, effects } = run([{ type: 'lost' }, { type: 'tick', seconds: 60 }]);
    expect(state).toMatchObject({ status: 'lost', lostSeconds: LIMITS.maxTickSeconds });
    expect(effects).toEqual([{ type: 'suspend' }]);
  });

  it('treats non-finite and negative tick seconds as zero', () => {
    const lost = run([{ type: 'lost' }]).state;
    for (const seconds of [Number.NaN, Infinity, -Infinity, -1, 0]) {
      expect(reduceGraphicsRecovery(lost, { type: 'tick', seconds }, LIMITS)).toEqual({ state: lost, effects: [] });
    }
  });

  it('does not advance the timer while ready', () => {
    const state = createGraphicsRecovery();
    const result = reduceGraphicsRecovery(state, { type: 'tick', seconds: 0.25 }, LIMITS);
    expect(result.state).toBe(state);
    expect(result.effects).toEqual([]);
  });

  it('starts a fresh timer on every loss', () => {
    const { state } = run([{ type: 'lost' }, ...ticks(3), { type: 'restored' }, { type: 'lost' }, ...ticks(3)]);
    expect(state).toEqual({ status: 'lost', lostSeconds: 0.75, losses: 2 });
  });

  it('fails immediately when losses exceed maxContextLosses', () => {
    const cycle = [{ type: 'lost' }, { type: 'restored' }];
    const { state, effects } = run([...cycle, ...cycle, { type: 'lost' }]);
    expect(state).toEqual({ status: 'failed', lostSeconds: 0, losses: 3 });
    expect(effects).toEqual([{ type: 'suspend' }, { type: 'rebuild' }, { type: 'suspend' }, { type: 'rebuild' }, FAIL]);
  });

  it('fails when the view rebuild fails', () => {
    const { state, effects } = run([{ type: 'lost' }, { type: 'restored' }, { type: 'rebuildFailed' }]);
    expect(state).toEqual({ status: 'failed', lostSeconds: 0, losses: 1 });
    expect(effects.at(-1)).toEqual(FAIL);
  });

  it('ignores every event after failing', () => {
    const failed = run([{ type: 'lost' }, { type: 'rebuildFailed' }]).state;
    for (const event of [
      { type: 'lost' },
      { type: 'restored' },
      { type: 'tick', seconds: 1 },
      { type: 'rebuildFailed' },
    ]) {
      expect(reduceGraphicsRecovery(failed, event, LIMITS)).toEqual({ state: failed, effects: [] });
    }
  });

  it('returns the same state object when nothing changes', () => {
    const state = createGraphicsRecovery();
    for (const event of [{ type: 'unknown' }, null, { type: 'restored' }]) {
      expect(reduceGraphicsRecovery(state, event, LIMITS).state).toBe(state);
    }
  });

  it('uses the configured limits by default', () => {
    expect(GRAPHICS.maxTickSeconds).toBeGreaterThan(0);
    expect(GRAPHICS.restoreTimeoutSeconds).toBeGreaterThan(GRAPHICS.maxTickSeconds);
    expect(GRAPHICS.maxContextLosses).toBeGreaterThanOrEqual(1);
    let state = reduceGraphicsRecovery(createGraphicsRecovery(), { type: 'lost' }).state;
    const frames = Math.ceil(GRAPHICS.restoreTimeoutSeconds / GRAPHICS.maxTickSeconds);
    for (let i = 0; i < frames - 1; i += 1) state = reduceGraphicsRecovery(state, { type: 'tick', seconds: 1 }).state;
    expect(state.status).toBe('lost');
    expect(reduceGraphicsRecovery(state, { type: 'tick', seconds: 1 }).effects).toEqual([FAIL]);
  });
});

describe('graphics recovery and the screen flow', () => {
  it('asks the flow to pause only while the simulation is running', () => {
    expect(pauseEventForContextLoss({ ...createFlowState(), screen: 'playing' })).toEqual({ type: 'pause' });
    for (const screen of [
      'paused',
      'transition',
      'victory',
      'reunion',
      'summitDeparture',
      'title',
      'options',
      'credits',
      'fatal',
    ])
      expect(pauseEventForContextLoss({ ...createFlowState(), screen })).toBe(null);
  });

  it('context loss while playing leaves the flow paused and a restore does not resume it', () => {
    const before = playing();
    expect(before.screen).toBe('playing');
    const paused = flow([pauseEventForContextLoss(before)], before);
    expect(paused.screen).toBe('paused');
    // A second loss on the pause screen asks for nothing: `pause` there would resume the game.
    expect(pauseEventForContextLoss(paused)).toBe(null);
    const restored = run([{ type: 'lost' }, { type: 'restored' }]);
    expect(restored.effects).toEqual([{ type: 'suspend' }, { type: 'rebuild' }]);
    expect(paused.screen).toBe('paused');
  });

  it('restore timeout drives the flow to fatal with reason contextLost', () => {
    const { effects } = run([{ type: 'lost' }, ...ticks(4)]);
    const fail = effects.find((effect) => effect.type === 'fail');
    const state = flow([{ type: 'fatal', reason: fail.reason }], playing());
    expect(state).toMatchObject({ screen: 'fatal', fatalReason: 'contextLost' });
  });
});
