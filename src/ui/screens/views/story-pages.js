import { storyPageCount } from '../../../app/flow.js';
import { FLOW } from '../../../config.js';
import { h, ornament } from '../dom.js';
import openingPage1 from '../../../assets/story/opening/page-01.png';
import openingPage2 from '../../../assets/story/opening/page-02.png';
import openingPage3 from '../../../assets/story/opening/page-03.png';
import openingPage4 from '../../../assets/story/opening/page-04.png';
import openingPage5 from '../../../assets/story/opening/page-05.png';
import chapterPage1 from '../../../assets/story/chapter-interlude/page-01.png';
import chapterPage2 from '../../../assets/story/chapter-interlude/page-02.png';
import chapterPage3 from '../../../assets/story/chapter-interlude/page-03.png';
import chapterPage4 from '../../../assets/story/chapter-interlude/page-04.png';
import chapterPage5 from '../../../assets/story/chapter-interlude/page-05.png';
import endingPage1 from '../../../assets/story/ending/page-01.png';
import endingPage2 from '../../../assets/story/ending/page-02.png';
import endingPage3 from '../../../assets/story/ending/page-03.png';
import endingPage4 from '../../../assets/story/ending/page-04.png';

const OPENING_IMAGES = Object.freeze([openingPage1, openingPage2, openingPage3, openingPage4, openingPage5]);
const STORY_IMAGES = Object.freeze({
  opening: OPENING_IMAGES,
  chapterInterlude: Object.freeze([chapterPage1, chapterPage2, chapterPage3, chapterPage4, chapterPage5]),
  ending: Object.freeze([endingPage1, endingPage2, endingPage3, endingPage4]),
});

function createStoryArrow() {
  const arrow = ornament('storyArrow');
  arrow.classList.add('story-arrow');
  return arrow;
}

export const screens = ['storyPages'];
export const presentation = { hud: 'hidden' };

/**
 * Illustrated story pages selected by storySet. Every set uses the user's supplied art and cinematic presentation.
 */
export function mount(root, props, api) {
  let copy = props.copy.story;
  let currentState = props.state;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  let captionKey = null;
  let characters = [];
  let revealed = 0;
  let elapsed = 0;
  let lastFrame = null;
  let frame = null;
  let disposed = false;
  let nextAction = '';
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
  const accessibleText = h('span', { class: 'story-caption-accessible visually-hidden' });
  const writtenText = h('span', { class: 'story-written' });
  const remainingText = h('span', { class: 'story-unwritten' });
  const visualText = h('span', { class: 'story-caption-visual', 'aria-hidden': 'true' }, writtenText, remainingText);
  const label = h('p', { class: 'story-page-label' });
  const nextLabel = h('span', { class: 'story-action-label' });
  const next = h(
    'button',
    { type: 'button', class: 'menu-button story-next', dataset: { focusKey: 'next' } },
    nextLabel,
    createStoryArrow(),
  );
  const back = h(
    'button',
    { type: 'button', class: 'menu-button story-back', dataset: { focusKey: 'back' } },
    ornament('profileBack'),
    h('span', { class: 'story-action-label' }, copy.back),
    createStoryArrow(),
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

  const isIllustrated = () => Boolean(STORY_IMAGES[currentState.storySet]);
  const isRevealing = () => isIllustrated() && revealed < characters.length;

  function cancelReveal() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastFrame = null;
  }

  function paintCaption() {
    writtenText.textContent = characters.slice(0, revealed).join('');
    remainingText.textContent = characters.slice(revealed).join('');
    next.setAttribute('aria-label', isRevealing() ? copy.reveal : nextAction);
  }

  function finishCaption() {
    cancelReveal();
    if (!isRevealing()) return;
    revealed = characters.length;
    paintCaption();
  }

  function scheduleReveal() {
    if (disposed || frame !== null || document.hidden || currentState.cover || !isRevealing()) return;
    frame = requestAnimationFrame(revealFrame);
  }

  function revealFrame(now) {
    frame = null;
    if (disposed || document.hidden || currentState.cover || !isRevealing()) return;
    if (lastFrame !== null) elapsed += now - lastFrame;
    lastFrame = now;
    const count = Math.min(characters.length, Math.floor((elapsed * FLOW.openingPages.charactersPerSecond) / 1000));
    if (count !== revealed) {
      revealed = count;
      paintCaption();
    }
    scheduleReveal();
  }

  function render(state) {
    currentState = state;
    root.dataset.storySet = state.storySet;
    root.dataset.storyPresentation = isIllustrated() ? 'cinematic' : 'parchment';
    const page = state.storyPage;
    const set =
      state.storySet === 'ending' ? copy.ending : state.storySet === 'opening' ? copy.opening : copy.chapterOne;
    const total = storyPageCount(state.storySet);
    const content = set[`page${page + 1}`];
    const image = STORY_IMAGES[state.storySet]?.[page] ?? null;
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
    const key = `${state.storySet}:${page}:${content.text}`;
    nextAction = page === total - 1 ? (set.finish ?? copy.finish) : copy.next;
    const restoreNextFocus = document.activeElement === back && isIllustrated() && page === 0;
    back.disabled = isIllustrated() && page === 0;
    back.setAttribute('aria-label', isIllustrated() ? copy.previous : copy.back);
    if (key !== captionKey) {
      cancelReveal();
      captionKey = key;
      if (isIllustrated()) {
        characters = Array.from(segmenter.segment(content.text), (part) => part.segment);
        revealed = reducedMotion.matches ? characters.length : 0;
        elapsed = 0;
        accessibleText.textContent = content.text;
        text.replaceChildren(accessibleText, visualText);
        paintCaption();
      } else {
        characters = [];
        revealed = 0;
        text.textContent = content.text;
      }
    }
    if (state.cover) cancelReveal();
    else scheduleReveal();
    label.textContent = copy.pageLabel.replace('{page}', String(page + 1)).replace('{total}', String(total));
    nextLabel.textContent = nextAction;
    next.setAttribute('aria-label', isRevealing() ? copy.reveal : nextAction);
    if (restoreNextFocus) next.focus({ preventScroll: true });
  }
  const confirm = () => {
    if (currentState.cover) return;
    if (isRevealing()) finishCaption();
    else api.dispatch({ type: 'confirm' });
  };
  const leave = () => {
    if (!currentState.cover) api.dispatch({ type: 'back' });
  };
  const previous = () => {
    if (currentState.cover) return;
    if (isIllustrated()) {
      if (currentState.storyPage > 0) api.dispatch({ type: 'previousPage' });
    } else leave();
  };
  const onSceneClick = (event) => {
    if (isIllustrated() && !currentState.cover && !event.target.closest('button')) finishCaption();
  };
  const onVisibility = () => {
    if (document.hidden) cancelReveal();
    else scheduleReveal();
  };
  const onMotion = () => {
    if (reducedMotion.matches) finishCaption();
  };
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
    if (!event.repeat) (event.target === back ? previous : confirm)();
  };
  next.addEventListener('click', confirm);
  back.addEventListener('click', previous);
  root.addEventListener('click', onSceneClick);
  document.addEventListener('keydown', onKeydown);
  document.addEventListener('visibilitychange', onVisibility);
  reducedMotion.addEventListener('change', onMotion);
  render(props.state);
  next.focus({ preventScroll: true });
  return {
    update(nextProps) {
      copy = nextProps.copy.story;
      render(nextProps.state);
    },
    nav(nav) {
      if (currentState.cover) return true;
      if (nav.back) leave();
      else if (nav.confirm) (document.activeElement === back ? previous : confirm)();
      else if (nav.horizontal) {
        const target = nav.horizontal < 0 ? back : next;
        if (!target.disabled) target.focus({ preventScroll: true });
      }
      return true;
    },
    unmount() {
      disposed = true;
      cancelReveal();
      next.removeEventListener('click', confirm);
      back.removeEventListener('click', previous);
      root.removeEventListener('click', onSceneClick);
      document.removeEventListener('keydown', onKeydown);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotion.removeEventListener('change', onMotion);
      panel.remove();
    },
  };
}
