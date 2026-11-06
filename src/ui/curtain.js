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

  // Seconds the banner has been shown over gameplay; null while the card is not a banner.
  /** @type {number | null} */
  let bannerSeconds = null;

  /** @param {boolean} instant */
  function setInstant(instant) {
    layer.classList.toggle('is-instant', instant);
  }

  return {
    /** @param {{ instant?: boolean }} [options] Covers the screen and shows the card large in the center. */
    close({ instant = false } = {}) {
      setInstant(instant);
      bannerSeconds = null;
      curtain.classList.add('is-closed');
      card.classList.remove('is-banner', 'is-faded', 'is-hidden');
    },
    /** @param {{ instant?: boolean }} [options] Reveals the scene and turns the card into a banner. */
    open({ instant = false } = {}) {
      setInstant(instant);
      curtain.classList.remove('is-closed');
      card.classList.remove('is-faded', 'is-hidden');
      card.classList.add('is-banner');
      bannerSeconds = 0;
    },
    /** Hides the card at once (a fatal error opens the curtain without a stage). */
    hideCard() {
      bannerSeconds = null;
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
    /** @param {number} seconds Presentation delta (0 while paused). */
    update(seconds) {
      if (bannerSeconds === null) return;
      bannerSeconds += Math.max(0, seconds);
      if (bannerSeconds >= FLOW.stageCardSeconds + FLOW.stageCardFadeSeconds) {
        bannerSeconds = null;
        card.classList.add('is-hidden');
      } else if (bannerSeconds >= FLOW.stageCardSeconds) {
        card.classList.add('is-faded');
      }
    },
    dispose() {
      layer.remove();
    },
  };
}
