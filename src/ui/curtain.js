import { FLOW } from '../config.js';

/** @typedef {import('./stage-card.js').StageCard} StageCard */

/**
 * Persistent parchment curtain and stage card, above the HUD and every screen; screen changes never remove it.
 * It starts closed, so nothing is visible before the first stage is ready. Purely cosmetic: no game state reads it.
 * @param {HTMLElement} [parent]
 */
export function createCurtain(parent = document.body) {
  const layer = document.createElement('div');
  layer.className = 'curtain-layer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--curtain-close', `${FLOW.curtainCloseSeconds}s`);
  layer.style.setProperty('--curtain-open', `${FLOW.curtainOpenSeconds}s`);
  layer.style.setProperty('--stage-card-fade', `${FLOW.stageCardFadeSeconds}s`);
  const curtain = document.createElement('div');
  curtain.className = 'curtain is-closed';
  const card = document.createElement('div');
  card.className = 'stage-card';
  const label = document.createElement('p');
  label.className = 'stage-card-label';
  const name = document.createElement('h2');
  name.className = 'stage-card-name';
  const chapter = document.createElement('p');
  chapter.className = 'stage-card-chapter';
  card.append(label, name, chapter);
  layer.append(curtain, card);
  parent.append(layer);

  /** @param {boolean} instant */
  function setInstant(instant) {
    layer.classList.toggle('is-instant', instant);
  }

  return {
    /**
     * @param {{ instant?: boolean, card?: boolean }} [options] Covers the screen and shows the card large in the
     *   center; `card: false` covers a handoff without a stage (story pages, the immunity lap) with the card hidden.
     */
    close({ instant = false, card: withCard = true } = {}) {
      setInstant(instant);
      curtain.classList.add('is-closed');
      card.classList.toggle('is-hidden', !withCard);
    },
    /** @param {{ instant?: boolean }} [options] Reveals the scene without an in-game stage banner. */
    open({ instant = false } = {}) {
      setInstant(instant);
      curtain.classList.remove('is-closed');
      card.classList.add('is-hidden');
    },
    /** Hides the card at once (a fatal error opens the curtain without a stage). */
    hideCard() {
      card.classList.add('is-hidden');
    },
    /** @param {StageCard} next */
    showCard(next) {
      label.textContent = next.label ?? '';
      label.hidden = next.label === null;
      name.textContent = next.name;
      chapter.textContent = next.chapter ?? '';
      chapter.hidden = next.chapter === null;
    },
    dispose() {
      layer.remove();
    },
  };
}
