// @ts-check
/** @import {CueId,CueSpec} from '../types.js' */
/** Routing metadata only. Audio buffers are supplied separately when content is selected. @type {Readonly<Record<CueId,Readonly<CueSpec>>>} */
export const CUES = Object.freeze({
  clockBase: { bus: 'sfx', gainDb: -4, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
  clockFuture: { bus: 'sfx', gainDb: -8, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
  clockPast: { bus: 'sfx', gainDb: -8, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
  gameMusic: { bus: 'music', gainDb: 0, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
  ambienceMorning: { bus: 'ambience', gainDb: 0, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
  ambienceNight: { bus: 'ambience', gainDb: 0, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
  footstep: { bus: 'sfx', gainDb: -25, loop: false, duckSeconds: 0, minIntervalSeconds: 0 },
  uiHover: { bus: 'sfx', gainDb: -21, loop: false, duckSeconds: 0, minIntervalSeconds: 0 },
  uiSelect: { bus: 'sfx', gainDb: -21, loop: false, duckSeconds: 0, minIntervalSeconds: 0 },
  crumble: { bus: 'sfx', gainDb: -25, loop: false, duckSeconds: 0.6, minIntervalSeconds: 0.2 },
  respawn: { bus: 'sfx', gainDb: -25, loop: false, duckSeconds: 0, minIntervalSeconds: 0.2 },
  victory: { bus: 'sfx', gainDb: -21, loop: false, duckSeconds: 1.5, minIntervalSeconds: 1 },
  hourTick: { bus: 'sfx', gainDb: -9, loop: false, duckSeconds: 0, minIntervalSeconds: 0.08 },
  rewindTick: { bus: 'sfx', gainDb: -9, loop: false, duckSeconds: 0, minIntervalSeconds: 0.08 },
  timeLock: { bus: 'sfx', gainDb: -9, loop: false, duckSeconds: 0, minIntervalSeconds: 0.4 },
  lampOn: { bus: 'sfx', gainDb: -18, loop: false, duckSeconds: 0, minIntervalSeconds: 0.1 },
  lampOff: { bus: 'sfx', gainDb: -18, loop: false, duckSeconds: 0, minIntervalSeconds: 0.1 },
  gateMove: { bus: 'sfx', gainDb: -21, loop: false, duckSeconds: 0, minIntervalSeconds: 0.3 },
  mechanismMove: { bus: 'sfx', gainDb: -21, loop: false, duckSeconds: 0, minIntervalSeconds: 0.3 },
  push: { bus: 'sfx', gainDb: -25, loop: false, duckSeconds: 0, minIntervalSeconds: 0.2 },
  sizzle: { bus: 'sfx', gainDb: -25, loop: true, duckSeconds: 0, minIntervalSeconds: 0 },
});
Object.values(CUES).forEach(Object.freeze);
