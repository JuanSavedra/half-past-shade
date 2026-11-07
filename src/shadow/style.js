// @ts-check
import { SHADOW_STYLE } from '../config.js';
/** @import {ShadowStyle, LightField} from '../types.js' */

/** @type {WeakMap<object, {normal: Readonly<ShadowStyle>, highContrast: Readonly<ShadowStyle>}>} */
const cache = new WeakMap();
/** Stable, frozen presentation values; only a strict true opts in.
 * @param {unknown} highContrast
 * @param {typeof SHADOW_STYLE} [presets]
 * @returns {Readonly<ShadowStyle>}
 */
export function resolveShadowStyle(highContrast, presets = SHADOW_STYLE) {
  let styles = cache.get(presets);
  if (!styles) {
    /** @param {ShadowStyle} style */
    const freeze = (style) => {
      for (const key of /** @type {(keyof ShadowStyle)[]} */ (Object.keys(style))) {
        const group = style[key];
        if (group && typeof group === 'object') Object.freeze(group);
      }
      return Object.freeze(style);
    };
    styles = {
      normal: freeze({ id: 'normal', ...presets.normal }),
      highContrast: freeze({ id: 'highContrast', ...presets.normal, ...presets.highContrast }),
    };
    cache.set(presets, styles);
  }
  return highContrast === true ? styles.highContrast : styles.normal;
}

/** @param {{sun: {isDaytime: boolean}, field?: LightField}} session
 * @returns {'sun'|'moon'|null}
 */
export function getActiveDirectional(session) {
  if (!session.field) return session.sun.isDaytime ? 'sun' : null;
  const light = session.field.lights.find((light) => light.reach === null);
  return light?.kind === 'sun' || light?.kind === 'moon' ? light.kind : null;
}
