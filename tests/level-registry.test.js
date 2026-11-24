import { describe, expect, it } from 'vitest';
import { createLevelRegistry, levelRegistry } from '../src/level/registry.js';

const CAMPAIGN = { order: ['meadow', 'forest', 'gate', 'tower'] };
const file = (name) => `../../levels/${name}`;
const stage = (id) => ({ id, bounds: { minX: -1, maxX: 1, minY: -1, maxY: 1 } });
const courtyard = stage('courtyard');

function build({ modules, campaign = CAMPAIGN, extras = [courtyard] } = {}) {
  return createLevelRegistry({
    modules: modules ?? {
      [file('01-meadow.json')]: stage('meadow'),
      [file('03-gate.json')]: stage('gate'),
    },
    campaign,
    extras,
  });
}

describe('level registry', () => {
  it('keeps campaign order and exposes only stages that have a file', () => {
    const registry = build({
      modules: { [file('03-gate.json')]: stage('gate'), [file('01-meadow.json')]: stage('meadow') },
    });
    expect(registry.plannedOrder).toEqual(CAMPAIGN.order);
    expect(registry.order).toEqual(['meadow', 'gate']);
    expect(registry.defaultLevelId).toBe('meadow');
    expect(registry.has('gate')).toBe(true);
    expect(registry.has('forest')).toBe(false);
  });

  it('lists campaign ids without a file as pending, in campaign order', () => {
    const registry = build();
    expect(registry.pending).toEqual(['forest', 'tower']);
    expect(registry.isPending('forest')).toBe(true);
    expect(registry.isPending('gate')).toBe(false);
    expect(registry.isPending('courtyard')).toBe(false);
    expect(registry.getEntry('forest')).toBeUndefined();
  });

  it('derives the stage number from the file prefix and marks it as a campaign stage', () => {
    const level = stage('gate');
    const registry = build({ modules: { [file('01-meadow.json')]: stage('meadow'), [file('03-gate.json')]: level } });
    expect(registry.getEntry('gate')).toEqual({ id: 'gate', number: 3, inCampaign: true, level });
    expect(registry.getLevel('gate')).toBe(level);
  });

  it('keeps extra levels reachable but outside the campaign order', () => {
    const registry = build();
    expect(registry.has('courtyard')).toBe(true);
    expect(registry.order).not.toContain('courtyard');
    expect(registry.getEntry('courtyard')).toEqual({
      id: 'courtyard',
      number: null,
      inCampaign: false,
      level: courtyard,
    });
  });

  it('lists every reachable id with campaign stages first and extras after', () => {
    const registry = build({ extras: [stage('vault'), courtyard] });
    expect(registry.allIds).toEqual(['meadow', 'gate', 'courtyard', 'vault']);
  });

  it('rejects a file whose JSON id differs from its file name', () => {
    expect(() => build({ modules: { [file('01-meadow.json')]: stage('forest') } })).toThrow(
      '01-meadow.json: JSON id "forest" does not match file id "meadow"',
    );
  });

  it('rejects a file prefix that does not match the campaign position', () => {
    expect(() => build({ modules: { [file('02-gate.json')]: stage('gate') } })).toThrow(
      '02-gate.json: prefix 02 does not match campaign number 3',
    );
  });

  it('rejects a stage file whose id is not listed in the campaign', () => {
    expect(() => build({ modules: { [file('04-attic.json')]: stage('attic') } })).toThrow(
      '04-attic.json: id "attic" is not listed in levels/campaign.json',
    );
  });

  it('rejects a file name that does not follow the NN-id pattern', () => {
    for (const name of ['meadow.json', '0-meadow.json', '00_meadow.json', '00-Meadow.json']) {
      expect(() => build({ modules: { [file(name)]: stage('meadow') } }), name).toThrow(
        `Invalid level file name: ${name}`,
      );
    }
  });

  it('rejects duplicate ids in the campaign order', () => {
    expect(() => build({ campaign: { order: ['meadow', 'gate', 'meadow'] } })).toThrow(
      'campaign.json: duplicate id "meadow" in order',
    );
  });

  it('rejects an extra level whose id is part of the campaign', () => {
    expect(() => build({ extras: [stage('tower')] })).toThrow('Extra level "tower" is part of the campaign');
  });

  it('rejects a campaign with no available stage file', () => {
    expect(() => build({ modules: {} })).toThrow('No campaign level files found');
  });

  it('throws when getLevel is called with an unknown or pending id', () => {
    const registry = build();
    expect(() => registry.getLevel('nope')).toThrow('Unknown level: nope');
    expect(() => registry.getLevel('forest')).toThrow('Unknown level: forest');
  });

  it('rejects a zero-based file prefix', () => {
    expect(() => build({ modules: { [file('00-meadow.json')]: stage('meadow') } })).toThrow(
      '00-meadow.json: prefix 00 does not match campaign number 1',
    );
  });

  it('loads the real campaign with leaving-the-cave as stage 1 and the default', () => {
    expect(levelRegistry.getEntry('leaving-the-cave')).toMatchObject({ number: 1, inCampaign: true });
    expect(levelRegistry.defaultLevelId).toBe('leaving-the-cave');
  });

  it('plans the twenty official stages and ends on crown-keep', () => {
    expect(levelRegistry.plannedOrder).toHaveLength(20);
    expect(levelRegistry.plannedOrder.at(-1)).toBe('crown-keep');
    expect([...levelRegistry.order, ...levelRegistry.pending].sort()).toEqual([...levelRegistry.plannedOrder].sort());
    expect(levelRegistry.order).toEqual(levelRegistry.plannedOrder.filter((id) => levelRegistry.has(id)));
  });

  it('registers no level outside the campaign', () => {
    expect(levelRegistry.allIds).toEqual(levelRegistry.order);
  });
});
