// @ts-check
// Visual effects.
export const MENU_ATMOSPHERE = {
  parallaxPixels: 4,
  parallaxEase: 7,
  settlePixels: 0.01,
  overscanPixels: 6,
  leafCount: 16,
  leafMinSize: 11,
  leafMaxSize: 22,
  leafMinSeconds: 18,
  leafMaxSeconds: 30,
  leafColors: ['#727641', '#9b934d', '#b1a15c', '#626c43'],
};

export const CRUMBLE_FX = {
  trajectorySeconds: 0.28, // Stretch the original fragment path over the full death duration.
  fragmentCount: 72,
  minSize: 0.08,
  maxSize: 0.2,
  bodyHeight: 2.3,
  bodyRadius: 0.8,
  spreadSpeed: 3.2,
  upwardSpeed: 1.4,
  gravity: 18,
  spinSpeed: 9,
  groundHeight: 0.025,
};

export const SPLASH_FX = {
  dropletCapacity: 32,
  dropletInterval: 0.09,
  dropletMinRadius: 0.065,
  dropletMaxRadius: 0.13,
  dropletHeight: 0.45,
  dropletUpwardSpeed: 2.1,
  dropletSpawnRadius: 0.72,
  dropletHorizontalSpeed: 1.7,
  dropletSidewaysSpeed: 1.15,
  dropletGravity: 10,
  dropletGroundLifetime: 0.3,
  groundOffset: 0.018,
};

export const EXIT_BEACON = {
  color: 0xf6e3b4,
  ringHeight: 0.03,
  ringWidth: 0.14,
  ringOpacity: 0.55,
  ringPulseAmplitude: 0.2,
  ringPulseSeconds: 2.2,
  markerHeight: 3.4,
  markerSize: 0.42,
  bobAmplitude: 0.18,
  bobSeconds: 2.6,
  spinRadiansPerSecond: 0.9,
  beamRadius: 0.32,
  beamHeight: 3.2,
  beamOpacity: 0.16,
  reachedRiseHeight: 0.9,
  reachedSeconds: 0.6,
  reachedScale: 0.4,
  renderOrder: 10,
  circleSegments: 32,
};

export const TIME_VIGNETTE = {
  forwardColor: '#ffb36b',
  rewindColor: '#8b98dc',
  maxOpacity: 0.34,
  blockedFactor: 0.45,
  innerStop: 0.58,
  fadeInRate: 10,
  fadeOutRate: 6,
  pulseSeconds: 1.6,
  pulseScale: 0.06,
};

export const INTERACT_PROMPT = { headOffset: 0.5, screenOffsetY: -8, fadeSeconds: 0.12 };
