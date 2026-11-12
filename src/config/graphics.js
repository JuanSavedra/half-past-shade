// @ts-check
// Graphics context handling: limits for recovering from a lost WebGL context.
export const GRAPHICS = Object.freeze({
  /** Seconds of visible frames to wait for `webglcontextrestored` before going fatal. */
  restoreTimeoutSeconds: 10,
  /** Context losses tolerated per page load; the next loss goes straight to fatal. */
  maxContextLosses: 3,
  /** Upper bound for one frame's contribution to the restore timer (hidden tabs, stalls). */
  maxTickSeconds: 0.25,
});
