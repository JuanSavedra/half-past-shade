import './style.css';
import { createApp } from './app/app.js';
import { levelRegistry } from './level/registry.js';
import { selectLevelId } from './level/select.js';

const launchUrl = new URL(window.location.href);
if (launchUrl.searchParams.has('scene')) {
  launchUrl.searchParams.delete('scene');
  window.history.replaceState(null, '', launchUrl);
}

const { levelId, warning } = selectLevelId(launchUrl.search, levelRegistry, { allowPreview: import.meta.env.DEV });
if (import.meta.env.DEV) {
  if (levelRegistry.pending.length > 0)
    console.warn(`Pending campaign levels (no file yet): ${levelRegistry.pending.join(', ')}`);
  if (warning) console.warn(`?preview=${warning.requested}: ${warning.code}; starting ${levelId} instead`);
}

const app = createApp(document.querySelector('#game'));
app.start(levelId);

if (import.meta.hot) {
  const hot = import.meta.hot;
  /** @param {{ file: string, text: string }} update */
  const onLevelJson = (update) => app.dev?.applyLevelJson(update);
  hot.on('hps:level-json', onLevelJson);
  hot.dispose(() => {
    hot.off('hps:level-json', onLevelJson);
    app.dispose();
  });
}
