import { shouldAutoPause } from './pause.js';

/** Browser signals only request a pause; focus and visibility never resume the game. */
export function installAutoPause({ requestPause, win = window, doc = document }) {
  const onEvent = (event) => {
    if (shouldAutoPause(event.type, doc.hidden)) requestPause();
  };
  win.addEventListener('blur', onEvent);
  doc.addEventListener('visibilitychange', onEvent);
  doc.addEventListener('fullscreenchange', onEvent);
  return () => {
    win.removeEventListener('blur', onEvent);
    doc.removeEventListener('visibilitychange', onEvent);
    doc.removeEventListener('fullscreenchange', onEvent);
  };
}
