import { describe, expect, it } from 'vitest';
import { parseCrtOverride, resolveCrtEnabled } from '../src/fx/crt-settings.js';

describe('CRT preference and quality precedence', () => {
  it.each([true, false])('lets a null preference follow build default %s', (buildDefault) => {
    expect(resolveCrtEnabled({ setting: null, buildDefault })).toBe(buildDefault);
  });
  it.each([true, false])('preserves an explicit %s setting over the opposite build default', (setting) => {
    expect(resolveCrtEnabled({ setting, buildDefault: !setting })).toBe(setting);
  });
  it.each([undefined, 'yes', 1, 0, {}])('falls back to the build default for invalid preference %j', (setting) => {
    expect(resolveCrtEnabled({ setting, buildDefault: true })).toBe(true);
    expect(resolveCrtEnabled({ setting, buildDefault: false })).toBe(false);
  });
  it('lets a development override win over the saved value', () => {
    expect(resolveCrtEnabled({ setting: false, buildDefault: false, override: true })).toBe(true);
    expect(resolveCrtEnabled({ setting: true, buildDefault: true, override: false })).toBe(false);
  });
  it('lets low quality disable every enabled preference and development override', () => {
    for (const setting of [null, true, false])
      for (const override of [null, true, false])
        expect(resolveCrtEnabled({ setting, override, buildDefault: true, qualityAllowsCrt: false })).toBe(false);
  });
  it.each([
    ['?crt=on', true],
    ['?crt=1', true],
    ['?crt=off', false],
    ['?crt=0', false],
    ['?preview=x&crt=off', false],
    ['', null],
    ['?crt=maybe', null],
    ['?crt=', null],
    ['?notcrt=on', null],
  ])('parses the development-only comparison parameter %s', (search, expected) => {
    expect(parseCrtOverride(search)).toBe(expected);
  });
});
