import { afterEach, describe, expect, it } from 'vitest';
import { LOCALES, mergeCatalog, resolveLocale } from '../src/i18n.js';
import { COPY, getCopy, setLocale } from '../src/ui/copy.js';
import ptBR from '../src/ui/copy/locales/pt-BR.js';
import es from '../src/ui/copy/locales/es.js';
import { levelRegistry } from '../src/level/registry.js';
import { createStageHints } from '../src/app/stage-hints.js';
import { DEFAULT_BINDINGS } from '../src/input/bindings.js';
import { createSettingsService } from '../src/app/settings.js';
import { createDefaultSave, sanitizeSettings } from '../src/save/schema.js';
import { createSaveStore } from '../src/save/save-store.js';
import { createMemoryStorageAdapter } from '../src/save/storage.js';
import { createProfile, deleteProfile, recordStageComplete, updateSettings } from '../src/game/progress.js';

const NOW = '2026-11-18T12:00:00.000Z';
afterEach(() => setLocale('en-US'));

function compareEntries(base, translated, path = '') {
  if (typeof base === 'string') {
    expect(typeof translated, path).toBe('string');
    expect(translated.trim().length, path).toBeGreaterThan(0);
    const tokens = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
    expect(tokens(translated), path).toEqual(tokens(base));
    // Puzzle hours belong to the solution, regardless of the display language.
    expect(translated.match(/\b\d{2}:\d{2}\b/g) ?? [], path).toEqual(base.match(/\b\d{2}:\d{2}\b/g) ?? []);
    return;
  }
  expect(Object.keys(translated ?? {}).sort(), path).toEqual(Object.keys(base).sort());
  for (const [key, value] of Object.entries(base)) compareEntries(value, translated[key], `${path}.${key}`);
}

describe('language catalogs', () => {
  it('defaults to en-US and rejects unsupported saved values', () => {
    expect(COPY).toBe(getCopy('en-US'));
    for (const value of [undefined, null, '', 'pt', 'en', 'es-MX', '__proto__', {}, 42]) {
      expect(resolveLocale(value)).toBe('en-US');
      expect(getCopy(value)).toBe(getCopy('en-US'));
    }
    for (const locale of LOCALES) expect(resolveLocale(locale)).toBe(locale);
  });

  it.each([
    ['pt-BR', ptBR],
    ['es', es],
  ])('fully translates player-facing keys and preserves tokens and hours in %s', (locale, translation) => {
    const english = { ...getCopy('en-US') };
    delete english.debug;
    delete english.locale;
    compareEntries(english, translation);
    for (const id of levelRegistry.allIds) expect(getCopy(locale).stages[id].name).toBe(translation.stages[id].name);
  });

  it.each(LOCALES)('preserves the game name and exact approved credits in %s', (locale) => {
    const copy = getCopy(locale);
    expect(copy.title).toBe('Half Past Shade');
    expect(copy.credits.heading).toBe('Jogo feito por');
    expect(copy.credits.names).toEqual(['Juan Savedra', 'Vitor Savedra']);
    expect(copy.credits.jam).toBe('Um jogo para: Game Off 2026');
    expect(copy.debug).toEqual(getCopy('en-US').debug);
  });

  it('falls back by key and hint index without mutating the English source', () => {
    const english = { label: 'Play', hints: ['First', 'Second'], nested: { back: 'Back', done: 'Done' } };
    const translation = { label: 12, hints: ['Primeira'], nested: { back: 'Voltar' }, extra: 'ignored' };
    expect(mergeCatalog(english, translation)).toEqual({
      label: 'Play',
      hints: ['Primeira', 'Second'],
      nested: { back: 'Voltar', done: 'Done' },
    });
    expect(english.hints).toEqual(['First', 'Second']);
    expect(english.nested.back).toBe('Back');
  });

  it('updates translated hints with remapped bindings without losing deaths, revelations, or an open request', () => {
    const bindings = { ...DEFAULT_BINDINGS, interact: [{ device: 'keyboard', code: 'KeyF' }] };
    const hints = createStageHints('lamplit-bridge', { getBindings: () => bindings, isNoticeEnabled: () => true });
    hints.step([{ type: 'died' }, { type: 'died' }, { type: 'died' }]);
    hints.port.revealNext();
    hints.port.requestOpen();
    const original = hints.port.get();
    for (const locale of ['pt-BR', 'es', 'en-US']) {
      setLocale(locale);
      const next = hints.port.get();
      expect(next.view).toEqual(original.view);
      expect(next.texts[0]).toContain('F');
      expect(next.texts[0]).not.toContain('{interact}');
      expect(next.texts[0]).toBe(getCopy(locale).stages['lamplit-bridge'].hints[0].replace('{interact}', 'F'));
    }
    expect(hints.port.consumeOpenRequest()).toBe(true);
  });
});

describe('saved device language', () => {
  it('loads old saves as English and sanitizes language without resetting other settings or profiles', () => {
    const initial = createDefaultSave(NOW);
    delete initial.settings.locale;
    expect(sanitizeSettings(initial.settings).locale).toBe('en-US');
    for (const locale of LOCALES) {
      const settings = sanitizeSettings({
        ...initial.settings,
        locale,
        volumes: { ...initial.settings.volumes, music: 0.23 },
        shiftMode: 'toggle',
      });
      expect(settings).toMatchObject({ locale, shiftMode: 'toggle', volumes: { music: 0.23 } });
    }
  });

  it('persists language through the live settings service, reload, profile switching and deletion', () => {
    const adapter = createMemoryStorageAdapter();
    const store = createSaveStore({ adapter, namespace: 'locale-test', now: () => NOW });
    store.load();
    store.update((save) => createProfile(save, 0, 'Ana', NOW));
    const service = createSettingsService({
      initial: store.get().settings,
      sanitize: sanitizeSettings,
      persist(settings) {
        store.update((save) => updateSettings(save, settings));
        store.commitIfDirty();
      },
    });
    service.update({ locale: 'es' });
    expect(service.get().locale).toBe('es');
    store.update((save) => recordStageComplete(save, 'first-shade', NOW));
    service.flush();
    const reloaded = createSaveStore({ adapter, namespace: 'locale-test', now: () => NOW });
    expect(reloaded.load().save).toMatchObject({
      settings: { locale: 'es' },
      slots: [{ stages: { 'first-shade': { completed: true } } }, null, null],
    });
    reloaded.update((save) => createProfile(save, 1, 'Other', NOW));
    reloaded.update((save) => deleteProfile(save, 1, NOW));
    expect(reloaded.get().settings.locale).toBe('es');
    service.dispose();
  });
});
