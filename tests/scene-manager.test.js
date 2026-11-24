import { describe, expect, it } from 'vitest';
import { createSceneManager, LevelLoadError } from '../src/app/scene-manager.js';
import { levelRegistry } from './helpers/fixture-registry.js';
import { validateLevel } from '../src/level/validate.js';
import { compileLevel } from '../src/level/compile.js';
import { previousStageIds } from '../src/game/campaign.js';

const invalidLevel = { ...levelRegistry.getLevel('castle-courtyard'), id: 'broken-yard', theme: 'desert' };

/** The real registry plus one registered extra whose data fails validation. */
const registry = {
  has: (id) => id === invalidLevel.id || levelRegistry.has(id),
  getLevel: (id) => (id === invalidLevel.id ? invalidLevel : levelRegistry.getLevel(id)),
  getEntry: (id) =>
    id === invalidLevel.id ? { id, number: null, inCampaign: false, level: invalidLevel } : levelRegistry.getEntry(id),
};

function setup({ failBuild = () => false } = {}) {
  const log = [];
  const views = [];
  const manager = createSceneManager({
    registry,
    previousStageIds: (id) => previousStageIds(levelRegistry.order, id),
    validateLevel,
    compileLevel,
    buildView(stage) {
      log.push(`build:${stage.levelId}`);
      if (failBuild(stage)) throw new Error('view failed');
      const view = {
        stage,
        disposals: 0,
        dispose() {
          view.disposals += 1;
          log.push(`dispose:${stage.levelId}`);
        },
      };
      views.push(view);
      return view;
    },
  });
  return { manager, log, views };
}

describe('scene manager', () => {
  it('load returns a stage whose world comes from the compiled level', () => {
    const { manager, views } = setup();
    const stage = manager.load('forest-entrance');
    expect(manager.current).toBe(stage);
    expect(stage.levelId).toBe('forest-entrance');
    expect(stage.inCampaign).toBe(true);
    expect(stage.level).toBe(levelRegistry.getLevel('forest-entrance'));
    expect(stage.world.colliders).toBe(stage.compiled.colliders);
    expect(stage.world.parts).toBe(stage.compiled.parts);
    expect(stage.world.start).toEqual(stage.level.start);
    expect(stage.world.exit).toEqual(stage.level.exit);
    expect(stage.view).toBe(views[0]);
    expect(views[0].stage.world).toBe(stage.world);
  });

  it('load passes earlier campaign worlds as history in campaign order', () => {
    const { manager } = setup();
    const order = levelRegistry.order;
    const last = manager.load(order[order.length - 1]);
    expect(last.history.map((world) => world.level.id)).toEqual(order.slice(0, -1));
    expect(manager.load(order[0]).history).toEqual([]);
    const extra = manager.load('castle-courtyard');
    expect(extra.inCampaign).toBe(false);
    expect(extra.history).toEqual([]);
  });

  it('load of an unknown level throws LevelLoadError and keeps the current stage', () => {
    const { manager, views } = setup();
    const stage = manager.load('first-shade');
    let error;
    try {
      manager.load('missing-stage');
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(LevelLoadError);
    expect(error).toMatchObject({ levelId: 'missing-stage', reason: 'unknown-level', details: [] });
    expect(manager.current).toBe(stage);
    expect(views[0].disposals).toBe(0);
  });

  it('load of an invalid level reports validation details and keeps the current stage', () => {
    const { manager, views } = setup();
    const stage = manager.load('first-shade');
    let error;
    try {
      manager.load(invalidLevel.id);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(LevelLoadError);
    expect(error.levelId).toBe(invalidLevel.id);
    expect(error.reason).toBe('invalid-level');
    expect(error.details.map((issue) => issue.path)).toContain('theme');
    expect(manager.current).toBe(stage);
    expect(views).toHaveLength(1);
    expect(views[0].disposals).toBe(0);
  });

  it('load disposes the previous view exactly once before building the next', () => {
    const { manager, log, views } = setup();
    manager.load('first-shade');
    manager.load('forest-entrance');
    manager.load('forest-entrance');
    expect(log).toEqual([
      'build:first-shade',
      'dispose:first-shade',
      'build:forest-entrance',
      'dispose:forest-entrance',
      'build:forest-entrance',
    ]);
    expect(views.map((view) => view.disposals)).toEqual([1, 1, 0]);
  });

  it('unload disposes the current view once and is idempotent', () => {
    const { manager, views } = setup();
    manager.unload();
    manager.load('castle-courtyard');
    manager.unload();
    manager.unload();
    expect(manager.current).toBeNull();
    expect(views[0].disposals).toBe(1);
  });

  it('a view build failure rethrows and leaves no current stage', () => {
    const { manager, views } = setup({ failBuild: (stage) => stage.levelId === 'forest-entrance' });
    manager.load('first-shade');
    expect(() => manager.load('forest-entrance')).toThrow('view failed');
    expect(manager.current).toBeNull();
    expect(views[0].disposals).toBe(1);
    expect(manager.load('first-shade').levelId).toBe('first-shade');
  });
});

describe('scene manager view rebuild', () => {
  function counting({ failRebuild = false } = {}) {
    const calls = { validate: 0, compile: 0, build: 0 };
    const views = [];
    const manager = createSceneManager({
      registry,
      previousStageIds: (id) => previousStageIds(levelRegistry.order, id),
      validateLevel(level) {
        calls.validate += 1;
        return validateLevel(level);
      },
      compileLevel(level) {
        calls.compile += 1;
        return compileLevel(level);
      },
      buildView(stage) {
        calls.build += 1;
        if (failRebuild && calls.build > 1) throw new Error('rebuild failed');
        const view = {
          stage,
          disposals: 0,
          dispose() {
            view.disposals += 1;
          },
        };
        views.push(view);
        return view;
      },
    });
    return { manager, calls, views };
  }

  it('rebuildView disposes the old view once and keeps level, compiled, world, and history', () => {
    const { manager, views } = counting();
    const stage = manager.load('gatehouse');
    const { level, compiled, world, history } = stage;
    const rebuilt = manager.rebuildView();
    expect(rebuilt).toBe(stage);
    expect(manager.current).toBe(stage);
    expect(views.map((view) => view.disposals)).toEqual([1, 0]);
    expect(rebuilt.view).toBe(views[1]);
    expect(rebuilt).toMatchObject({ level, compiled, world, history, levelId: 'gatehouse', inCampaign: true });
    expect(rebuilt.history).toBe(history);
    expect(views[1].stage.world).toBe(world);
    expect(views[1].stage.history).toBe(history);
  });

  it('rebuildView does not validate or compile again', () => {
    const { manager, calls } = counting();
    manager.load('gatehouse');
    const loaded = { ...calls };
    manager.rebuildView();
    manager.rebuildView();
    expect(calls).toEqual({ ...loaded, build: loaded.build + 2 });
  });

  it('rebuildView throws when no stage is loaded', () => {
    const { manager, calls } = counting();
    expect(() => manager.rebuildView()).toThrow('No stage loaded');
    manager.load('first-shade');
    manager.unload();
    expect(() => manager.rebuildView()).toThrow('No stage loaded');
    expect(calls.build).toBe(1);
  });

  it('rebuildView clears the current stage when buildView throws', () => {
    const { manager, views } = counting({ failRebuild: true });
    manager.load('first-shade');
    expect(() => manager.rebuildView()).toThrow('rebuild failed');
    expect(manager.current).toBeNull();
    expect(views[0].disposals).toBe(1);
  });
});
