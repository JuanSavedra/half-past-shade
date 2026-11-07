import { mountVictory } from '../victory.js';
import { stageName } from '../../stage-card.js';
export const screens = ['victory'];
export const presentation = { hud: 'inert' };
export function mount(root, props, api) {
  return mountVictory(
    root,
    { persistent: props.persistent, stageCopy: { name: stageName(props.state.stageId) } },
    api.dispatch,
  );
}
