// @ts-check
// CRT post-processing filter.
/** @typedef {{enabledByDefault:boolean,resolutionScale:number,samples:number,scanlineIntensity:number,scanlinePeriodCss:number,vignetteStrength:number,vignetteStart:number,aberrationPx:number,colorLevels:number,ditherStrength:number}} CrtConfig */
/** Prototype only: final intensity and default require the visual review. @type {Readonly<CrtConfig>} */
export const CRT = Object.freeze({
  enabledByDefault: false,
  resolutionScale: 1,
  samples: 4,
  scanlineIntensity: 0.08,
  scanlinePeriodCss: 3,
  vignetteStrength: 0.12,
  vignetteStart: 0.7,
  aberrationPx: 0.6,
  colorLevels: 48,
  ditherStrength: 0.6,
});
export const CRT_LIMITS = Object.freeze({
  scanlineIntensity: 0.25,
  vignetteStrength: 0.3,
  aberrationPx: 1.5,
  minColorLevels: 16,
  minResolutionScale: 0.5,
});
