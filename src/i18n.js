// @ts-check
/** Supported device languages. Browser language never overrides the saved choice. */
export const LOCALES = Object.freeze(['en-US', 'pt-BR', 'es']);
export const LANGUAGE_NAMES = Object.freeze({ 'en-US': 'English', 'pt-BR': 'Português (Brasil)', es: 'Español' });

/** @param {unknown} value @returns {'en-US' | 'pt-BR' | 'es'} */
export function resolveLocale(value) {
  return value === 'pt-BR' || value === 'es' ? value : 'en-US';
}

/**
 * Merge a translation into the English catalog. Missing entries fall back by key, including hint-array entries.
 * @template T
 * @param {T} base @param {unknown} translation @returns {T}
 */
export function mergeCatalog(base, translation) {
  if (typeof base === 'string') return /** @type {T} */ (typeof translation === 'string' ? translation : base);
  if (Array.isArray(base)) {
    const entries = Array.isArray(translation) ? translation : [];
    return /** @type {T} */ (base.map((value, index) => mergeCatalog(value, entries[index])));
  }
  if (base && typeof base === 'object') {
    const entries = translation && typeof translation === 'object' ? translation : {};
    return /** @type {T} */ (
      Object.fromEntries(
        Object.entries(base).map(([key, value]) => [
          key,
          mergeCatalog(value, /** @type {Record<string, unknown>} */ (entries)[key]),
        ]),
      )
    );
  }
  return base;
}
