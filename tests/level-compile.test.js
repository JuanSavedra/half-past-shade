import { describe, expect, it } from 'vitest';
import { buildCastleLayout } from '../src/world/castle-layout.js';
import { buildForestLayout } from '../src/world/forest-layout.js';
import firstShade from '../levels/first-shade.json';
import forestEntrance from '../levels/forest-entrance.json';
import castleCourtyard from '../levels/castle-courtyard.json';

const GEOMETRY_KEYS = ['structureId', 'role', 'x', 'y', 'w', 'd', 'z0', 'z1'];
const pick = (part) => Object.fromEntries(GEOMETRY_KEYS.map((key) => [key, part[key]]));
const serialize = ({ parts, colliders, covers }) =>
  [
    ...parts.map((part) => `part ${JSON.stringify(part)}`),
    ...colliders.map((collider) => `collider ${JSON.stringify(pick(collider))}`),
    ...covers.map((cover) => `cover ${JSON.stringify(cover)}`),
  ].join('\n');

describe('level compilation', () => {
  it('compiles the first shade island into the same parts, colliders and covers as before the refactor', async () => {
    await expect(serialize(buildForestLayout(firstShade))).toMatchFileSnapshot(
      './__snapshots__/first-shade.compiled.txt',
    );
  });

  it('compiles the forest entrance into the same parts, colliders and covers as before the refactor', async () => {
    await expect(serialize(buildForestLayout(forestEntrance))).toMatchFileSnapshot(
      './__snapshots__/forest-entrance.compiled.txt',
    );
  });

  it('compiles the castle courtyard into the same parts, colliders and covers as before the refactor', async () => {
    await expect(serialize(buildCastleLayout(castleCourtyard))).toMatchFileSnapshot(
      './__snapshots__/castle-courtyard.compiled.txt',
    );
  });
});
