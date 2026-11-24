import './style.css';
import './ui/options.css';
import './ui/profiles.css';
import './ui/castle-map.css';
import './ui/credits.css';
import './ui/story.css';
import './ui/pause.css';
import './ui/hints.css';
import './ui/victory.css';
import { createApp } from './app/app.js';
import { createMenuBackground } from './ui/menu-background.js';
import { createUiInputModality } from './ui/input-modality.js';
import { levelRegistry } from './level/registry.js';
import { selectLevelId } from './level/select.js';
import { parseDevParams } from './dev/params.js';
import { createSaveStore } from './save/save-store.js';
import { DEV_SAVE_NAMESPACE, SAVE_NAMESPACE, clearSave, createWebStorageAdapter } from './save/storage.js';
import { createGestureGate } from './app/gesture.js';
import { createScreenHost } from './ui/screens/host.js';
import { viewRegistry } from './ui/screens/views/index.js';
import { resolveMenuNav } from './ui/screens/navigation.js';
import { guardResumeNav, pauseRequestFor, trackPausedSeconds } from './app/pause.js';
import { installAutoPause } from './app/auto-pause.js';
import { FLOW } from './config.js';
import { isSimulationRunning } from './app/flow.js';
import { createSettingsService } from './app/settings.js';
import { sanitizeSettings } from './save/schema.js';
import { updateSettings } from './game/progress.js';
import { createMenuMemory, resolveMenuActions } from './input/menu-actions.js';
import { createAudioEngine } from './audio/engine.js';
import { loadAudioContent } from './audio/content.js';
import { createUiAudio } from './ui/audio.js';
import { audioMode, mapFlowChange } from './audio/dispatch.js';
import { COPY, setLocale } from './ui/copy.js';

const uiInput = createUiInputModality();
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

const settingsService = createSettingsService({
  initial: saveStore.get().settings,
  sanitize: sanitizeSettings,
  persist(settings) {
    saveStore.update((save) => updateSettings(save, settings));
    saveStore.commitIfDirty();
  },
});
const flushSave = () => {
  settingsService.flush();
  saveStore.commitIfDirty();
};
setLocale(settingsService.get().locale);
document.documentElement.lang = COPY.locale;
const onVisibilityChange = () => {
  if (document.visibilityState === 'hidden') flushSave();
};
document.addEventListener('visibilitychange', onVisibilityChange);
window.addEventListener('pagehide', flushSave);

function mountGame() {
  const canvas = document.querySelector('#game');
  const background = selection.source === 'default' ? createMenuBackground(canvas) : null;
  const audio = createAudioEngine();
  const audioReady = loadAudioContent(audio);
  audio.setVolumes(settingsService.get().volumes);
  let app;
  try {
    app = createApp(canvas, { saveStore, settingsService, hasScreenView: viewRegistry.has, audio });
  } catch (error) {
    background?.dispose();
    audio.dispose();
    console.error(error);
    return null;
  }
  const gesture = createGestureGate();
  const removeUnlock = audio.attachGestureUnlock(window);
  const uiAudio = createUiAudio(audio, audioReady);
  const offGesture = gesture.subscribe(() => audio.unlock());
  const offVolumes = settingsService.subscribe((settings, changed) => {
    if (changed.includes('volumes')) audio.setVolumes(settings.volumes);
  });
  let audioView = null;
  const onAudioVisibility = () => {
    if (audioView) audio.setMode(audioMode(audioView, document.hidden));
  };
  document.addEventListener('visibilitychange', onAudioVisibility);
  let pausedSeconds = 0;
  let freshPause = false;
  let menuMemory = createMenuMemory();
  const requestPause = () => {
    const event = pauseRequestFor(app.flow.state);
    if (event) app.flow.dispatch(event);
  };
  const host = createScreenHost({
    inputModality: uiInput,
    root: document.querySelector('#ui-root'),
    registry: viewRegistry,
    announcer: app.announcer,
    api: {
      dispatch: (event) => app.flow.dispatch(event),
      focusGame: app.focusGame,
      gesture,
    },
    getProps: () => ({
      save: saveStore.get(),
      saveStatus: saveStore.status,
      persistent: saveStore.persistent,
      order: levelRegistry.order,
      settingsService,
      bindings: app.bindings,
      inputDevice: app.inputDevice,
      onInputFrame: app.onFrame,
      hints: app.getHintsPort(),
      ...(freshPause ? { focusKey: 'resume' } : {}),
    }),
    setBackdrop({ hudVisible, inert }) {
      app.hud.setPresentation({ visible: hudVisible, inert });
      canvas.inert = inert;
    },
  });
  const sync = (state, previous) => {
    const backgroundVisible =
      ['boot', 'title', 'profiles', 'profileCreate', 'credits'].includes(state.screen) ||
      (['options', 'levelSelect'].includes(state.screen) && state.returnTo === 'title');
    background?.setVisible(backgroundVisible);
    app.setSceneHidden(Boolean(background) && backgroundVisible);
    // Timer-only changes (reunion, the immunity lap) arrive every frame and leave the audio view as is.
    if (
      audioView?.screen !== state.screen ||
      audioView.returnTo !== state.returnTo ||
      audioView.running !== isSimulationRunning(state)
    ) {
      const nextAudioView = { screen: state.screen, returnTo: state.returnTo, running: isSimulationRunning(state) };
      audio.handle(mapFlowChange(audioView, nextAudioView));
      audio.setMode(audioMode(nextAudioView, document.hidden));
      audioView = nextAudioView;
    }
    if (state.screen !== previous?.screen) pausedSeconds = 0;
    freshPause = state.screen === 'paused' && previous && isSimulationRunning(previous);
    host.render(state);
    app.setSimulationRunning(app.flow.stepping);
  };
  const offLocale = settingsService.subscribe((settings, changed) => {
    if (!changed.includes('locale')) return;
    setLocale(settings.locale);
    document.documentElement.lang = COPY.locale;
    app.refreshCopy();
    host.render(app.flow.state);
  });
  const unsubscribe = app.flow.subscribe(sync);
  const offFrame = app.onFrame(({ raw, running, deltaSeconds, pausePressed, hintPressed, gamepadDisconnected }) => {
    pausedSeconds = trackPausedSeconds(pausedSeconds, app.flow.state.screen, deltaSeconds);
    if (running) {
      menuMemory = createMenuMemory();
      if (hintPressed) app.flow.dispatch({ type: 'hint' });
      else if (pausePressed || gamepadDisconnected) requestPause();
    } else {
      const menu = resolveMenuActions(raw.gamepad, menuMemory, deltaSeconds);
      menuMemory = menu.memory;
      const keyboardNav = resolveMenuNav(raw, app.bindings);
      const nav = guardResumeNav(
        {
          vertical: keyboardNav.vertical || menu.intent.vertical,
          horizontal: keyboardNav.horizontal || menu.intent.horizontal,
          confirm: keyboardNav.confirm || menu.intent.confirm,
          back: keyboardNav.back || menu.intent.back,
        },
        app.flow.state.screen,
        pausedSeconds,
        FLOW.pauseResumeGuardSeconds,
      );
      // The keyboard pause action resumes directly, including while the local hint card is open.
      if (nav.back && keyboardNav.back && app.flow.state.screen === 'paused') app.flow.dispatch({ type: 'resume' });
      else
        host.handleMenuIntent(nav, {
          source:
            keyboardNav.vertical || keyboardNav.horizontal || keyboardNav.confirm || keyboardNav.back
              ? 'keyboard'
              : 'gamepad',
        });
    }
  });
  const disposeAutoPause = installAutoPause({ requestPause });
  sync(app.flow.state);
  app.start(import.meta.env.DEV && selection.source !== 'default' ? levelId : null);
  // The title is now the entry screen. Real menu gestures still unlock audio.
  if (selection.source === 'default') app.flow.dispatch({ type: 'activate' });
  return {
    app,
    dispose() {
      removeUnlock();
      uiAudio.dispose();
      offGesture();
      offVolumes();
      offLocale();
      document.removeEventListener('visibilitychange', onAudioVisibility);
      disposeAutoPause();
      offFrame();
      unsubscribe();
      host.dispose();
      background?.dispose();
      app.dispose();
      audio.dispose();
    },
  };
}
const mounted = mountGame();

if (import.meta.hot) {
  const hot = import.meta.hot;
  /** @param {{ file: string, text: string }} update */
  const onLevelJson = (update) => mounted?.app?.dev?.applyLevelJson(update);
  hot.on('hps:level-json', onLevelJson);
  hot.dispose(() => {
    hot.off('hps:level-json', onLevelJson);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', flushSave);
    mounted?.dispose();
    uiInput.dispose();
    settingsService.dispose();
  });
}
