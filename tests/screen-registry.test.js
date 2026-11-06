import { describe, expect, it } from 'vitest';
import { createViewRegistry } from '../src/ui/screens/registry.js';

describe('screen registry', () => {
  const module = (screens) => ({ screens, mount() {} });
  it('rejects duplicate screens with both source paths', () => {
    expect(() => createViewRegistry({ 'a.js': module(['title']), 'b.js': module(['title']) })).toThrow(
      'Duplicate screen "title": a.js and b.js',
    );
  });
  it('rejects incomplete modules with their source paths', () => {
    for (const view of [{}, module([]), module([null]), { screens: ['title'] }]) {
      expect(() => createViewRegistry({ 'broken.js': view })).toThrow('broken.js');
    }
  });
  it('resolves every declared screen without a fallback view', () => {
    const views = { 'a.js': module(['boot', 'title']), 'b.js': module(['victory']) };
    const registry = createViewRegistry(views);
    expect(registry.screens()).toEqual(['boot', 'title', 'victory']);
    expect(registry.get('title')).toBe(views['a.js']);
    expect(registry.has('victory')).toBe(true);
    expect(registry.has('options')).toBe(false);
    expect(registry.get('options')).toBeUndefined();
  });
});
