/** Delegated one-shot menu feedback; never changes hover, focus, or selection. */
export function createUiAudio(audio, ready, events = document) {
  let disposed = false;
  function control(target) {
    if (!(target instanceof Element)) return null;
    const element = target.closest('button, a[href], input, select, textarea, [role="button"]');
    return element && !element.closest('[inert], [hidden], [aria-disabled="true"]') && !element.matches(':disabled')
      ? element
      : null;
  }
  function hover(event) {
    if (event.pointerType !== 'mouse') return;
    const element = control(event.target);
    if (!element || (event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) return;
    // Locked or loading hovers are dropped: entering a control never queues a later sound.
    audio.handle([{ type: 'play', cue: 'uiHover' }]);
  }
  async function click(event) {
    const element = control(event.target);
    if (!element?.matches('button, a[href], [role="button"]')) return;
    const unlocked = audio.unlock();
    await ready;
    await unlocked;
    if (!disposed && !document.hidden) audio.handle([{ type: 'play', cue: 'uiSelect' }]);
  }
  events.addEventListener('pointerover', hover, true);
  events.addEventListener('click', click, true);
  return {
    dispose() {
      disposed = true;
      events.removeEventListener('pointerover', hover, true);
      events.removeEventListener('click', click, true);
    },
  };
}
