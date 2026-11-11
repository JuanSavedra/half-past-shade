import { describe, expect, it } from 'vitest';
import { FATAL_REASONS, fatalCopyKey } from '../src/app/fatal.js';
import { COPY } from '../src/ui/copy.js';

describe('fatal screen messages', () => {
  it('maps every fatal reason to its own non-empty copy string', () => {
    const keys = FATAL_REASONS.map(fatalCopyKey);
    expect(new Set(keys).size).toBe(FATAL_REASONS.length);
    for (const key of keys) {
      expect(key).not.toBe('fatalGeneric');
      expect(typeof COPY[key]).toBe('string');
      expect(COPY[key].length).toBeGreaterThan(0);
    }
  });

  it('falls back to the generic message for unknown reasons', () => {
    for (const reason of [null, undefined, '', 'gpu']) expect(fatalCopyKey(reason)).toBe('fatalGeneric');
    expect(COPY.fatalGeneric.length).toBeGreaterThan(0);
  });
});
