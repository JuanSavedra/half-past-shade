import { describe, expect, it } from 'vitest';
import { CLOCK, PLAYER } from '../src/config.js';
import { LEVELS, resolveStageId, resolveLaunchStageId, getPreviousStageIds, createCampaign, stepCampaign, advanceCampaign } from '../src/game/campaign.js';
import { createLevelWorld } from '../src/world/level.js';
import { hasReachedExit } from '../src/game/objectives.js';
import { isPointInShadow } from '../src/shadow/query.js';

const idle = { movement: { x: 0, y: 0, timeMode: false }, advancingTime: false, restart: false };
const worlds = () => Object.fromEntries(Object.entries(LEVELS).map(([id, level]) => [id, createLevelWorld(level)]));

describe('campaign entry', () => {
  it.each(['forest-entrance', 'castle-courtyard'])('ignores the stale scene parameter left by %s', (stageId) => {
    const all = worlds();
    const state = createCampaign(resolveLaunchStageId(`?scene=${stageId}`), all);
    expect(state.stageId).toBe('first-shade');
    expect(state.session.player).toMatchObject(LEVELS['first-shade'].start);
  });

  it('starts normal visits at island one with or without unrelated query parameters', () => {
    expect(resolveLaunchStageId()).toBe('first-shade');
    expect(resolveLaunchStageId('?utm_source=demo')).toBe('first-shade');
  });

  it('keeps the forest and preserved courtyard available through explicit preview links', () => {
    expect(resolveLaunchStageId('?preview=forest-entrance')).toBe('forest-entrance');
    expect(resolveLaunchStageId('?preview=castle-courtyard')).toBe('castle-courtyard');
  });
});

describe('floating island progression', () => {
  it('starts the campaign in real tree shade, clear of solid footprints', () => {
    const all = worlds();
    const state = createCampaign(undefined, all);
    expect(state.stageId).toBe('first-shade');
    expect(state.session.clock.hour).toBe(CLOCK.startHour);
    expect(isPointInShadow(state.session.player, state.session.shadows)).toBe(true);
    expect(all[state.stageId].colliders.every((part) => Math.hypot(
      Math.max(0, Math.abs(state.session.player.x - part.x) - part.w / 2),
      Math.max(0, Math.abs(state.session.player.y - part.y) - part.d / 2)) >= PLAYER.radius)).toBe(true);
    expect(advanceCampaign(state, all)).toBe(state);
    expect(resolveStageId('unknown')).toBe('first-shade');
  });

  it('allows a real dawn walk to touch the fallen flag, then enters the forest with fresh state', () => {
    const all = worlds();
    let state = createCampaign(undefined, all);
    const goal = LEVELS['first-shade'].exit;
    for (let frame = 0; frame < 240 && state.session.phase === 'alive'; frame++) {
      const input = { ...idle, movement: { x: goal.x - state.session.player.x,
        y: goal.y - state.session.player.y, timeMode: false } };
      state = stepCampaign(state, input, 1 / 120, all).campaign;
      expect(state.session.phase).not.toBe('dying');
    }
    expect(state.session.phase).toBe('complete');
    // Contact counts before the center reaches the cloth's own footprint.
    expect(Math.hypot(state.session.player.x - goal.x, state.session.player.y - goal.y)).toBeGreaterThan(goal.radius);
    const next = advanceCampaign(state, all);
    expect(next.stageId).toBe('forest-entrance');
    expect(next.session.phase).toBe('alive');
    expect(next.session.player).toMatchObject(LEVELS['forest-entrance'].start);
    expect(next.session.player.distance).toBe(0);
    expect(next.session.clock.hour).toBe(CLOCK.startHour);
    expect(isPointInShadow(next.session.player, next.session.shadows)).toBe(true);
    expect(next.tutorial.stage).toBe('move');
    expect(advanceCampaign(next, all)).toBe(next);
  });

  it('keeps death and reset on the active island instead of advancing or returning to island one', () => {
    const all = worlds();
    let first = createCampaign(undefined, all);
    first.session.player = { ...first.session.player, x: 5, y: 5 };
    const died = stepCampaign(first, idle, 0, all);
    expect(died.died).toBe(true);
    expect(advanceCampaign(died.campaign, all)).toBe(died.campaign);
    const resetFirst = stepCampaign(died.campaign, { ...idle, restart: true }, 0, all).campaign;
    expect(resetFirst.stageId).toBe('first-shade');
    expect(resetFirst.session.player).toMatchObject(LEVELS['first-shade'].start);
    const second = createCampaign('forest-entrance', all);
    const shifted = stepCampaign(second, { ...idle, advancingTime: true,
      movement: { x: 0, y: 0, timeMode: true } }, 1, all).campaign;
    const resetSecond = stepCampaign(shifted, { ...idle, restart: true }, 0, all).campaign;
    expect(resetSecond.stageId).toBe('forest-entrance');
    expect(resetSecond.session.clock.hour).toBe(CLOCK.startHour);
    expect(resetSecond.session.player).toMatchObject(LEVELS['forest-entrance'].start);
  });

  it('lets reset cancel a completed flag before the next island is entered', () => {
    const all = worlds();
    const state = createCampaign(undefined, all);
    state.session.phase = 'complete';
    const reset = stepCampaign(state, { ...idle, restart: true }, 0, all).campaign;
    expect(reset.session.phase).toBe('alive');
    expect(reset.stageId).toBe('first-shade');
    expect(advanceCampaign(reset, all)).toBe(reset);
  });

  it('reconstructs only earlier campaign islands and keeps the courtyard outside the sequence', () => {
    expect(getPreviousStageIds('first-shade')).toEqual([]);
    expect(getPreviousStageIds('forest-entrance')).toEqual(['first-shade']);
    expect(getPreviousStageIds('castle-courtyard')).toEqual([]);
    const all = worlds();
    const last = createCampaign('forest-entrance', all);
    last.session.phase = 'complete';
    expect(advanceCampaign(last, all)).toBe(last);
    expect(resolveStageId('castle-courtyard')).toBe('castle-courtyard');
  });
});

describe('flag contact', () => {
  it('includes the creature radius and exact contact but excludes a nearby miss', () => {
    const exit = { kind: 'flag', x: 0, y: 0, radius: 0.65 };
    expect(hasReachedExit({ x: PLAYER.radius + exit.radius, y: 0 }, exit)).toBe(true);
    expect(hasReachedExit({ x: PLAYER.radius + exit.radius + 0.001, y: 0 }, exit)).toBe(false);
    expect(hasReachedExit({ x: 0, y: 0 }, undefined)).toBe(false);
  });

  it('does not advance from flag contact in sunlight', () => {
    const all = worlds();
    const state = createCampaign(undefined, all);
    const { x, y } = LEVELS['first-shade'].exit;
    state.session.player = { ...state.session.player, x, y };
    state.session.shadows = [];
    const result = stepCampaign(state, idle, 0, all);
    expect(result.died).toBe(true);
    expect(result.campaign.session.phase).toBe('dying');
    expect(advanceCampaign(result.campaign, all)).toBe(result.campaign);
  });
});
