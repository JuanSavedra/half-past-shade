// @ts-check
import { REWIND_PROMPT } from '../config.js';
import { CLOCK_STEPS_PER_HOUR } from '../time/clock.js';
import { EVENT } from './events.js';

/** @import { GateDef, Level, Point2, Session } from '../types.js' */
/** @typedef {{status:'off'|'armed'|'visible'|'done', gateId:string|null, axis:'x'|'y', plane:number, exitSign:1|-1, rewoundSteps:number}} RewindPromptState */
/** @typedef {Pick<Session,'phase'|'player'|'clock'|'mechanisms'>} PromptSession */
export const REWIND_CARD_FLAG = 'rewindCardSeen';

/** @param {Pick<Level,'mechanisms'>} level @returns {GateDef|null} */
export function findRewindPromptGate(level) {
  return (
    /** @type {GateDef|undefined} */ (
      level.mechanisms?.find((spec) => spec.type === 'gate' && spec.rewindPrompt === true)
    ) ?? null
  );
}
/** @param {GateDef} gate @param {Point2} exit @param {Point2} point */
export function isOnWrongSide(gate, exit, point) {
  const axis = gate.w < gate.d ? 'x' : 'y';
  return (point[axis] - gate[axis]) * Math.sign(exit[axis] - gate[axis]) <= 0;
}
/** @param {Pick<Level,'mechanisms'|'exit'>} level @param {{seen:boolean}} options @returns {RewindPromptState} */
export function createRewindPrompt(level, { seen }) {
  const gate = findRewindPromptGate(level);
  if (!gate) return { status: 'off', gateId: null, axis: 'x', plane: 0, exitSign: 1, rewoundSteps: 0 };
  const axis = gate.w < gate.d ? 'x' : 'y';
  const exit = /** @type {Point2} */ (level.exit); // Validated prompt gates require an exit across the plane.
  return {
    status: seen ? 'done' : 'armed',
    gateId: gate.id,
    axis,
    plane: gate[axis],
    exitSign: exit[axis] > gate[axis] ? 1 : -1,
    rewoundSteps: 0,
  };
}
/**
 * Reads adjacent fixed steps so a close/open cycle cannot be lost in a long rendered frame.
 * @param {RewindPromptState} state @param {PromptSession} previous @param {PromptSession} next
 * @param {readonly {type:string}[]} events @returns {{state:RewindPromptState, shown:boolean}}
 */
export function stepRewindPrompt(state, previous, next, events) {
  if (state.status === 'off' || state.status === 'done') return { state, shown: false };
  const reset = events.some((event) => event.type === EVENT.reset);
  if (state.status === 'armed') {
    const before = state.gateId ? previous.mechanisms?.states[state.gateId] : undefined;
    const after = state.gateId ? next.mechanisms?.states[state.gateId] : undefined;
    if (
      !reset &&
      previous.phase === 'alive' &&
      next.clock.step > previous.clock.step &&
      before?.open === true &&
      after?.open === false &&
      (next.player[state.axis] - state.plane) * state.exitSign <= 0
    )
      return { state: { ...state, status: 'visible', rewoundSteps: 0 }, shown: true };
    return { state, shown: false };
  }
  if (next.phase === 'complete' || events.some((event) => event.type === EVENT.completed))
    return { state: { ...state, status: 'done' }, shown: false };
  const rewound = reset ? 0 : Math.max(0, previous.clock.step - next.clock.step);
  if (!rewound) return { state, shown: false };
  const rewoundSteps = state.rewoundSteps + rewound;
  return {
    state: {
      ...state,
      rewoundSteps,
      status: rewoundSteps >= REWIND_PROMPT.learnedHours * CLOCK_STEPS_PER_HOUR ? 'done' : 'visible',
    },
    shown: false,
  };
}
