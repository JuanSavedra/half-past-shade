import { h, ornament } from './screens/dom.js';
import { createMenuList } from './screens/menu-list.js';

/** Local pause content: reading never resumes the stage or reveals a hint without a button press. */
export function createHintCard(container, { port, copy, onBack, showHeading = true }) {
  const element = h('section', { class: 'hint-card', 'aria-labelledby': 'hint-heading' });
  container.append(element);
  let menu;
  function render(focusNew = false) {
    menu?.dispose();
    element.replaceChildren(...(showHeading ? [h('h2', { id: 'hint-heading' }, copy.title)] : []));
    const { view, texts } = port.get();
    element.dataset.hintState = !view.hasHints
      ? 'empty'
      : view.revealed === 0
        ? 'unrevealed'
        : view.canRevealMore
          ? 'partial'
          : 'complete';
    if (!view.hasHints) element.append(h('p', { class: 'hint-intro' }, copy.none));
    else if (view.revealed === 0) element.append(h('p', { class: 'hint-intro' }, copy.intro));
    let newest;
    for (let i = 0; i < view.revealed; i++) {
      newest = h('p', { class: 'hint-text', tabindex: '-1' }, texts[i]);
      element.append(
        h('section', { class: 'hint-level' }, h('h3', {}, copy.levelLabel[i === 0 ? 'vague' : 'direct']), newest),
      );
    }
    if (view.hasHints && !view.canRevealMore) element.append(h('p', { class: 'hint-complete' }, copy.allShown));
    menu = createMenuList(element, [
      ...(view.canRevealMore
        ? [
            {
              key: 'reveal-hint',
              label: [
                ornament('creditsLaurel'),
                h('span', {}, view.nextLevel === 'vague' ? copy.revealFirst : copy.revealDirect),
                ornament('creditsLaurel'),
              ],
              ariaLabel: view.nextLevel === 'vague' ? copy.revealFirst : copy.revealDirect,
              className: 'hint-reveal',
              onActivate() {
                port.revealNext();
                render(true);
              },
            },
          ]
        : []),
      { key: 'hint-back', label: copy.back, onActivate: onBack },
    ]);
    if (focusNew && newest) newest.focus({ preventScroll: true });
    else menu.focusInitial();
  }
  render();
  return {
    nav(nav) {
      if (nav.back) {
        onBack();
        return true;
      }
      if (nav.vertical) {
        if (!menu.element.contains(document.activeElement)) {
          if (nav.vertical > 0) menu.focusInitial();
          else menu.move(-1);
        } else menu.move(nav.vertical);
      }
      if (nav.confirm) {
        if (menu.element.contains(document.activeElement)) document.activeElement.click();
        else menu.activateFocused();
      }
      return true;
    },
    dispose() {
      menu.dispose();
      element.remove();
    },
  };
}
