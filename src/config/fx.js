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

export const SHADOW_PORTAL = {
  spawnSeconds: 0.85,
  exitSeconds: 1.1,
  entranceRadius: 1.15,
  height: 0.045,
  ink: 0x100f1b,
  rim: 0x9b82aa,
  ripple: 0x675374,
  pulseSeconds: 2.4,
  segments: 48,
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
