// @ts-check
// Default player settings and option limits. The save layer copies these into new saves and uses them to
// replace missing or invalid values; shiftMode defaults to DEFAULT_INPUT_PREFS in src/input/bindings.js.
export const SETTINGS_DEFAULTS = {
  locale: 'en-US',
  volumes: { master: 0.05, music: 0.7, sfx: 0.9, ambience: 0.8 }, // each 0..1
  highContrast: false,
  crt: null, // null follows the build's CRT default; true/false only once the player changes it
  hintNotice: true, // false hides only the HUD's "Hint available" notice
};

export const SETTINGS = {
  commitDebounceMs: 300,
  volumeStepPercent: 5,
  rows: { shiftMode: true, volume: true, hintNotice: true, highContrast: true, crt: true },
};
