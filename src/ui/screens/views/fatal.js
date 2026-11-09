import { mountFatal } from '../fatal.js';
export const screens = ['fatal'];
export const presentation = { hud: 'hidden' };
export function mount(root, { state, copy }) {
  const view = mountFatal(root, { message: state.fatalReason === 'webgl' ? copy.noWebGL : copy.levelLoadFailed });
  return { ...view, update() {}, nav: () => true };
}
