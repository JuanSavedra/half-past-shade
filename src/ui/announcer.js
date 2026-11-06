/**
 * Visually hidden polite live region for screen-reader announcements.
 * @param {HTMLElement} [parent]
 */
export function createAnnouncer(parent = document.body) {
  const region = document.createElement('div');
  region.className = 'visually-hidden';
  region.setAttribute('role', 'status');
  region.setAttribute('aria-live', 'polite');
  parent.append(region);
  return {
    /** @param {string} text */
    say(text) {
      // Clearing first makes a repeated message announce again.
      region.textContent = '';
      region.textContent = text;
    },
    dispose() {
      region.remove();
    },
  };
}
