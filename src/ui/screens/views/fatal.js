import { mountFatal } from '../fatal.js';
import { fatalCopyKey } from '../../../app/fatal.js';
export const screens = ['fatal'];
export const presentation = { hud: 'hidden' };
export function mount(root, { state, copy }) {
  const view = mountFatal(root, { message: copy[fatalCopyKey(state.fatalReason)] });
  return { ...view, update() {}, nav: () => true };
}
