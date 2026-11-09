// @ts-check
/** @param {{code: string, repeat?: boolean}} event @returns {import('./bindings.js').Binding | null} */
export function keyEventToBinding(event) {
  return event.repeat || !event.code ? null : { device: 'keyboard', code: event.code };
}
/** @param {{buttons:number[],axes:number[]}|null} previous @param {{buttons:number[],axes:number[]}|null} next @returns {import('./bindings.js').Binding|null} */
export function detectGamepadCapture(previous, next) {
  if (!previous || !next) return null;
  const button = next.buttons.findIndex((v, i) => v >= 0.5 && (previous.buttons[i] ?? 0) < 0.5);
  if (button >= 0) return { device: 'gamepad', button };
  const axis = next.axes.findIndex((v, i) => Math.abs(v) >= 0.5 && Math.abs(previous.axes[i] ?? 0) < 0.5);
  return axis < 0 ? null : { device: 'gamepad', axis, direction: next.axes[axis] > 0 ? 1 : -1 };
}
