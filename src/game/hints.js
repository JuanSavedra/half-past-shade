// @ts-check
import { EVENT } from './events.js';

/** @typedef {{deaths:number, revealed:number}} HintState */
/** @typedef {{offerAfterDeaths:number, available:number}} HintRules */
/** @typedef {{hasHints:boolean, offered:boolean, revealed:number, canRevealMore:boolean, nextLevel:'vague'|'direct'|null}} HintView */

/** @param {number} value */
const count = (value) => (Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0);
/** @returns {HintState} */
export const createHintState = () => ({ deaths: 0, revealed: 0 });

/** @param {HintState} state @param {readonly {type:string}[]} events @returns {HintState} */
export function stepHints(state, events) {
  const deaths = events.filter((event) => event.type === EVENT.died).length;
  return deaths ? { ...state, deaths: state.deaths + deaths } : state;
}

/** @param {HintState} state @param {HintRules} rules @returns {HintState} */
export function revealNextHint(state, rules) {
  const available = count(rules.available);
  return state.revealed >= available ? state : { ...state, revealed: Math.min(available, count(state.revealed) + 1) };
}

/** @param {HintState} state @param {HintRules} rules */
export function isHintOffered(state, rules) {
  const threshold = Math.max(1, count(rules.offerAfterDeaths));
  return (
    count(rules.available) > 0 &&
    state.revealed < count(rules.available) &&
    state.deaths >= threshold * (count(state.revealed) + 1)
  );
}

/** @param {HintState} state @param {HintRules} rules @returns {HintView} */
export function getHintView(state, rules) {
  const available = count(rules.available);
  const revealed = Math.min(available, count(state.revealed));
  const canRevealMore = revealed < available;
  return {
    hasHints: available > 0,
    offered: isHintOffered(state, rules),
    revealed,
    canRevealMore,
    nextLevel: canRevealMore ? (revealed === 0 ? 'vague' : 'direct') : null,
  };
}
