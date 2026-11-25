import { storyPageCount } from '../../../app/flow.js';
import { h, ornament } from '../dom.js';

export const screens = ['storyPages'];
export const presentation = { hud: 'hidden' };

/**
 * Illustrated story pages: the opening story, the Chapter 1 interlude, or the ending, chosen by the flow's storySet. The art frame is a
 * placeholder until the approved illustrations are supplied.
 */
export function mount(root, props, api) {
  let copy = props.copy.story;
  const art = h('div', { class: 'story-art', role: 'img' }, ornament('creditsSun'));
  const text = h('p', { class: 'story-text', id: 'story-text' });
  const label = h('p', { class: 'story-page-label' });
  const nextLabel = h('span', {});
  const next = h(
    'button',
    { type: 'button', class: 'menu-button story-next', dataset: { focusKey: 'next' } },
    nextLabel,
  );
  const back = h(
    'button',
    { type: 'button', class: 'menu-button story-back', dataset: { focusKey: 'back' } },
    ornament('profileBack'),
    h('span', {}, copy.back),
  );
  const panel = h(
    'div',
    { class: 'panel story-panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'story-text' },
    art,
    text,
    label,
    h('div', { class: 'story-actions' }, back, next),
  );
  root.append(panel);

  function render(state) {
    const page = state.storyPage;
    const set =
      state.storySet === 'ending' ? copy.ending : state.storySet === 'opening' ? copy.opening : copy.chapterOne;
    const total = storyPageCount(state.storySet);
    const content = set[`page${page + 1}`];
    art.setAttribute('aria-label', content.image);
    text.textContent = content.text;
    label.textContent = copy.pageLabel.replace('{page}', String(page + 1)).replace('{total}', String(total));
    nextLabel.textContent = page === total - 1 ? (set.finish ?? copy.finish) : copy.next;
  }
  const confirm = () => api.dispatch({ type: 'confirm' });
  const leave = () => api.dispatch({ type: 'back' });
  // Like the victory card: only a fresh Enter (or an explicit button activation) acts, wherever focus is; Space never
  // activates the focused button, and the handled Enter never reaches the menu navigation as a second confirm.
  const onKeydown = (event) => {
    if (event.code === 'Space') {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) (event.target === back ? leave : confirm)();
  };
  next.addEventListener('click', confirm);
  back.addEventListener('click', leave);
  document.addEventListener('keydown', onKeydown);
  render(props.state);
  next.focus({ preventScroll: true });
  return {
    update(nextProps) {
      copy = nextProps.copy.story;
      render(nextProps.state);
    },
    nav(nav) {
      if (nav.back) leave();
      else if (nav.confirm) (document.activeElement === back ? leave : confirm)();
      else if (nav.horizontal) (nav.horizontal < 0 ? back : next).focus({ preventScroll: true });
      return true;
    },
    unmount() {
      next.removeEventListener('click', confirm);
      back.removeEventListener('click', leave);
      document.removeEventListener('keydown', onKeydown);
      panel.remove();
    },
  };
}
