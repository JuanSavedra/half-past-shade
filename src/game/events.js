// @ts-check

/** @import { SessionEvent } from '../types.js' */

/** Session event types. lampToggled, pushed and mechanismChanged are reserved and not emitted yet. */
export const EVENT = Object.freeze({
  died: 'died',
  reset: 'reset',
  completed: 'completed',
  hourCrossed: 'hourCrossed',
  timeLimitReached: 'timeLimitReached',
  lampToggled: 'lampToggled',
  pushed: 'pushed',
  mechanismChanged: 'mechanismChanged',
});

/**
 * @param {SessionEvent[]} events
 * @param {SessionEvent['type']} type
 * @returns {boolean}
 */
export function hasEvent(events, type) {
  return events.some((event) => event.type === type);
}
