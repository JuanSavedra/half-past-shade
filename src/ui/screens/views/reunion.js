import { h, setText } from '../dom.js';
import { getActiveProfile, getFlag } from '../../../game/progress.js';
import { formatActionBinding } from '../../../input/binding-labels.js';
import { resolveActions } from '../../../input/actions.js';
import { ENDING, FLOW } from '../../../config.js';

export const screens = ['reunion'];
export const presentation = { hud: 'hidden' };

export function mount(root, props, api) {
  const card = h(
    'div',
    { class: 'panel reunion-card' },
    h('p', { class: 'screen-tagline' }, props.copy.ending.reunionCard),
  );
  const skip = h('button', { type: 'button', class: 'menu-button reunion-skip', hidden: true });
  root.append(card, skip);
  let canSkip = false;
  let currentProps = props;
  const onSkip = () => {
    if (canSkip) api.dispatch({ type: 'skip' });
  };
  skip.addEventListener('click', onSkip);
  function update(next) {
    currentProps = next;
    canSkip = getFlag(getActiveProfile(next.save), 'reunionSeen');
    skip.hidden = !canSkip;
    const progress = next.state.elapsed / FLOW.reunionSeconds;
    card.style.opacity = String(
      Math.max(0, Math.min(1, (progress - ENDING.reunion.meetingEnd) / ENDING.reunion.cardFadeFraction)),
    );
    setText(
      skip,
      next.copy.ending.skipHint.replace(
        '{key}',
        formatActionBinding(next.bindings, 'interact', next.inputDevice ?? 'keyboard', next.copy.bindings),
      ),
    );
  }
  update(props);
  const offFrame = props.onInputFrame(({ raw }) => {
    if (resolveActions(raw, currentProps.bindings).interact) onSkip();
  });
  return {
    update,
    nav(nav) {
      if (nav.confirm) onSkip();
      return true;
    },
    unmount() {
      offFrame();
      skip.removeEventListener('click', onSkip);
      card.remove();
      skip.remove();
    },
  };
}
