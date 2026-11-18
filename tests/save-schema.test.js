import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SAVE_SCHEMA,
  SAVE_VERSION,
  createDefaultSave,
  isValidProfileName,
  migrateSave,
  sanitizeProfileName,
  sanitizeSave,
  sanitizeSettings,
} from '../src/save/schema.js';
import { DEFAULT_INPUT_PREFS } from '../src/input/bindings.js';

const NOW = '2026-11-04T12:00:00.000Z';
const LATER = '2026-11-04T12:30:00.000Z';

function profile(overrides = {}) {
  return { name: 'Ana', createdAt: NOW, updatedAt: LATER, lastPlayedAt: LATER, stages: {}, flags: {}, ...overrides };
}

describe('profile names', () => {
  it('sanitizes profile names by trimming, collapsing whitespace and removing control and bidi characters', () => {
    expect(sanitizeProfileName('  Ana \t\n  Maria  ', 'Shade 1')).toBe('Ana Maria');
    expect(sanitizeProfileName('A\u0000n\u0007a', 'Shade 1')).toBe('Ana');
    expect(sanitizeProfileName('‮evil‬⁦x⁩‎', 'Shade 1')).toBe('evilx');
    expect(sanitizeProfileName('Café', 'Shade 1')).toBe('Café');
  });

  it('limits profile names to 16 code points without splitting surrogate pairs', () => {
    expect(sanitizeProfileName('abcdefghijklmnopqrstu', 'Shade 1')).toBe('abcdefghijklmnop');
    const emoji = '\u{1F319}'.repeat(20);
    const result = sanitizeProfileName(emoji, 'Shade 1');
    expect(Array.from(result)).toHaveLength(16);
    expect(result).toBe('\u{1F319}'.repeat(16));
    // A space that becomes the last character after truncation is trimmed.
    expect(sanitizeProfileName('abcdefghijklmno pq', 'Shade 1')).toBe('abcdefghijklmno');
  });

  it('falls back to the slot default name Shade N for empty or non-string names', () => {
    expect(sanitizeProfileName('', 'Shade 2')).toBe('Shade 2');
    expect(sanitizeProfileName('  ‏\t ', 'Shade 3')).toBe('Shade 3');
    expect(sanitizeProfileName(42, 'Shade 2')).toBe('Shade 2');
    expect(sanitizeProfileName(null)).toBe('Shade 1');
    const save = sanitizeSave({ slots: [null, null, profile({ name: { bad: true } })] }, NOW);
    expect(save.slots[2].name).toBe('Shade 3');
  });

  it('accepts the empty name and rejects names longer than 16 code points after cleaning', () => {
    expect(isValidProfileName('')).toBe(true);
    expect(isValidProfileName('   abcdefghijklmnop   ')).toBe(true);
    expect(isValidProfileName('abcdefghijklmnopq')).toBe(false);
    expect(isValidProfileName('\u{1F319}'.repeat(16))).toBe(true);
    expect(isValidProfileName(7)).toBe(false);
  });
});

describe('settings', () => {
  it('defaults match the input layer and the device defaults', () => {
    expect(createDefaultSave(NOW).settings).toEqual({
      locale: 'en-US',
      shiftMode: DEFAULT_INPUT_PREFS.shiftMode,
      volumes: { master: 0.05, music: 0.7, sfx: 0.9, ambience: 0.8 },
      highContrast: false,
      crt: null,
      hintNotice: true,
      bindings: {},
    });
    expect(Object.isFrozen(DEFAULT_SETTINGS.volumes)).toBe(true);
  });

  it('defaults hintNotice to true and accepts only strict booleans', () => {
    expect(sanitizeSettings({}).hintNotice).toBe(true);
    expect(sanitizeSettings({ hintNotice: false }).hintNotice).toBe(false);
    expect(sanitizeSettings({ hintNotice: 0 }).hintNotice).toBe(true);
    expect(sanitizeSettings({ hintNotice: 'false' }).hintNotice).toBe(true);
    expect(sanitizeSettings({ highContrast: 1 }).highContrast).toBe(false);
    expect(sanitizeSettings({ crt: 'on' }).crt).toBe(null);
    expect(sanitizeSettings({ crt: false }).crt).toBe(false);
    expect(sanitizeSettings({ shiftMode: 'toggle' }).shiftMode).toBe('toggle');
    expect(sanitizeSettings({ shiftMode: 'press' }).shiftMode).toBe('hold');
  });

  it('clamps volumes to the 0..1 range and replaces NaN and non-numbers with defaults', () => {
    const { volumes } = sanitizeSettings({
      volumes: { master: 1.5, music: -2, sfx: Number.NaN, ambience: '0.1', extra: 0.5 },
    });
    expect(volumes).toEqual({ master: 1, music: 0, sfx: 0.9, ambience: 0.8 });
    expect(sanitizeSettings({ volumes: { master: Infinity } }).volumes.master).toBe(0.05);
  });

  it('keeps only well-formed binding overrides for known actions', () => {
    const bindings = sanitizeSettings({
      bindings: {
        interact: [
          { device: 'keyboard', code: 'KeyF', extra: 1 },
          { device: 'keyboard', code: '' },
          { device: 'gamepad', button: 3 },
          { device: 'gamepad', button: 32 },
          { device: 'gamepad', axis: 1, direction: -1 },
          { device: 'gamepad', axis: 8, direction: 1 },
          { device: 'gamepad', axis: 0, direction: 0 },
          { device: 'mouse', code: 'Left' },
          'KeyE',
        ],
        restart: [],
        pause: 'Escape',
        fly: [{ device: 'keyboard', code: 'Space' }],
        moveUp: Array.from({ length: 10 }, (_, i) => ({ device: 'keyboard', code: `Digit${i}` })),
      },
    }).bindings;
    expect(bindings).toEqual({
      interact: [
        { device: 'keyboard', code: 'KeyF' },
        { device: 'gamepad', button: 3 },
        { device: 'gamepad', axis: 1, direction: -1 },
      ],
      restart: [],
      moveUp: Array.from({ length: 8 }, (_, i) => ({ device: 'keyboard', code: `Digit${i}` })),
    });
  });
});

describe('sanitizeSave', () => {
  it('always returns exactly three slots and drops non-object entries', () => {
    expect(sanitizeSave({ slots: 'nope' }, NOW).slots).toEqual([null, null, null]);
    const save = sanitizeSave({ slots: [profile(), [profile()], 'x', profile(), profile()] }, NOW);
    expect(save.slots).toHaveLength(3);
    expect(save.slots[0].name).toBe('Ana');
    expect(save.slots[1]).toBe(null);
    expect(save.slots[2]).toBe(null);
    expect(sanitizeSave({ slots: [profile()] }, NOW).slots).toHaveLength(3);
    expect(sanitizeSave(null, NOW)).toEqual(createDefaultSave(NOW));
  });

  it('repairs invalid timestamps and stage records without inventing completion dates', () => {
    const save = sanitizeSave(
      {
        slots: [
          profile({
            createdAt: 'yesterday',
            updatedAt: 5,
            lastPlayedAt: 'x'.repeat(41),
            lastStageId: 'Bad Id',
            stages: { gatehouse: { completed: true, firstCompletedAt: 'never' }, arcade: { completed: 'yes' } },
          }),
        ],
      },
      NOW,
    );
    const [p] = save.slots;
    expect([p.createdAt, p.updatedAt, p.lastPlayedAt, p.lastStageId]).toEqual([NOW, NOW, NOW, null]);
    expect(p.stages).toEqual({
      gatehouse: { completed: true, firstCompletedAt: null },
      arcade: { completed: false, firstCompletedAt: null },
    });
  });

  it('keeps unknown but well-formed stage ids and drops malformed ones', () => {
    const stages = {
      'cut-stage': { completed: true, firstCompletedAt: NOW },
      'first-shade': { completed: true, firstCompletedAt: NOW },
      'Bad-Id': { completed: true },
      'double--dash': { completed: true },
      [`a${'-b'.repeat(40)}`]: { completed: true },
      summit: true,
    };
    const result = sanitizeSave({ slots: [profile({ stages })] }, NOW).slots[0].stages;
    expect(Object.keys(result).sort()).toEqual(['cut-stage', 'first-shade']);
    const many = Object.fromEntries(Array.from({ length: 70 }, (_, i) => [`s${i}`, { completed: true }]));
    expect(Object.keys(sanitizeSave({ slots: [profile({ stages: many })] }, NOW).slots[0].stages)).toHaveLength(64);
  });

  it('never copies __proto__ or other invalid dynamic keys', () => {
    const raw = JSON.parse(
      '{"schema":"half-past-shade.save","version":1,"activeSlot":0,"__proto__":{"polluted":true},' +
        '"slots":[{"name":"Ana","stages":{"__proto__":{"completed":true},"constructor":{"completed":true}},' +
        '"flags":{"__proto__":true,"constructor":true,"Bad":true,"ok":true,"num":1},"__proto__":{"x":1}}],' +
        '"settings":{"bindings":{"__proto__":[{"device":"keyboard","code":"KeyX"}]}}}',
    );
    const save = sanitizeSave(raw, NOW);
    const [p] = save.slots;
    expect(Object.keys(p.flags)).toEqual(['constructor', 'ok']);
    expect(Object.hasOwn(p.stages, '__proto__')).toBe(false);
    expect(Object.keys(p.stages)).toEqual(['constructor']);
    expect(Object.keys(save.settings.bindings)).toEqual([]);
    expect(Object.getPrototypeOf(save)).toBe(Object.prototype);
    expect(Object.getPrototypeOf(p.stages)).toBe(Object.prototype);
    expect({}.polluted).toBeUndefined();
    expect(Object.keys(save).sort()).toEqual(['activeSlot', 'schema', 'settings', 'slots', 'version']);
  });

  it('keeps at most 32 strictly boolean flags', () => {
    const flags = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`f${i}`, i % 2 === 0]));
    const result = sanitizeSave({ slots: [profile({ flags })] }, NOW).slots[0].flags;
    expect(Object.keys(result)).toHaveLength(32);
    expect(result.f0).toBe(true);
    expect(result.f1).toBe(false);
  });

  it('clears activeSlot when it points to an empty or invalid slot', () => {
    const slots = [profile(), null, profile()];
    expect(sanitizeSave({ activeSlot: 2, slots }, NOW).activeSlot).toBe(2);
    for (const activeSlot of [1, 3, -1, 0.5, '0', null, undefined]) {
      expect(sanitizeSave({ activeSlot, slots }, NOW).activeSlot).toBe(null);
    }
  });
});

describe('migrateSave', () => {
  it('migrateSave rejects a foreign schema and a non-integer version', () => {
    expect(migrateSave({ schema: 'other', version: 1 })).toEqual({ ok: false, reason: 'foreign-schema' });
    expect(migrateSave([1])).toEqual({ ok: false, reason: 'foreign-schema' });
    expect(migrateSave('save')).toEqual({ ok: false, reason: 'foreign-schema' });
    for (const version of [1.5, 0, -1, '1', undefined]) {
      expect(migrateSave({ schema: SAVE_SCHEMA, version })).toEqual({ ok: false, reason: 'bad-version' });
    }
    const current = { schema: SAVE_SCHEMA, version: SAVE_VERSION, slots: [] };
    const result = migrateSave(current);
    expect(result).toEqual({ ok: true, value: current, migrated: false });
    expect(result.value).not.toBe(current);
  });

  it('migrateSave reports newer versions without changing them', () => {
    const raw = Object.freeze({ schema: SAVE_SCHEMA, version: SAVE_VERSION + 1, future: true });
    expect(migrateSave(raw)).toEqual({ ok: false, reason: 'newer-version' });
    expect(raw).toEqual({ schema: SAVE_SCHEMA, version: SAVE_VERSION + 1, future: true });
  });

  it('migrateSave applies synthetic migrations in order and fails on a missing step', () => {
    const migrations = {
      1: (doc) => ({ ...doc, steps: [...(doc.steps ?? []), 1] }),
      2: (doc) => ({ ...doc, steps: [...doc.steps, 2] }),
    };
    const raw = Object.freeze({ schema: SAVE_SCHEMA, version: 1 });
    expect(migrateSave(raw, { migrations, targetVersion: 3 })).toEqual({
      ok: true,
      value: { schema: SAVE_SCHEMA, version: 3, steps: [1, 2] },
      migrated: true,
    });
    expect(
      migrateSave({ schema: SAVE_SCHEMA, version: 2, steps: [] }, { migrations, targetVersion: 3 }).value.steps,
    ).toEqual([2]);
    expect(migrateSave(raw, { migrations: { 1: migrations[1] }, targetVersion: 3 })).toEqual({
      ok: false,
      reason: 'missing-migration',
    });
    const throwing = {
      1: () => {
        throw new Error('boom');
      },
    };
    expect(migrateSave(raw, { migrations: throwing, targetVersion: 2 })).toEqual({
      ok: false,
      reason: 'migration-failed',
    });
  });
});
