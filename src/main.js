import './style.css';
import { createApp } from './app/app.js';
import { levelRegistry } from './level/registry.js';
import { selectLevelId } from './level/select.js';
import { parseDevParams } from './dev/params.js';
import { createSaveStore } from './save/save-store.js';
import { DEV_SAVE_NAMESPACE, SAVE_NAMESPACE, clearSave, createWebStorageAdapter } from './save/storage.js';
import { createGestureGate } from './app/gesture.js';
import { createScreenHost } from './ui/screens/host.js';
import { viewRegistry } from './ui/screens/views/index.js';
import { resolveMenuNav } from './ui/screens/navigation.js';

const launchUrl = new URL(window.location.href);
if (launchUrl.searchParams.has('scene')) {
  launchUrl.searchParams.delete('scene');
  window.history.replaceState(null, '', launchUrl);
}

const selection = selectLevelId(launchUrl.search, levelRegistry, { allowPreview: import.meta.env.DEV });
const { levelId, warning } = selection;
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

function mountGame() {
  const canvas = document.querySelector('#game');
  let app;
  try {
    app = createApp(canvas, { saveStore, hasScreenView: viewRegistry.has });
  } catch (error) {
    console.error(error);
    return null;
  }
  const gesture = createGestureGate();
  const host = createScreenHost({
    root: document.querySelector('#ui-root'),
    registry: viewRegistry,
    announcer: app.announcer,
    api: {
      dispatch(event) {
        // Profiles are already persisted by the existing store, but their screens arrive separately. Until
        // those views exist, Play starts the first stage without creating or replacing any saved profile.
        if (
          event.type === 'play' &&
          app.flow.state.screen === 'title' &&
          !viewRegistry.has('profiles') &&
          !viewRegistry.has('profileCreate')
        ) {
          app.flow.boot(levelRegistry.defaultLevelId);
          return;
        }
        app.flow.dispatch(event);
      },
      focusGame: app.focusGame,
      gesture,
    },
    getProps: () => ({ persistent: saveStore.persistent }),
    setBackdrop({ hudVisible, inert }) {
      app.hud.setPresentation({ visible: hudVisible, inert });
      canvas.inert = inert;
    },
  });
  const sync = (state) => {
    host.render(state);
    app.setSimulationRunning(app.flow.stepping);
  };
  const unsubscribe = app.flow.subscribe(sync);
  const offFrame = app.onFrame(({ raw, running }) => {
    if (!running) host.handleNav(resolveMenuNav(raw, app.bindings));
  });
  sync(app.flow.state);
  app.start(import.meta.env.DEV && selection.source !== 'default' ? levelId : null);
  return {
    app,
    dispose() {
      offFrame();
      unsubscribe();
      host.dispose();
      app.dispose();
    },
  };
}
const mounted = mountGame();

if (import.meta.hot) {
  const hot = import.meta.hot;
  /** @param {{ file: string, text: string }} update */
  const onLevelJson = (update) => mounted?.app.dev?.applyLevelJson(update);
  hot.on('hps:level-json', onLevelJson);
  hot.dispose(() => {
    hot.off('hps:level-json', onLevelJson);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', flushSave);
    mounted?.dispose();
  });
}
