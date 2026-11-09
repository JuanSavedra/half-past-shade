import { describe, expect, it } from 'vitest';
import campaign from '../levels/campaign.json';
import { CASTLE_MAP_NODES, buildCastleMapModel } from '../src/ui/castle-map.js';

const ORDER = Object.freeze(['first-shade', 'forest-entrance', 'arcade', 'summit']);
const model = (overrides = {}) =>
  buildCastleMapModel({
    order: ORDER,
    numberOf: (id) => campaign.order.indexOf(id),
    isUnlocked: (id) => id === ORDER[0],
    isCompleted: () => false,
    ...overrides,
  });

describe('castle map campaign model', () => {
  it('has a map position for every planned campaign id', () => {
    for (const id of campaign.order) expect(Object.hasOwn(CASTLE_MAP_NODES, id), id).toBe(true);
  });

  it('builds nodes only for available stages, in campaign order', () => {
    const queried = [];
    const result = model({
      isUnlocked: (id) => {
        queried.push(id);
        return true;
      },
    });
    expect(result.nodes.map((node) => node.id)).toEqual(ORDER);
    expect(result.nodes.map((node) => node.number)).toEqual([0, 1, 4, 13]);
    expect(queried).toEqual(ORDER);
    expect(result.nodes.some((node) => ['gatehouse', 'castle-courtyard'].includes(node.id))).toBe(false);
    expect(model({ order: Object.freeze(['first-shade']) }).initialFocusId).toBe('first-shade');
  });

  it('rejects an available stage without a map position', () => {
    const positions = { ...CASTLE_MAP_NODES };
    delete positions.arcade;
    expect(() => model({ positions: Object.freeze(positions) })).toThrow(
      'Castle map has no position for stage "arcade"',
    );
  });

  it('focuses the first open stage when opened from the title', () => {
    const result = model({ isUnlocked: (id) => id !== 'summit', isCompleted: (id) => id === 'first-shade' });
    expect(result.initialFocusId).toBe('forest-entrance');
    expect(model({ isUnlocked: () => true, rememberedFocusId: 'arcade' }).initialFocusId).toBe('arcade');
  });

  it('focuses the current stage when opened from pause', () => {
    expect(model({ isUnlocked: () => true, currentStageId: 'arcade' }).initialFocusId).toBe('arcade');
    expect(model({ currentStageId: 'castle-courtyard' }).initialFocusId).toBe('first-shade');
  });

  it('never picks a locked stage as the initial focus', () => {
    for (const candidate of ['summit', 'gatehouse', 'castle-courtyard']) {
      const result = model({ rememberedFocusId: candidate, currentStageId: candidate });
      expect(result.initialFocusId).toBe('first-shade');
      expect(result.nodes.find((node) => node.id === result.initialFocusId).state).not.toBe('locked');
    }
    const cleared = model({ isUnlocked: () => true, isCompleted: () => true });
    expect(cleared.initialFocusId).toBe('summit');
  });
});
