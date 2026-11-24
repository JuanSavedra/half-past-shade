import { describe, expect, it } from 'vitest';
import { selectLevelId } from '../src/level/select.js';
import { levelRegistry } from '../src/level/registry.js';

const registry = {
  defaultLevelId: 'meadow',
  has: (id) => ['meadow', 'forest', 'courtyard'].includes(id),
  isPending: (id) => id === 'gate',
};
const dev = { allowPreview: true };
const fallback = (warning = null) => ({ levelId: 'meadow', source: 'default', warning });

describe('level selection', () => {
  it('defaults to the first available campaign stage without a query', () => {
    expect(selectLevelId('', registry, dev)).toEqual(fallback());
  });

  it('selects a registered campaign stage with ?preview=', () => {
    expect(selectLevelId('?preview=forest', registry, dev)).toEqual({
      levelId: 'forest',
      source: 'preview',
      warning: null,
    });
  });

  it('opens an extra level such as the courtyard with ?preview=', () => {
    expect(selectLevelId('?preview=courtyard', registry, dev)).toMatchObject({
      levelId: 'courtyard',
      source: 'preview',
    });
  });

  it('falls back to the default with an unknown-level warning for an unknown id', () => {
    expect(selectLevelId('?preview=nope', registry, dev)).toEqual(
      fallback({ code: 'unknown-level', requested: 'nope', param: 'preview' }),
    );
  });

  it('falls back to the default with a pending-level warning for a pending campaign id', () => {
    expect(selectLevelId('?preview=gate', registry, dev)).toEqual(
      fallback({ code: 'pending-level', requested: 'gate', param: 'preview' }),
    );
  });

  it('ignores an empty or whitespace-only ?preview= value', () => {
    expect(selectLevelId('?preview=', registry, dev)).toEqual(fallback());
    expect(selectLevelId('?preview=%20%20', registry, dev)).toEqual(fallback());
  });

  it('treats ids as case-sensitive', () => {
    expect(selectLevelId('?preview=Forest', registry, dev)).toEqual(
      fallback({ code: 'unknown-level', requested: 'Forest', param: 'preview' }),
    );
  });

  it.each(['?scene=forest-entrance', '?scene=castle-courtyard', '?level=forest-entrance'])(
    'ignores legacy scene and level parameters (%s)',
    (search) => {
      expect(selectLevelId(search, levelRegistry, dev)).toEqual({
        levelId: 'leaving-the-cave',
        source: 'default',
        warning: null,
      });
    },
  );

  it('ignores unrelated query parameters', () => {
    expect(selectLevelId('?utm_source=demo', registry, dev)).toEqual(fallback());
  });

  it.each(['forest', 'gate', 'nope'])(
    'ignores ?preview= without a warning when previews are disabled, as in production builds (%s)',
    (id) => {
      expect(selectLevelId(`?preview=${id}`, registry, { allowPreview: false })).toEqual(fallback());
      expect(selectLevelId(`?preview=${id}`, registry)).toEqual(fallback());
    },
  );

  it('starts normal launches at the first stage and treats removed prototype stages as unknown', () => {
    expect(selectLevelId('', levelRegistry, dev).levelId).toBe('leaving-the-cave');
    expect(selectLevelId('?utm_source=demo', levelRegistry, dev).levelId).toBe('leaving-the-cave');
    expect(selectLevelId('?preview=leaving-the-cave', levelRegistry, dev).source).toBe('preview');
    for (const id of ['forest-entrance', 'castle-courtyard']) {
      expect(selectLevelId(`?preview=${id}`, levelRegistry, dev)).toEqual({
        levelId: 'leaving-the-cave',
        source: 'default',
        warning: { code: 'unknown-level', requested: id, param: 'preview' },
      });
    }
  });
});
