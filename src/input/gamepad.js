import { selectActivePad, readGamepad } from './gamepad-state.js';

/** One polling source shared by gameplay, menu navigation, and remapping capture. */
export function createGamepadSource({ getGamepads = () => navigator.getGamepads?.() ?? [], target = window } = {}) {
  let memory = null;
  let activeId = null;
  let blocked = false;
  let disposed = false;
  const onConnection = () => {};
  target.addEventListener('gamepadconnected', onConnection);
  target.addEventListener('gamepaddisconnected', onConnection);
  return {
    clear() {
      blocked = true;
    },
    snapshot() {
      if (disposed) return { state: null, disconnected: false };
      let pads;
      try {
        pads = [...getGamepads()];
      } catch {
        pads = [];
      }
      const pad = selectActivePad(pads);
      if (!pad) {
        const disconnected = activeId !== null;
        activeId = null;
        memory = null;
        blocked = false;
        return { state: null, disconnected };
      }
      // Include the slot: two identical controller models still have independent edge memories.
      const identity = `${pad.index}:${pad.id}`;
      const disconnected = activeId !== null && activeId !== identity;
      const result = readGamepad({ ...pad, id: identity, buttons: pad.buttons, axes: pad.axes }, memory);
      activeId = identity;
      memory = result.memory;
      if (blocked) {
        if (!result.state.buttonsDown.size && !result.state.axes.some((value) => value !== 0)) blocked = false;
        return {
          state: {
            ...result.state,
            buttons: result.state.buttons.map(() => 0),
            axes: result.state.axes.map(() => 0),
            buttonsDown: new Set(),
            axesDown: new Set(),
            pressedButtons: new Set(),
            pressedAxes: new Set(),
          },
          disconnected,
        };
      }
      return { state: result.state, disconnected };
    },
    dispose() {
      disposed = true;
      memory = null;
      activeId = null;
      target.removeEventListener('gamepadconnected', onConnection);
      target.removeEventListener('gamepaddisconnected', onConnection);
    },
  };
}
