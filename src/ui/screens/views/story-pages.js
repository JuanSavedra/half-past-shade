import { storyPageCount } from '../../../app/flow.js';
import { h, ornament } from '../dom.js';
import openingPage1 from '../../../assets/story/opening/page-01.png';
import openingPage2 from '../../../assets/story/opening/page-02.png';
import openingPage3 from '../../../assets/story/opening/page-03.png';
import openingPage4 from '../../../assets/story/opening/page-04.png';
import openingPage5 from '../../../assets/story/opening/page-05.png';

const OPENING_IMAGES = Object.freeze([openingPage1, openingPage2, openingPage3, openingPage4, openingPage5]);

export const screens = ['storyPages'];
export const presentation = { hud: 'hidden' };

/**
 * Illustrated story pages selected by storySet. The opening uses the supplied art;
 * the Chapter 1 interlude and ending retain their placeholders.
 */
export function mount(root, props, api) {
  let copy = props.copy.story;
  const art = h('div', { class: 'story-art', role: 'img' }, ornament('creditsSun'));
  const illustration = h('img', {
    class: 'story-illustration',
    alt: '',
    'aria-hidden': 'true',
    draggable: 'false',
    decoding: 'async',
  });
  let currentImage = null;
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
    const image = state.storySet === 'opening' ? OPENING_IMAGES[page] : null;
    if (image !== currentImage) {
      if (image) {
        illustration.setAttribute('src', image);
        art.replaceChildren(illustration);
      } else {
        illustration.removeAttribute('src');
        art.replaceChildren(ornament('creditsSun'));
      }
      currentImage = image;
    }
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
