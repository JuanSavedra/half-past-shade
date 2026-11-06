// @ts-check
/** @import { FlowScreen } from '../../types.js' */
/** @typedef {{ screens: readonly FlowScreen[], mount: Function, presentation?: { hud: 'hidden' | 'inert' } }} ScreenViewModule */

/** @param {Record<string, ScreenViewModule>} modules */
export function createViewRegistry(modules) {
  /** @type {Map<string, ScreenViewModule>} */
  const views = new Map();
  const paths = new Map();
  for (const [path, module] of Object.entries(modules)) {
    if (
      !module ||
      !Array.isArray(module.screens) ||
      !module.screens.length ||
      module.screens.some((screen) => typeof screen !== 'string' || !screen.length) ||
      typeof module.mount !== 'function'
    ) {
      throw new Error(`Invalid screen view: ${path}; expected screens and mount`);
    }
    for (const screen of module.screens) {
      if (views.has(screen)) throw new Error(`Duplicate screen "${screen}": ${paths.get(screen)} and ${path}`);
      views.set(screen, module);
      paths.set(screen, path);
    }
  }
  return {
    /** @param {string} screen */
    get: (screen) => views.get(screen),
    /** @param {string} screen */
    has: (screen) => views.has(screen),
    screens: () => [...views.keys()],
  };
}
