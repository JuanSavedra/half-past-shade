// @ts-check
/** Quality always wins; null saves continue following the build's default.
 * @param {{setting?:unknown,buildDefault:boolean,override?:boolean|null,qualityAllowsCrt?:boolean}} input
 */
export function resolveCrtEnabled({ setting, buildDefault, override = null, qualityAllowsCrt = true }) {
  if (qualityAllowsCrt === false) return false;
  if (typeof override === 'boolean') return override;
  return typeof setting === 'boolean' ? setting : buildDefault === true;
}
/** The caller restricts this comparison override to development builds. @param {string} search @returns {boolean|null} */
export function parseCrtOverride(search) {
  const match = /(?:^\??|&)crt=([^&]*)/.exec(search);
  if (match?.[1] === 'on' || match?.[1] === '1') return true;
  if (match?.[1] === 'off' || match?.[1] === '0') return false;
  return null;
}
