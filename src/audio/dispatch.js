// @ts-check
/** @import {AudioCommand, CueId, AudioFlowView, AudioMode} from '../types.js' */

/** Ordered frame events; malformed events are ignored and latest loop intent wins.
 * @param {readonly unknown[]} events @returns {AudioCommand[]}
 */
export function mapSessionEvents(events) {
  /** @type {AudioCommand[]} */
  const commands = [];
  /** @type {Set<CueId>} */
  const played = new Set();
  /** @type {Map<CueId,number>} */
  const loopPositions = new Map();
  /** @param {CueId} cue */
  function play(cue) {
    if (!played.has(cue)) {
      played.add(cue);
      commands.push({ type: 'play', cue });
    }
  }
  /** @param {'startLoop'|'stopLoop'} type @param {CueId} cue */
  function loop(type, cue) {
    const index = loopPositions.get(cue);
    if (index === undefined) {
      loopPositions.set(cue, commands.length);
      commands.push({ type, cue });
    } else commands[index] = { type, cue };
  }
  for (const value of events) {
    if (!value || typeof value !== 'object') continue;
    const event = /** @type {Record<string,unknown>} */ (value);
    switch (event.type) {
      case 'died':
        loop('stopLoop', 'sizzle');
        play('crumble');
        break;
      case 'reset':
        loop('stopLoop', 'sizzle');
        if (event.cause === 'death') play('respawn');
        break;
      case 'completed':
        loop('stopLoop', 'sizzle');
        play('victory');
        break;
      case 'hourCrossed':
        if (event.direction === 1) play('hourTick');
        else if (event.direction === -1) play('rewindTick');
        break;
      case 'timeLimitReached':
        play('timeLock');
        break;
      case 'lampToggled':
        if (event.on === true) play('lampOn');
        else if (event.on === false) play('lampOff');
        break;
      case 'pushed':
        play('push');
        break;
      case 'mechanismChanged': {
        if (event.mechanismType === 'gate') {
          const before = event.previous;
          const after = event.state;
          if (
            before &&
            typeof before === 'object' &&
            'open' in before &&
            before.open === false &&
            after &&
            typeof after === 'object' &&
            'open' in after &&
            after.open === true
          )
            play('gateMove');
        } else if (typeof event.mechanismType === 'string') play('mechanismMove');
        break;
      }
      case 'dangerStarted':
        loop('startLoop', 'sizzle');
        break;
      case 'dangerEnded':
        loop('stopLoop', 'sizzle');
        break;
    }
  }
  return commands;
}
/** @param {AudioFlowView} _view @param {boolean} documentHidden @returns {AudioMode} */
export function audioMode(_view, documentHidden) {
  return documentHidden ? 'suspended' : 'running';
}
/** @param {AudioFlowView|null} previous @param {AudioFlowView} next @returns {AudioCommand[]} */
export function mapFlowChange(previous, next) {
  if (previous?.screen === next.screen && previous.returnTo === next.returnTo) return [];
  return !next.running && audioMode(next, false) === 'running' ? [{ type: 'stopLoops' }] : [];
}
