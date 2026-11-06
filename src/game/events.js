// @ts-check

/** @import { SessionEvent } from '../types.js' */

/** Session event types. */
export const EVENT = Object.freeze({
  died: 'died',
  reset: 'reset',
  completed: 'completed',
  hourCrossed: 'hourCrossed',
  timeLimitReached: 'timeLimitReached',
  lampToggled: 'lampToggled',
  pushed: 'pushed',
  mechanismChanged: 'mechanismChanged',
  dangerStarted: 'dangerStarted',
  dangerEnded: 'dangerEnded',
});

/**
 * @param {SessionEvent[]} events
 * @param {SessionEvent['type']} type
 * @returns {boolean}
 */
export function hasEvent(events, type) {
  return events.some((event) => event.type === type);
}
