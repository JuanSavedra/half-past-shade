// @ts-check
import { GAMEPAD } from '../config.js';

/** @typedef {{id:string, index:number, connected:boolean, mapping:string, buttons:readonly {value:number,pressed?:boolean}[], axes:readonly number[]}} GamepadLike */
/** @typedef {{id:string,buttonsDown:ReadonlySet<number>,axesDown:ReadonlySet<string>}} GamepadDigitalMemory */
/** @typedef {{id:string, buttons:readonly number[],axes:readonly number[],buttonsDown:ReadonlySet<number>,axesDown:ReadonlySet<string>,pressedButtons:ReadonlySet<number>,pressedAxes:ReadonlySet<string>}} GamepadRawState */
/** @param {number} value */
const finite = (value) => (Number.isFinite(value) ? value : 0);
/** @param {number} x @param {number} y @param {number} [inner] @param {number} [outer] */
export function applyRadialDeadZone(x, y, inner = GAMEPAD.stickInnerDeadZone, outer = GAMEPAD.stickOuterDeadZone) {
  x = finite(x);
  y = finite(y);
  const magnitude = Math.hypot(x, y);
  if (magnitude <= inner || magnitude === 0) return { x: 0, y: 0 };
  const strength = Math.min(1, (magnitude - inner) / Math.max(outer - inner, 1e-6));
  return { x: (x / magnitude) * strength || 0, y: (y / magnitude) * strength || 0 };
}
/** @param {readonly (GamepadLike|null)[]} pads */
export function selectActivePad(pads) {
  const connected = pads.filter((pad) => pad?.connected);
  return connected.find((pad) => pad?.mapping === 'standard') ?? connected[0] ?? null;
}
/** @param {number} axis @param {number} direction */
export const axisKey = (axis, direction) => `${axis}:${direction}`;
/** @param {GamepadLike} pad @param {GamepadDigitalMemory|null} previous @param {typeof GAMEPAD} [config] */
export function readGamepad(pad, previous, config = GAMEPAD) {
  const buttons = pad.buttons.map((button) => Math.max(0, Math.min(1, finite(button?.value ?? 0))));
  const axes = pad.axes.map((value) =>
    Math.abs(finite(value)) < config.stickInnerDeadZone ? 0 : Math.max(-1, Math.min(1, finite(value))),
  );
  for (let i = 0; i < Math.min(axes.length, 4); i += 2) {
    const pair = applyRadialDeadZone(
      pad.axes[i],
      pad.axes[i + 1] ?? 0,
      config.stickInnerDeadZone,
      config.stickOuterDeadZone,
    );
    axes[i] = pair.x;
    if (i + 1 < axes.length) axes[i + 1] = pair.y;
  }
  const buttonsDown = new Set(buttons.flatMap((value, index) => (value >= config.buttonThreshold ? [index] : [])));
  const axesDown = new Set(
    axes.flatMap((value, index) =>
      [-1, 1]
        .filter((direction) => value * direction >= config.axisThreshold)
        .map((direction) => axisKey(index, direction)),
    ),
  );
  const priming = previous === null || previous.id !== pad.id;
  const state = {
    id: pad.id,
    buttons,
    axes,
    buttonsDown,
    axesDown,
    pressedButtons: new Set([...buttonsDown].filter((index) => !priming && !previous?.buttonsDown.has(index))),
    pressedAxes: new Set([...axesDown].filter((key) => !priming && !previous?.axesDown.has(key))),
  };
  return { state, memory: { id: pad.id, buttonsDown, axesDown } };
}
