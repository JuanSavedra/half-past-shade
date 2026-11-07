// @ts-check
/** A one-time gesture port; listeners run synchronously inside the browser's user activation. */
export function createGestureGate() {
  let fired = false;
  /** @type {Set<() => void>} */
  const listeners = new Set();
  /** @param {() => void} listener */
  function call(listener) {
    try {
      listener();
    } catch (error) {
      console.error(error);
    }
  }
  return {
    get fired() {
      return fired;
    },
    fire() {
      if (fired) return;
      fired = true;
      const pending = [...listeners];
      listeners.clear();
      for (const listener of pending) call(listener);
    },
    /** @param {() => void} listener */
    subscribe(listener) {
      if (fired) call(listener);
      else listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
