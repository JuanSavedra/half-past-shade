import { describe, expect, it } from 'vitest';
import { DEATH, FLOW, SIM } from '../src/config.js';
import { advance } from '../src/app/fixed-step.js';
import { createFlowState, SCREENS } from '../src/app/flow.js';
import { frameSteps, guardResumeNav, pauseRequestFor, shouldAutoPause, trackPausedSeconds } from '../src/app/pause.js';
import { createSession, stepSession } from '../src/game/session.js';

const DT = SIM.stepSeconds;
const safeShadow = {
  polygon: [
    { x: -100, y: -100 },
    { x: 100, y: -100 },
    { x: 100, y: 100 },
    { x: -100, y: 100 },
  ],
};
const world = (shadows = [safeShadow]) => ({
  start: { x: 0, y: 0 },
  colliders: [],
  lightField: {
    update: (lighting) => ({
      hour: lighting.hour,
      lights: lighting.lights.map((light) => ({ ...light, shadows })),
      directionalShadows: shadows,
    }),
  },
});
const idle = { movement: { x: 0, y: 0, timeMode: false }, timeDirection: 0, restart: false, interact: false };

function driver(initial, stage) {
  let session = initial;
  let acc = 0;
  const events = [];
  return {
    frame(running, input = idle, seconds = DT) {
      const plan = frameSteps(running, acc, seconds, DT, SIM.maxSubsteps);
      acc = plan.acc;
      for (let step = 0; step < plan.steps; step++) {
        const result = stepSession(session, input, DT, stage);
        session = result.session;
        events.push(...result.events);
      }
      return session;
    },
    snapshot: () => ({
      clock: session.clock,
      player: session.player,
      phase: session.phase,
      deathElapsed: session.deathElapsed,
      events,
    }),
  };
}

describe('pause and frame planning', () => {
  it('frameSteps plans no step and clears the accumulator while not running', () => {
    for (const seconds of [DT, 3600, Infinity, NaN])
      expect(frameSteps(false, 100, seconds, DT, 5)).toEqual({ steps: 0, acc: 0 });
  });

  it('frameSteps matches advance while running', () => {
    for (const seconds of [0, DT / 2, DT, DT * 2, 60])
      expect(frameSteps(true, DT / 4, seconds, DT, 5)).toEqual(advance(DT / 4, seconds, DT, 5));
  });

  it('first frame after resume starts from an empty accumulator', () => {
    let acc = 10;
    for (let i = 0; i < 10; i++) acc = frameSteps(false, acc, 60, DT, 5).acc;
    expect(frameSteps(true, acc, DT, DT, 5)).toEqual({ steps: 1, acc: 0 });
  });

  it('plans no step on a pause press or a gamepad disconnect frame', () => {
    for (const [pausePressed, gamepadDisconnected] of [
      [true, false],
      [false, true],
    ]) {
      expect(frameSteps(!pausePressed && !gamepadDisconnected, DT / 2, DT, DT, 5)).toEqual({ steps: 0, acc: 0 });
    }
  });

  it('shouldAutoPause pauses on blur, hidden and fullscreen changes but not on becoming visible', () => {
    for (const hidden of [true, false]) {
      expect(shouldAutoPause('blur', hidden)).toBe(true);
      expect(shouldAutoPause('fullscreenchange', hidden)).toBe(true);
      expect(shouldAutoPause('focus', hidden)).toBe(false);
    }
    expect(shouldAutoPause('visibilitychange', true)).toBe(true);
    expect(shouldAutoPause('visibilitychange', false)).toBe(false);
  });

  it('pauseRequestFor only requests a pause while the simulation is running', () => {
    for (const screen of SCREENS)
      expect(pauseRequestFor({ ...createFlowState(), screen })).toEqual(
        ['playing', 'immunityLap'].includes(screen) ? { type: 'pause' } : null,
      );
  });

  it('trackPausedSeconds counts only while paused and restarts on every entry', () => {
    let seconds = trackPausedSeconds(0, 'paused', 0.1);
    for (const delta of [NaN, Infinity, -1]) expect(trackPausedSeconds(seconds, 'paused', delta)).toBe(seconds);
    seconds = trackPausedSeconds(seconds, 'paused', 0.2);
    expect(seconds).toBeCloseTo(0.3);
    for (const screen of ['playing', 'levelSelect', 'options']) {
      expect(trackPausedSeconds(seconds, screen, 100)).toBe(0);
      expect(trackPausedSeconds(0, 'paused', 0.1)).toBe(0.1);
    }
  });

  it('guardResumeNav drops a keyboard back right after pausing and keeps it after the guard', () => {
    const nav = Object.freeze({ vertical: 1, horizontal: -1, confirm: true, back: true });
    expect(guardResumeNav(nav, 'paused', 0, FLOW.pauseResumeGuardSeconds)).toEqual({ ...nav, back: false });
    expect(guardResumeNav(nav, 'paused', FLOW.pauseResumeGuardSeconds, FLOW.pauseResumeGuardSeconds)).toBe(nav);
    expect(guardResumeNav(nav, 'levelSelect', 0, FLOW.pauseResumeGuardSeconds)).toBe(nav);
    const confirm = { ...nav, back: false };
    expect(guardResumeNav(confirm, 'paused', 0, FLOW.pauseResumeGuardSeconds)).toBe(confirm);
  });

  it('pausing does not change the simulation', () => {
    const stage = world();
    const initial = createSession(stage);
    const continuous = driver(initial, stage);
    const paused = driver(initial, stage);
    for (let i = 0; i < 30; i++) {
      if (i === 10) {
        const before = paused.snapshot();
        for (let j = 0; j < 120; j++) paused.frame(false, idle, 10);
        expect(paused.snapshot()).toEqual(before);
      }
      const input = { ...idle, movement: { x: 1, y: 0, timeMode: true }, timeDirection: i < 15 ? 1 : -1 };
      continuous.frame(true, input);
      paused.frame(true, input);
    }
    expect(paused.snapshot()).toEqual(continuous.snapshot());
    expect(paused.snapshot().player.x).toBeGreaterThan(0);
  });

  it('pausing mid-death keeps deathElapsed and resumes the same crumble', () => {
    const stage = world([]);
    let dying = stepSession(createSession(stage), idle, DT, stage).session;
    dying = stepSession(dying, idle, DT, stage).session;
    expect(dying.phase).toBe('dying');
    expect(dying.deathElapsed).toBe(DT);
    const continuous = driver(dying, stage);
    const paused = driver(dying, stage);
    for (let i = 0; i < 120; i++) expect(paused.frame(false, idle, 1)).toBe(dying);
    let steps = 1;
    while (continuous.snapshot().phase === 'dying') {
      continuous.frame(true);
      paused.frame(true);
      steps++;
    }
    expect(steps).toBe(Math.ceil(DEATH.durationSeconds / DT));
    expect(paused.snapshot()).toEqual(continuous.snapshot());
    expect(paused.snapshot().events).toContainEqual({ type: 'reset', cause: 'death' });
  });
});
