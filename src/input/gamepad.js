import { selectActivePad, readGamepad } from './gamepad-state.js';

const IDLE = Object.freeze({ state: null, disconnected: false });

/** One polling source shared by gameplay, menu navigation, and remapping capture. */
export function createGamepadSource({ getGamepads = () => navigator.getGamepads?.() ?? [], target = window } = {}) {
  let memory = null;
  let activeId = null;
  let blocked = false;
  let disposed = false;
  function readPads() {
    try {
      return [...getGamepads()];
    } catch {
      return [];
    }
  }
  // The hardware is read only while a controller may be connected: a page reload or rebuild sees pads the
  // browser already exposes, and later ones announce themselves through `gamepadconnected`.
  let polling = readPads().some((pad) => pad?.connected);
  const onConnection = () => {
    polling = true;
  };
  target.addEventListener('gamepadconnected', onConnection);
  target.addEventListener('gamepaddisconnected', onConnection);
  return {
    clear() {
      if (polling) blocked = true;
    },
    snapshot() {
      if (disposed || !polling) return IDLE;
      const pad = selectActivePad(readPads());
      if (!pad) {
        const disconnected = activeId !== null;
        activeId = null;
        memory = null;
        blocked = false;
        // Report the loss once, then sleep until the browser announces another controller.
        polling = false;
        return disconnected ? { state: null, disconnected } : IDLE;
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
