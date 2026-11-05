import { describe, expect, it } from 'vitest';
import { PLAYER, SIM, SUN } from '../src/config.js';
import {
  indexOfStage,
  isCampaignStage,
  firstStageId,
  nextStageId,
  previousStageId,
  previousStageIds,
  createCampaign,
  stepCampaign,
  advanceCampaign,
} from '../src/game/campaign.js';
import { levelRegistry } from '../src/level/registry.js';
import { createWorld } from '../src/level/world.js';
import { clockHour, hourToClockStep } from '../src/time/clock.js';
import { hasReachedExit } from '../src/game/objectives.js';
import { hasEvent } from '../src/game/events.js';
import { isPointInShadow } from '../src/shadow/query.js';

const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false };
const hourOf = (state, all) => clockHour(state.session.clock, all[state.stageId].time);
const { order } = levelRegistry;
const level = (id) => levelRegistry.getLevel(id);
const worlds = () => Object.fromEntries(levelRegistry.allIds.map((id) => [id, createWorld(level(id))]));

describe('floating island progression', () => {
  it('keeps the opening stages daytime-only within explicit windows', () => {
    for (const id of ['first-shade', 'forest-entrance']) {
      const { time } = level(id);
      expect(time, id).toBeDefined();
      expect(time.min).toBeGreaterThanOrEqual(SUN.sunriseHour);
      expect(time.max).toBeLessThan(SUN.sunsetHour);
    }
  });

  it('starts the campaign in real tree shade, clear of solid footprints', () => {
    const all = worlds();
    const state = createCampaign(levelRegistry.defaultLevelId, all);
    expect(state.stageId).toBe('first-shade');
    expect(state.session.clock.step).toBe(0);
    expect(hourOf(state, all)).toBe(all['first-shade'].time.min);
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
    expect(advanceCampaign(state, all, order)).toBe(state);
    expect(() => createCampaign('unknown', all)).toThrow();
  });

  it('does not let a direct walk at dawn skip the shadow-turning puzzle', () => {
    const all = worlds();
    let state = createCampaign(levelRegistry.defaultLevelId, all);
    const goal = level('first-shade').exit;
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
    expect(hourOf(state, all)).toBe(all['first-shade'].time.min);
    expect(advanceCampaign(state, all, order)).toBe(state);
  });

  it('reaches the opposite flag by turning the tree shadow during daylight, then safely enters the forest', () => {
    const all = worlds();
    let state = createCampaign(levelRegistry.defaultLevelId, all);
    const goal = level('first-shade').exit;
    const expectAlive = (action) =>
      expect(
        state.session.phase,
        JSON.stringify({ action, hour: hourOf(state, all), player: state.session.player }),
      ).toBe('alive');
    const events = [];
    function step(input, deltaSeconds) {
      const result = stepCampaign(state, input, deltaSeconds, all);
      state = result.campaign;
      events.push(...result.events);
    }
    function walkTo(x, y) {
      for (let frame = 0; frame < 3000 && state.session.phase === 'alive'; frame++) {
        const dx = x - state.session.player.x,
          dy = y - state.session.player.y;
        const distance = Math.hypot(dx, dy);
        if (distance < 1e-7) break;
        step({ ...idle, movement: { x: dx, y: dy, timeMode: false } }, Math.min(1 / 60, distance / PLAYER.speed));
        expect(
          state.session.phase,
          JSON.stringify({ target: { x, y }, hour: hourOf(state, all), player: state.session.player }),
        ).not.toBe('dying');
      }
      if (state.session.phase !== 'complete') {
        expect(Math.hypot(state.session.player.x - x, state.session.player.y - y)).toBeLessThan(1e-6);
      }
    }
    function advanceTo(hour) {
      const target = hourToClockStep(hour, all[state.stageId].time);
      for (let frame = 0; frame < 2000 && state.session.clock.step < target; frame++) {
        step({ ...idle, movement: { x: 0, y: 0, timeMode: true }, timeDirection: 1 }, SIM.stepSeconds);
        expectAlive(`advance to ${hour}`);
      }
      expect(state.session.clock.step).toBe(target);
      expect(hourOf(state, all)).toBe(hour);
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
    expect(events.filter((event) => event.type === 'completed')).toHaveLength(1);
    expect(hasEvent(events, 'died')).toBe(false);
    expect(state.session.sun.isDaytime).toBe(true);
    expect(state.session.sun.direction.x).toBeLessThan(0);
    expect(hourOf(state, all)).toBeGreaterThan(all['first-shade'].time.min);
    // Contact counts before the center reaches the cloth's own footprint.
    expect(Math.hypot(state.session.player.x - goal.x, state.session.player.y - goal.y)).toBeGreaterThan(goal.radius);
    const next = advanceCampaign(state, all, order);
    expect(next.stageId).toBe('forest-entrance');
    expect(next.session.phase).toBe('alive');
    expect(next.session.player).toMatchObject(level('forest-entrance').start);
    expect(next.session.player.distance).toBe(0);
    expect(next.session.clock.step).toBe(0);
    expect(hourOf(next, all)).toBe(all['forest-entrance'].time.min);
    expect(isPointInShadow(next.session.player, next.session.shadows)).toBe(true);
    expect(advanceCampaign(next, all, order)).toBe(next);
  });

  it('keeps death and reset on the active island instead of advancing or returning to island one', () => {
    const all = worlds();
    let first = createCampaign(levelRegistry.defaultLevelId, all);
    first.session.player = { ...first.session.player, x: 5, y: 5 };
    const died = stepCampaign(first, idle, 0, all);
    expect(died.events).toContainEqual({ type: 'died' });
    expect(died.events).not.toContainEqual({ type: 'completed' });
    expect(advanceCampaign(died.campaign, all, order)).toBe(died.campaign);
    const resetFirst = stepCampaign(died.campaign, { ...idle, restart: true }, 0, all).campaign;
    expect(resetFirst.stageId).toBe('first-shade');
    expect(resetFirst.session.player).toMatchObject(level('first-shade').start);
    const second = createCampaign('forest-entrance', all);
    const shifted = stepCampaign(
      second,
      { ...idle, timeDirection: 1, movement: { x: 0, y: 0, timeMode: true } },
      1,
      all,
    ).campaign;
    const resetSecond = stepCampaign(shifted, { ...idle, restart: true }, 0, all).campaign;
    expect(resetSecond.stageId).toBe('forest-entrance');
    expect(shifted.session.clock.step).toBeGreaterThan(0);
    expect(resetSecond.session.clock.step).toBe(0);
    expect(hourOf(resetSecond, all)).toBe(all['forest-entrance'].time.min);
    expect(resetSecond.session.player).toMatchObject(level('forest-entrance').start);
  });

  it('lets reset cancel a completed flag before the next island is entered', () => {
    const all = worlds();
    const state = createCampaign(levelRegistry.defaultLevelId, all);
    state.session.phase = 'complete';
    const reset = stepCampaign(state, { ...idle, restart: true }, 0, all).campaign;
    expect(reset.session.phase).toBe('alive');
    expect(reset.stageId).toBe('first-shade');
    expect(advanceCampaign(reset, all, order)).toBe(reset);
  });

  it('reconstructs only earlier campaign islands and keeps the courtyard outside the sequence', () => {
    expect(previousStageIds(order, 'first-shade')).toEqual([]);
    expect(previousStageIds(order, 'forest-entrance')).toEqual(['first-shade']);
    expect(previousStageIds(order, 'castle-courtyard')).toEqual([]);
    const all = worlds();
    const last = createCampaign('forest-entrance', all);
    last.session.phase = 'complete';
    expect(advanceCampaign(last, all, ['first-shade', 'forest-entrance'])).toBe(last);
    expect(createCampaign('castle-courtyard', all).stageId).toBe('castle-courtyard');
  });

  it('advances every completed stage only to the next stage with a level file, skipping pending ids', () => {
    const all = worlds();
    for (const id of order.slice(0, -1)) {
      const state = createCampaign(id, all);
      state.session.phase = 'complete';
      const next = advanceCampaign(state, all, order);
      const expected = levelRegistry.plannedOrder
        .slice(levelRegistry.plannedOrder.indexOf(id) + 1)
        .find((planned) => !levelRegistry.isPending(planned));
      expect(next.stageId, id).toBe(expected);
      expect(levelRegistry.isPending(next.stageId)).toBe(false);
      expect(next.session.phase).toBe('alive');
      expect(next.session.clock.step).toBe(0);
      expect(next.session.player).toMatchObject(level(next.stageId).start);
    }
    const last = createCampaign(order[order.length - 1], all);
    last.session.phase = 'complete';
    expect(advanceCampaign(last, all, order)).toBe(last);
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
    const state = createCampaign(levelRegistry.defaultLevelId, all);
    const { x, y } = level('first-shade').exit;
    state.session.player = { ...state.session.player, x, y };
    state.session.shadows = [];
    const result = stepCampaign(state, idle, 0, all);
    expect(result.events).toContainEqual({ type: 'died' });
    expect(result.events).not.toContainEqual({ type: 'completed' });
    expect(result.campaign.session.phase).toBe('dying');
    expect(advanceCampaign(result.campaign, all, order)).toBe(result.campaign);
  });
});

describe('campaign order', () => {
  const planned = ['meadow', 'forest', 'gate'];

  it('returns the index of a stage and -1 for an id outside the campaign', () => {
    expect(indexOfStage(planned, 'forest')).toBe(1);
    expect(indexOfStage(planned, 'courtyard')).toBe(-1);
    expect(isCampaignStage(planned, 'gate')).toBe(true);
    expect(isCampaignStage(planned, 'courtyard')).toBe(false);
  });

  it('returns the next stage and null after the last stage', () => {
    expect(nextStageId(planned, 'meadow')).toBe('forest');
    expect(nextStageId(planned, 'gate')).toBeNull();
  });

  it('returns the previous stage and null before the first stage', () => {
    expect(previousStageId(planned, 'gate')).toBe('forest');
    expect(previousStageId(planned, 'meadow')).toBeNull();
  });

  it('lists earlier stages oldest first and none outside the campaign', () => {
    expect(previousStageIds(planned, 'gate')).toEqual(['meadow', 'forest']);
    expect(previousStageIds(planned, 'meadow')).toEqual([]);
    expect(previousStageIds(planned, 'courtyard')).toEqual([]);
  });

  it('skips pending stages because the order contains only available stages', () => {
    const available = ['meadow', 'gate'];
    expect(nextStageId(available, 'meadow')).toBe('gate');
    expect(previousStageId(available, 'gate')).toBe('meadow');
    expect(previousStageIds(available, 'gate')).toEqual(['meadow']);
  });

  it('returns null neighbors for a level outside the campaign such as the courtyard', () => {
    expect(nextStageId(order, 'castle-courtyard')).toBeNull();
    expect(previousStageId(order, 'castle-courtyard')).toBeNull();
  });

  it('returns null as the first stage of an empty order', () => {
    expect(firstStageId([])).toBeNull();
    expect(firstStageId(planned)).toBe('meadow');
  });

  it('does not advance from the last stage of the given order', () => {
    const all = worlds();
    const first = createCampaign('first-shade', all);
    first.session.phase = 'complete';
    expect(advanceCampaign(first, all, ['first-shade'])).toBe(first);
    expect(advanceCampaign(first, all, ['first-shade', 'forest-entrance']).stageId).toBe('forest-entrance');
  });

  it('rejects creating a campaign for a stage without a world', () => {
    const all = worlds();
    const missing = levelRegistry.pending[0] ?? 'missing-stage';
    expect(() => createCampaign(missing, all)).toThrow(`Unknown stage: ${missing}`);
  });
});
