import { describe, expect, it } from 'vitest';
import { CLOCK, PLAYER } from '../src/config.js';
import {
  LEVELS,
  resolveStageId,
  resolveLaunchStageId,
  getPreviousStageIds,
  createCampaign,
  stepCampaign,
  advanceCampaign,
} from '../src/game/campaign.js';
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
    expect(
      all[state.stageId].colliders.every(
        (part) =>
          Math.hypot(
            Math.max(0, Math.abs(state.session.player.x - part.x) - part.w / 2),
            Math.max(0, Math.abs(state.session.player.y - part.y) - part.d / 2),
          ) >= PLAYER.radius,
      ),
    ).toBe(true);
    expect(advanceCampaign(state, all)).toBe(state);
    expect(resolveStageId('unknown')).toBe('first-shade');
  });

  it('does not let a direct walk at dawn skip the shadow-turning puzzle', () => {
    const all = worlds();
    let state = createCampaign(undefined, all);
    const goal = LEVELS['first-shade'].exit;
    for (let frame = 0; frame < 1200 && state.session.phase === 'alive'; frame++) {
      state = stepCampaign(
        state,
        {
          ...idle,
          movement: {
            x: goal.x - state.session.player.x,
            y: goal.y - state.session.player.y,
            timeMode: false,
          },
        },
        1 / 60,
        all,
      ).campaign;
    }
    expect(state.session.phase).toBe('dying');
    expect(state.session.clock.hour).toBe(CLOCK.startHour);
    expect(advanceCampaign(state, all)).toBe(state);
  });

  it('reaches the opposite flag by turning the tree shadow during daylight, then safely enters the forest', () => {
    const all = worlds();
    let state = createCampaign(undefined, all);
    const goal = LEVELS['first-shade'].exit;
    const expectAlive = (action) =>
      expect(
        state.session.phase,
        JSON.stringify({ action, hour: state.session.clock.hour, player: state.session.player }),
      ).toBe('alive');
    function walkTo(x, y) {
      for (let frame = 0; frame < 3000 && state.session.phase === 'alive'; frame++) {
        const dx = x - state.session.player.x,
          dy = y - state.session.player.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1e-7) break;
        state = stepCampaign(
          state,
          { ...idle, movement: { x: dx, y: dy, timeMode: false } },
          Math.min(1 / 60, distance / PLAYER.speed),
          all,
        ).campaign;
        expect(
          state.session.phase,
          JSON.stringify({ target: { x, y }, hour: state.session.clock.hour, player: state.session.player }),
        ).not.toBe('dying');
      }
      if (state.session.phase !== 'complete') {
        expect(Math.hypot(state.session.player.x - x, state.session.player.y - y)).toBeLessThan(1e-6);
      }
    }
    function advanceTo(hour) {
      for (let frame = 0; frame < 2000 && state.session.clock.hour < hour - 1e-8; frame++) {
        state = stepCampaign(
          state,
          { ...idle, movement: { x: 0, y: 0, timeMode: true }, advancingTime: true },
          Math.min(1 / 60, (hour - state.session.clock.hour) / CLOCK.hoursPerSecond),
          all,
        ).campaign;
        expectAlive(`advance to ${hour}`);
      }
      expect(state.session.clock.hour).toBeCloseTo(hour);
    }
    // Bring the broad canopy shadow inward, turn it around the tree, then stretch it east.
    walkTo(-20, -1);
    advanceTo(6.8);
    walkTo(-10, -3);
    advanceTo(7.6);
    walkTo(-4, -2);
    advanceTo(10);
    walkTo(0, -3);
    advanceTo(14);
    walkTo(4, -2);
    advanceTo(16);
    walkTo(8, -3);
    advanceTo(17);
    walkTo(18, -3);
    advanceTo(17.5);
    walkTo(goal.x, goal.y);
    expect(state.session.phase).toBe('complete');
    expect(state.session.sun.isDaytime).toBe(true);
    expect(state.session.sun.direction.x).toBeLessThan(0);
    expect(state.session.clock.hour).toBeGreaterThan(CLOCK.startHour);
    // Contact counts before the center reaches the cloth's own footprint.
    expect(Math.hypot(state.session.player.x - goal.x, state.session.player.y - goal.y)).toBeGreaterThan(goal.radius);
    const next = advanceCampaign(state, all);
    expect(next.stageId).toBe('forest-entrance');
    expect(next.session.phase).toBe('alive');
    expect(next.session.player).toMatchObject(LEVELS['forest-entrance'].start);
    expect(next.session.player.distance).toBe(0);
    expect(next.session.clock.hour).toBe(CLOCK.startHour);
    expect(isPointInShadow(next.session.player, next.session.shadows)).toBe(true);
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
    const shifted = stepCampaign(
      second,
      { ...idle, advancingTime: true, movement: { x: 0, y: 0, timeMode: true } },
      1,
      all,
    ).campaign;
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
