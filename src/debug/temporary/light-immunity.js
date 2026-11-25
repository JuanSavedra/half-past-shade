// @ts-check
// Temporary developer shortcut. The app installs this only in development; no save or level data is changed.
import { withRuleOverrides } from '../../game/rules.js';

/** @import { Session, World } from '../../types.js' */
/**
 * @typedef {object} ShortcutKey
 * @property {string} code
 * @property {boolean} shiftKey
 * @property {boolean} [altKey]
 * @property {boolean} [ctrlKey]
 * @property {boolean} [metaKey]
 * @property {boolean} [repeat]
 * @property {boolean} [isComposing]
 * @property {{ isContentEditable?: boolean, tagName?: string } | null} [target]
 * @property {() => void} preventDefault
 * @typedef {(event: ShortcutKey) => void} ShortcutListener
 * @typedef {{ addEventListener: (type: string, listener: ShortcutListener) => void,
 *   removeEventListener: (type: string, listener: ShortcutListener) => void }} ShortcutTarget
 */

/**
 * @param {{ target: ShortcutTarget, getGame: () => { session: Session, world: World } | null,
 *   onChange: (session: Session) => void, log?: (message: string) => void }} options
 * @returns {() => void} Removes the shortcut on disposal/HMR.
 */
export function attachLightImmunityShortcut({ target, getGame, onChange, log }) {
  let disposed = false;
  /** @type {ShortcutListener} */
  const keydown = (event) => {
    if (
      disposed ||
      event.code !== 'Digit1' ||
      !event.shiftKey ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.repeat ||
      event.isComposing ||
      event.target?.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target?.tagName ?? '')
    )
      return;
    const game = getGame();
    if (!game || !game.session.rules.lethalLight) return;
    event.preventDefault();
    onChange(withRuleOverrides(game.session, { lethalLight: false }, game.world));
    log?.('[debug] Light death disabled for the current stage (Shift+1).');
  };
  target.addEventListener('keydown', keydown);
  return () => {
    disposed = true;
    target.removeEventListener('keydown', keydown);
  };
}
