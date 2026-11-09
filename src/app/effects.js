// @ts-check
/** @import { FlowEffect, FlowEvent } from '../types.js' */
/** @typedef {(effect: FlowEffect, api: { dispatch: (event: FlowEvent) => void }) => void | Promise<void>} EffectHandler */

/** @param {{ onUnknown?: (effect: FlowEffect) => void, onError?: (error: unknown, effect: FlowEffect) => void }} [options] */
export function createEffectRunner({ onUnknown, onError = console.error } = {}) {
  /** @type {Map<string, EffectHandler>} */
  const handlers = new Map();
  return {
    /** @param {string} type @param {EffectHandler} handler */
    register(type, handler) {
      if (handlers.has(type)) throw new Error(`Effect handler already registered: ${type}`);
      handlers.set(type, handler);
      return () => {
        if (handlers.get(type) === handler) handlers.delete(type);
      };
    },
    /** @param {string} type */
    has: (type) => handlers.has(type),
    /** @param {readonly FlowEffect[]} effects @param {{ dispatch: (event: FlowEvent) => void }} api */
    run(effects, api) {
      for (const effect of effects) {
        try {
          const handler = handlers.get(effect.type);
          if (!handler) {
            onUnknown?.(effect);
            continue;
          }
          const pending = handler(effect, api);
          if (pending) pending.catch((error) => onError(error, effect));
        } catch (error) {
          onError(error, effect);
        }
      }
    },
  };
}
