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
  let pendingFrame = 0;
  return {
    /** @param {string} text */
    say(text) {
      // Clearing first makes a repeated message announce again.
      region.textContent = '';
      cancelAnimationFrame(pendingFrame);
      pendingFrame = requestAnimationFrame(() => {
        region.textContent = text;
        pendingFrame = 0;
      });
    },
    dispose() {
      cancelAnimationFrame(pendingFrame);
      region.remove();
    },
  };
}
