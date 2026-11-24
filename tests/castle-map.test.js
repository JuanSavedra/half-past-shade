import { describe, expect, it } from 'vitest';
import campaign from '../levels/campaign.json';
import { CASTLE_MAP_NODES, buildCastleMapModel } from '../src/ui/castle-map.js';

const ORDER = Object.freeze(['leaving-the-cave', 'crossing-the-forest', 'awning-terrace', 'crown-keep']);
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
    expect(result.nodes.map((node) => node.number)).toEqual([0, 1, 5, 19]);
    expect(queried).toEqual(ORDER);
    expect(result.nodes.some((node) => ['service-courtyard', 'unknown-stage'].includes(node.id))).toBe(false);
    expect(model({ order: Object.freeze(['leaving-the-cave']) }).initialFocusId).toBe('leaving-the-cave');
  });

  it('rejects an available stage without a map position', () => {
    const positions = { ...CASTLE_MAP_NODES };
    delete positions['awning-terrace'];
    expect(() => model({ positions: Object.freeze(positions) })).toThrow(
      'Castle map has no position for stage "awning-terrace"',
    );
  });

  it('focuses the first open stage when opened from the title', () => {
    const result = model({ isUnlocked: (id) => id !== 'crown-keep', isCompleted: (id) => id === 'leaving-the-cave' });
    expect(result.initialFocusId).toBe('crossing-the-forest');
    expect(model({ isUnlocked: () => true, rememberedFocusId: 'awning-terrace' }).initialFocusId).toBe(
      'awning-terrace',
    );
  });

  it('never picks a locked stage as the initial focus', () => {
    for (const candidate of ['crown-keep', 'service-courtyard', 'unknown-stage']) {
      const result = model({ rememberedFocusId: candidate });
      expect(result.initialFocusId).toBe('leaving-the-cave');
      expect(result.nodes.find((node) => node.id === result.initialFocusId).state).not.toBe('locked');
    }
    const cleared = model({ isUnlocked: () => true, isCompleted: () => true });
    expect(cleared.initialFocusId).toBe('crown-keep');
  });
});
