// @ts-check
// Player-facing message for each reason the flow can reach its terminal fatal screen.

/** Same union as FlowState.fatalReason, without null. @type {readonly import('../types.js').FatalReason[]} */
export const FATAL_REASONS = Object.freeze(['webgl', 'contextLost', 'stageLoad']);

/**
 * @param {string | null | undefined} reason
 * @returns {'noWebGL' | 'contextLost' | 'levelLoadFailed' | 'fatalGeneric'} Key of COPY.
 */
export function fatalCopyKey(reason) {
  switch (reason) {
    case 'webgl':
      return 'noWebGL';
    case 'contextLost':
      return 'contextLost';
    case 'stageLoad':
      return 'levelLoadFailed';
    default:
      return 'fatalGeneric';
  }
}
