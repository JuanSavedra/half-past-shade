/** @import { StageCopy } from '../../../types.js' */

const modules = import.meta.glob('./*.js', { eager: true, import: 'default' });

/** @type {Record<string, StageCopy>} */
export const STAGES_COPY = Object.fromEntries(
  Object.entries(modules)
    .filter(([path]) => path !== './index.js')
    .map(([path, copy]) => [path.slice(2, -3), copy])
    .sort(([a], [b]) => a.localeCompare(b)),
);
