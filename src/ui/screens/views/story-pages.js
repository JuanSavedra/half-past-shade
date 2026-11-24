import { FLOW } from '../../../config.js';
import { h, ornament } from '../dom.js';

export const screens = ['storyPages'];
export const presentation = { hud: 'hidden' };

/** Illustrated chapter pages. The art frame is a placeholder until the approved illustrations are supplied. */
export function mount(root, props, api) {
  const copy = props.copy.story;
  const total = FLOW.chapterInterlude.pages;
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

  function render(page) {
    const content = copy.chapterOne[`page${page + 1}`];
    art.setAttribute('aria-label', content.image);
    text.textContent = content.text;
    label.textContent = copy.pageLabel.replace('{page}', String(page + 1)).replace('{total}', String(total));
    nextLabel.textContent = page === total - 1 ? copy.finish : copy.next;
  }
  const confirm = () => api.dispatch({ type: 'confirm' });
  const leave = () => api.dispatch({ type: 'back' });
  const onKeydown = (event) => {
    if (event.key !== 'Enter' || event.target === back) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) confirm();
  };
  next.addEventListener('click', confirm);
  back.addEventListener('click', leave);
  root.addEventListener('keydown', onKeydown);
  render(props.state.storyPage);
  next.focus({ preventScroll: true });
  return {
    update(nextProps) {
      render(nextProps.state.storyPage);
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
      root.removeEventListener('keydown', onKeydown);
      panel.remove();
    },
  };
}
