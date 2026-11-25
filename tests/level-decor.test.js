import { describe, expect, it } from 'vitest';
import { compileLevel } from '../src/level/compile.js';
import { validateLevel } from '../src/level/validate.js';
import leavingTheCave from '../levels/01-leaving-the-cave.json';
import threeWindowGallery from '../levels/08-three-window-gallery.json';

const GEOMETRY = ['parts', 'colliders', 'covers', 'voids'];

/** The paths of every validation error after applying `change` to a copy of `level`. */
function errorPaths(level, change) {
  const copy = structuredClone(level);
  change(copy);
  const { ok, errors } = validateLevel(copy);
  expect(ok).toBe(false);
  return errors.map((error) => error.path);
}

// Murals and garden beds are drawn by the models. Shadows, collision, covers, voids, and safety all come from the
// compiled geometry, so decoration must never reach it.
describe('level murals', () => {
  it('compiles identical parts, colliders, covers, and voids with and without murals', () => {
    expect(leavingTheCave.murals.length).toBeGreaterThan(0);
    const bare = structuredClone(leavingTheCave);
    delete bare.murals;
    const painted = compileLevel(leavingTheCave);
    const plain = compileLevel(bare);
    for (const key of GEOMETRY) expect(painted[key]).toEqual(plain[key]);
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
    for (const [change, path] of cases)
      expect(
        errorPaths(leavingTheCave, (level) => Object.assign(level.murals[0], change)),
        path,
      ).toContain(path);
    expect(errorPaths(leavingTheCave, (level) => (level.murals = {}))).toContain('murals');
  });
});

describe('rectangular garden beds', () => {
  it('compiles identical geometry with and without the stage gardens', () => {
    const beds = threeWindowGallery.gardens.filter((garden) => garden.w !== undefined);
    expect(beds.length).toBeGreaterThan(0);
    const bare = structuredClone(threeWindowGallery);
    delete bare.gardens;
    const planted = compileLevel(threeWindowGallery);
    const plain = compileLevel(bare);
    for (const key of GEOMETRY) expect(planted[key]).toEqual(plain[key]);
  });

  it('requires either a radius or both w and d', () => {
    expect(validateLevel(threeWindowGallery).ok).toBe(true);
    const index = threeWindowGallery.gardens.findIndex((garden) => garden.w !== undefined);
    const bed = (change) => (level) => Object.assign(level.gardens[index], change);
    expect(errorPaths(threeWindowGallery, bed({ radius: 1 }))).toContain(`gardens[${index}].radius`);
    expect(errorPaths(threeWindowGallery, bed({ d: undefined }))).toContain(`gardens[${index}].d`);
    expect(errorPaths(threeWindowGallery, bed({ w: 0 }))).toContain(`gardens[${index}].w`);
    const round = (level) => {
      const garden = level.gardens[index];
      delete garden.w;
      delete garden.d;
    };
    expect(errorPaths(threeWindowGallery, round)).toContain(`gardens[${index}].radius`);
  });
});
