import './style.css';
import { createApp } from './app/app.js';
import { levelRegistry } from './level/registry.js';
import { selectLevelId } from './level/select.js';
import { parseDevParams } from './dev/params.js';
import { createSaveStore } from './save/save-store.js';
import { DEV_SAVE_NAMESPACE, SAVE_NAMESPACE, clearSave, createWebStorageAdapter } from './save/storage.js';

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

// The only browser storage adapter: every save read and write goes through the store below.
const saveAdapter = createWebStorageAdapter();
const saveNamespace = import.meta.env.DEV ? DEV_SAVE_NAMESPACE : SAVE_NAMESPACE;
if (import.meta.env.DEV && parseDevParams(launchUrl.search).resetSave) {
  clearSave(saveAdapter, saveNamespace);
  console.info('[dev] ?resetSave=1 cleared the development save');
}
const saveStore = createSaveStore({ adapter: saveAdapter, namespace: saveNamespace });
const saveLoad = saveStore.load();
if (import.meta.env.DEV) console.info('[save]', saveLoad.status, { persistent: saveLoad.persistent });

const flushSave = () => saveStore.commitIfDirty();
const onVisibilityChange = () => {
  if (document.visibilityState === 'hidden') flushSave();
};
document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', flushSave);

const app = createApp(document.querySelector('#game'), { saveStore });
app.start(levelId);

if (import.meta.hot) {
  const hot = import.meta.hot;
  /** @param {{ file: string, text: string }} update */
  const onLevelJson = (update) => app.dev?.applyLevelJson(update);
  hot.on('hps:level-json', onLevelJson);
  hot.dispose(() => {
    hot.off('hps:level-json', onLevelJson);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', flushSave);
    app.dispose();
  });
}
