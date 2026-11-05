import { describe, expect, it } from 'vitest';
import { levelRegistry } from '../src/level/registry.js';
import { LEVEL_THEMES } from '../src/level/validate.js';

describe('level presentation data', () => {
  it('every registered level declares a known theme', () => {
    for (const id of levelRegistry.allIds) expect(LEVEL_THEMES, id).toContain(levelRegistry.getLevel(id).theme);
  });

  it('every campaign level declares a fixed overview camera', () => {
    for (const id of levelRegistry.order) {
      const { camera } = levelRegistry.getLevel(id);
      expect(camera, id).toBeDefined();
      expect(camera.verticalSpan, id).toBeGreaterThan(0);
      expect(camera.horizontalSpan, id).toBeGreaterThan(0);
    }
  });
});
