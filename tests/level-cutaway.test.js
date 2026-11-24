import { describe, expect, it } from 'vitest';
import { compileLevel } from '../src/level/compile.js';
import { validateLevel } from '../src/level/validate.js';
import towerInterior from './fixtures/levels/05-tower-interior.json';

/** The level with every cutaway flag removed. */
function withoutCutaway(level) {
  const copy = structuredClone(level);
  for (const structure of copy.structures) delete structure.cutaway;
  return copy;
}

// The cutaway flag is a presentation hint: the castle model draws those structures translucent. Shadows, collision,
// covers and safety all come from the compiled parts, so the flag must never reach them.
describe('structure cutaway', () => {
  it('compiles identical parts, colliders and covers with and without cutaway', () => {
    expect(towerInterior.structures.some((structure) => structure.cutaway === true)).toBe(true);
    const flagged = compileLevel(towerInterior);
    const plain = compileLevel(withoutCutaway(towerInterior));
    expect(flagged.parts).toEqual(plain.parts);
    expect(flagged.colliders).toEqual(plain.colliders);
    expect(flagged.covers).toEqual(plain.covers);
    expect(flagged.parts.some((part) => 'cutaway' in part)).toBe(false);
  });

  it('accepts a boolean cutaway and rejects any other value', () => {
    expect(validateLevel(towerInterior).ok).toBe(true);
    const level = structuredClone(towerInterior);
    const index = level.structures.findIndex((structure) => structure.id === 'hall-divider');
    level.structures[index].cutaway = 'yes';
    const { ok, errors } = validateLevel(level);
    expect(ok).toBe(false);
    expect(errors.map((error) => error.path)).toContain(`structures[${index}].cutaway`);
  });
});
