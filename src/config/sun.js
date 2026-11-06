// @ts-check
// Sun path and clock-driven lighting.
export const SUN = {
  sunriseHour: 6,
  sunsetHour: 18,
  maxElevationDegrees: 65,
  minElevationDegrees: 8,
  azimuthOffsetDegrees: 0,
};

// Castle lighting prototype; final visual tuning remains configurable.
export const DAYLIGHT = {
  sunDistance: 100,
  keyframes: [
    {
      hour: 0,
      sky: 0x202336,
      ambientSky: 0x8293bf,
      ambientGround: 0x393248,
      ambientIntensity: 0.85, // bright enough at night for the dark creature to read against moon shade
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 5,
      sky: 0x343047,
      ambientSky: 0x9d8eac,
      ambientGround: 0x514052,
      ambientIntensity: 0.65,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 6,
      sky: 0xd9bcaa,
      ambientSky: 0xffdfbc,
      ambientGround: 0x9a7890,
      ambientIntensity: 1.9,
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 8,
      sky: 0xe7cda7,
      ambientSky: 0xffe5c0,
      ambientGround: 0x85708a,
      ambientIntensity: 2.4,
      sunColor: 0xffebca,
      sunIntensity: 3,
    },
    {
      hour: 12,
      sky: 0xbcd2d9,
      ambientSky: 0xffedd4,
      ambientGround: 0x85708a,
      ambientIntensity: 2.1,
      sunColor: 0xfff1dc,
      sunIntensity: 3,
    },
    {
      hour: 16,
      sky: 0xe7bd91,
      ambientSky: 0xffdbad,
      ambientGround: 0x926c77,
      ambientIntensity: 2,
      sunColor: 0xffcd8f,
      sunIntensity: 2.5,
    },
    {
      hour: 18,
      sky: 0xc37e79,
      ambientSky: 0xe9ad9c,
      ambientGround: 0x65516e,
      ambientIntensity: 1.1,
      sunColor: 0xffaa63,
      sunIntensity: 0,
    },
    {
      hour: 20,
      sky: 0x202336,
      ambientSky: 0x8293bf,
      ambientGround: 0x393248,
      ambientIntensity: 0.85, // bright enough at night for the dark creature to read against moon shade
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
    {
      hour: 24,
      sky: 0x202336,
      ambientSky: 0x8293bf,
      ambientGround: 0x393248,
      ambientIntensity: 0.85, // bright enough at night for the dark creature to read against moon shade
      sunColor: 0xffb36b,
      sunIntensity: 0,
    },
  ],
};

// Lethal moon: same directional curve as the sun, with a lower arc. Rise/set are global only, never per stage.
export const MOON = {
  riseHour: 18, // must equal SUN.sunsetHour (no unlit gap)
  setHour: 6, // must equal SUN.sunriseHour
  maxElevationDegrees: 40,
  minElevationDegrees: 12, // longest night shadow is about 4.7x the occluder height
  azimuthOffsetDegrees: 0,
  defaultPhase: 0.5, // cosmetic only: 0 = new, 0.5 = full, wraps at 1
};
