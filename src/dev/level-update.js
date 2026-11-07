// @ts-check
import { formatLevelErrors, validateLevel } from '../level/validate.js';

/**
 * Development only: checks a saved level file before it may replace the loaded version.
 * @param {{ file: string, text: string }} update
 * @param {(id: string) => boolean} isRegistered
 * @returns {{ ok: true, id: string, level: import('../types.js').Level }
 *   | { ok: false, severity: 'error' | 'warn', message: string }}
 */
export function parseLevelUpdate({ file, text }, isRegistered) {
  let json;
  try {
    json = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, severity: 'error', message: `[level-hmr] ${file}: invalid JSON: ${reason}` };
  }
  const base = file.slice(file.lastIndexOf('/') + 1);
  const expectedId = /^\d{2}-([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/.exec(base)?.[1] ?? base.replace(/\.json$/, '');
  const id = json && typeof json === 'object' ? json.id : undefined;
  if (id !== expectedId)
    return { ok: false, severity: 'error', message: `[level-hmr] ${file}: "id" must be "${expectedId}" (got "${id}")` };
  if (!isRegistered(id))
    return {
      ok: false,
      severity: 'warn',
      message: `[level-hmr] ${file}: ${id} is not in the registry; reload the page`,
    };
  const { ok, errors } = validateLevel(json);
  if (!ok) return { ok: false, severity: 'error', message: formatLevelErrors(id, errors) };
  return { ok: true, id, level: json };
}
