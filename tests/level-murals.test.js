import { describe, expect, it } from 'vitest';
import { compileLevel } from '../src/level/compile.js';
import { validateLevel } from '../src/level/validate.js';
import leavingTheCave from '../levels/01-leaving-the-cave.json';

// Murals are wall paintings drawn by the models. Shadows, collision, covers, voids, and safety all come from the
// compiled geometry, so a mural must never reach it.
describe('level murals', () => {
  it('compiles identical parts, colliders, covers, and voids with and without murals', () => {
    expect(leavingTheCave.murals.length).toBeGreaterThan(0);
    const painted = compileLevel(leavingTheCave);
    const bare = structuredClone(leavingTheCave);
    delete bare.murals;
    const plain = compileLevel(bare);
    for (const key of ['parts', 'colliders', 'covers', 'voids']) expect(painted[key]).toEqual(plain[key]);
    expect(painted.parts.some((part) => 'motif' in part)).toBe(false);
  });

  it('rejects unknown keys, unknown motifs, empty sizes, and murals that sink into the ground', () => {
    expect(validateLevel(leavingTheCave).ok).toBe(true);
    const cases = [
      [{ facing: 'south' }, 'murals[0].facing'],
      [{ motif: 'dragon' }, 'murals[0].motif'],
      [{ w: 0 }, 'murals[0].w'],
      [{ h: -1 }, 'murals[0].h'],
      [{ z: 1, h: 2.6 }, 'murals[0].z'],
      [{ x: '1' }, 'murals[0].x'],
    ];
    for (const [change, path] of cases) {
      const level = structuredClone(leavingTheCave);
      Object.assign(level.murals[0], change);
      const { ok, errors } = validateLevel(level);
      expect(ok, path).toBe(false);
      expect(errors.map((error) => error.path)).toContain(path);
    }
    const level = structuredClone(leavingTheCave);
    level.murals = {};
    expect(validateLevel(level).ok).toBe(false);
  });
});
