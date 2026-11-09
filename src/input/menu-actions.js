// @ts-check
import { GAMEPAD } from '../config.js';
/** @typedef {{dir:number,heldSeconds:number,nextRepeatAt:number}} RepeatAxis */
const empty = () => ({ dir: 0, heldSeconds: 0, nextRepeatAt: 0 });
export const createMenuMemory = () => ({ vertical: empty(), horizontal: empty() });
/** @param {RepeatAxis} previous @param {number} dir @param {number} seconds @param {typeof GAMEPAD} config */
function step(previous, dir, seconds, config) {
  if (!dir) return { value: 0, memory: empty() };
  if (dir !== previous.dir)
    return { value: dir, memory: { dir, heldSeconds: 0, nextRepeatAt: config.menuRepeatDelaySeconds } };
  const heldSeconds = previous.heldSeconds + (Number.isFinite(seconds) ? Math.max(0, seconds) : 0);
  const emit = heldSeconds >= previous.nextRepeatAt;
  return {
    value: emit ? dir : 0,
    memory: {
      dir,
      heldSeconds,
      nextRepeatAt: emit ? heldSeconds + config.menuRepeatIntervalSeconds : previous.nextRepeatAt,
    },
  };
}
/** @param {import('./gamepad-state.js').GamepadRawState|null|undefined} pad @param {ReturnType<typeof createMenuMemory>} previous @param {number} seconds @param {typeof GAMEPAD} [config] */
export function resolveMenuActions(pad, previous, seconds, config = GAMEPAD) {
  if (!pad) return { intent: { vertical: 0, horizontal: 0, confirm: false, back: false }, memory: createMenuMemory() };
  const vertical =
    Number(pad.buttonsDown.has(13) || pad.axesDown.has('1:1')) -
    Number(pad.buttonsDown.has(12) || pad.axesDown.has('1:-1'));
  const horizontal =
    Number(pad.buttonsDown.has(15) || pad.axesDown.has('0:1')) -
    Number(pad.buttonsDown.has(14) || pad.axesDown.has('0:-1'));
  const v = step(previous.vertical, vertical, seconds, config),
    h = step(previous.horizontal, horizontal, seconds, config);
  return {
    intent: {
      vertical: /** @type {-1|0|1} */ (v.value),
      horizontal: /** @type {-1|0|1} */ (h.value),
      confirm: pad.pressedButtons.has(0),
      back: pad.pressedButtons.has(1) || pad.pressedButtons.has(9),
    },
    memory: { vertical: v.memory, horizontal: h.memory },
  };
}
