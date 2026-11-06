import { describe, expect, it } from 'vitest';
import { levelRegistry } from '../src/level/registry.js';
import { COPY } from '../src/ui/copy.js';
import { resolveStageCopy } from '../src/ui/stage-copy.js';

const REQUIRED_FIELDS = /** @type {const} */ (['name', 'chapter', 'area', 'reset', 'canvas']);

describe('stage copy', () => {
  it.each(levelRegistry.allIds)('resolves the HUD text of %s from its stage file', (id) => {
    const stage = COPY.stages[id];
    expect(stage, `src/ui/copy/stages/${id}.js`).toBeDefined();
    const resolved = resolveStageCopy(id);
    for (const field of REQUIRED_FIELDS) {
      expect(typeof stage[field] === 'string' && stage[field].trim().length > 0, `${id}.${field}`).toBe(true);
      expect(resolved[field]).toBe(stage[field]);
    }
  });
});
