import { describe, expect, it } from 'vitest';
import { FLOW } from '../src/config.js';
import { createStageLifecycle } from '../src/app/stage-lifecycle.js';
import { LevelLoadError } from '../src/app/scene-manager.js';
import { createSaveStore } from '../src/save/save-store.js';
import { createMemoryStorageAdapter, saveKeys } from '../src/save/storage.js';
import {
  createProfile,
  getActiveProfile,
  isStageUnlocked,
  recordStageComplete,
  updateSettings,
} from '../src/game/progress.js';
import { createSettingsService } from '../src/app/settings.js';
import { sanitizeSettings } from '../src/save/schema.js';
import { createStageHints } from '../src/app/stage-hints.js';
import { DEFAULT_BINDINGS } from '../src/input/bindings.js';

const T0 = '2026-11-06T12:00:00.000Z';
// 'gatehouse' is planned between the forest and the summit but has no level file: it is pending.
const PLANNED = Object.freeze(['first-shade', 'forest-entrance', 'gatehouse', 'summit']);
const ORDER = Object.freeze(PLANNED.filter((id) => id !== 'gatehouse'));
const FINAL = PLANNED[PLANNED.length - 1];
const NO_EDGES = { restart: false, interact: false };
const DT = 1 / 60;

/**
 * A lifecycle over a real memory-backed save store, with a fake stage loader and curtain. The shared log records
 * storage writes, stage loads, and curtain calls in the order they happen.
 */
function setup({ profile = true, failOn = null, hasView, ports = {}, portalExitSeconds = 0 } = {}) {
  const log = [];
  const adapter = createMemoryStorageAdapter();
  const write = adapter.write;
  adapter.write = (key, value) => {
    log.push(['write', key]);
    return write(key, value);
  };
  const store = createSaveStore({ adapter, namespace: 'test', now: () => T0 });
  store.load();
  if (profile) {
    store.update((save, now) => createProfile(save, 0, 'Ana', now));
    store.commit();
  }
  log.length = 0;
  let loaded = null;
  const lifecycle = createStageLifecycle({
    store,
    order: ORDER,
    finalStageId: FINAL,
    portalExitSeconds,
    hasView,
    closeSeconds: FLOW.curtainCloseSeconds,
    curtain: {
      close: (options) => log.push(options?.card === false ? ['curtain', 'close', 'no-card'] : ['curtain', 'close']),
      open: (options) => log.push(['curtain', 'open', options?.instant === true]),
    },
    loadLevel(stageId, options) {
      if (stageId === failOn) throw new LevelLoadError(stageId, 'invalid-level', []);
      log.push(['load', stageId, options]);
      loaded = stageId;
    },
    ports: { stageShown: (stageId) => log.push(['shown', stageId]), ...ports },
  });
  /** One app frame: flow tick and loader, edge latch, fixed steps, completion, render. */
  function frame({ seconds = DT, actions = NO_EDGES, completed = false } = {}) {
    lifecycle.beginFrame(seconds);
    lifecycle.latch(actions);
    let edges = null;
    if (lifecycle.stepping && loaded !== null) {
      edges = lifecycle.takeEdges();
      lifecycle.stageEvents(completed ? [{ type: 'completed' }] : [], loaded);
    }
    lifecycle.afterRender();
    return edges;
  }
  /** Runs frames until the flow reaches screen (at most twenty seconds). */
  function until(screen, options) {
    for (let i = 0; i < 1200 && lifecycle.state.screen !== screen; i += 1) frame(options);
    expect(lifecycle.state.screen).toBe(screen);
  }
  const savedProfile = () => {
    const raw = adapter.read(saveKeys('test').main).value;
    return raw === null ? null : getActiveProfile(JSON.parse(raw));
  };
  const kinds = (kind) => log.filter((entry) => entry[0] === kind);
  return { lifecycle, store, log, frame, until, savedProfile, kinds, loaded: () => loaded };
}

describe('stage lifecycle: portal departure', () => {
  it('persists completion before departure, drops queued restart/interact, and loads only after victory confirmation', () => {
    const { lifecycle, until, frame, savedProfile, kinds } = setup({ hasView: () => true, portalExitSeconds: 1.1 });
    lifecycle.boot('first-shade');
    until('playing');
    frame({ completed: true });
    expect(lifecycle.state.screen).toBe('departing');
    expect(savedProfile().stages['first-shade'].completed).toBe(true);
    expect(lifecycle.stepping).toBe(false);
    lifecycle.dispatch({ type: 'confirm' });
    frame({ seconds: 0.5, actions: { restart: true, interact: true } });
    expect(lifecycle.state.screen).toBe('departing');
    expect(kinds('load')).toHaveLength(1);
    until('victory');
    frame({ seconds: 10 });
    expect(lifecycle.state.screen).toBe('victory');
    expect(kinds('load')).toHaveLength(1);
    lifecycle.dispatch({ type: 'confirm' });
    until('playing');
    expect(lifecycle.takeEdges()).toEqual(NO_EDGES);
    expect(kinds('load')).toHaveLength(2);
    lifecycle.dispose();
  });
});

describe('stage lifecycle: entering a stage', () => {
  it('opens gameplay hints before mounting pause, without revealing, loading, saving, or retaining simulation edges', () => {
    const hints = createStageHints('leaving-the-cave', {
      getBindings: () => DEFAULT_BINDINGS,
      isNoticeEnabled: () => false,
    });
    let requestedAtMount = false;
    const { lifecycle, until, log } = setup({
      hasView: () => true,
      ports: {
        showHint: () => hints.port.requestOpen(),
        screenChanged(state) {
          if (state.screen === 'paused') requestedAtMount = hints.port.consumeOpenRequest();
        },
      },
    });
    lifecycle.boot('first-shade');
    until('playing');
    log.length = 0;
    lifecycle.latch({ restart: true, interact: true });
    lifecycle.dispatch({ type: 'hint' });
    expect(requestedAtMount).toBe(true);
    expect(lifecycle.state.screen).toBe('paused');
    expect(lifecycle.stepping).toBe(false);
    expect(lifecycle.takeEdges()).toEqual(NO_EDGES);
    expect(hints.port.get().view.revealed).toBe(0);
    expect(log).toEqual([]);
    hints.port.revealNext();
    lifecycle.dispatch({ type: 'resume' });
    lifecycle.dispatch({ type: 'hint' });
    expect(hints.port.get().view.revealed).toBe(1);
    lifecycle.dispose();
  });
  it('flushes pending options into the latest progress before returning to the title', () => {
    let service;
    const { lifecycle, store, savedProfile, kinds } = setup({
      hasView: () => true,
      ports: { flushSettings: () => service.flush() },
    });
    service = createSettingsService({
      initial: store.get().settings,
      sanitize: sanitizeSettings,
      timers: { set: () => 0, clear() {} },
      persist(settings) {
        store.update((save) => updateSettings(save, settings));
        store.commitIfDirty();
      },
    });
    lifecycle.prepare();
    lifecycle.dispatch({ type: 'activate' });
    lifecycle.dispatch({ type: 'options' });
    service.update({ shiftMode: 'toggle' });
    // Progress can change after the settings service was created; it must not be overwritten by its flush.
    store.update((save, now) => recordStageComplete(save, 'first-shade', now));
    lifecycle.dispatch({ type: 'back' });
    expect(lifecycle.state.screen).toBe('title');
    expect(savedProfile().stages['first-shade'].completed).toBe(true);
    expect(store.load().save.settings.shiftMode).toBe('toggle');
    expect(kinds('write').filter((entry) => entry[1] === saveKeys('test').main)).toHaveLength(1);
    service.dispose();
  });

  it('discards edges waiting before pause but preserves a menu restart until its next fixed step', () => {
    const { lifecycle, until } = setup({ hasView: () => true });
    lifecycle.boot('first-shade');
    until('playing');
    lifecycle.latch({ restart: true, interact: true });
    lifecycle.dispatch({ type: 'pause' });
    expect(lifecycle.stepping).toBe(false);
    expect(lifecycle.takeEdges()).toEqual(NO_EDGES);
    lifecycle.dispatch({ type: 'restart' });
    lifecycle.beginFrame(0);
    expect(lifecycle.stepping).toBe(true);
    expect(lifecycle.takeEdges()).toEqual({ restart: true, interact: false });
    expect(lifecycle.takeEdges()).toEqual(NO_EDGES);
  });

  it('waits for activation and keeps an implemented title frozen without loading a stage', () => {
    const { lifecycle, frame, kinds } = setup({ hasView: (screen) => ['boot', 'title'].includes(screen) });
    lifecycle.prepare();
    expect(lifecycle.state).toMatchObject({ screen: 'boot', boot: { ready: true, activated: false } });
    expect(lifecycle.stepping).toBe(false);
    frame();
    expect(kinds('load')).toEqual([]);
    lifecycle.dispatch({ type: 'activate' });
    expect(lifecycle.state.screen).toBe('title');
    expect(lifecycle.stepping).toBe(false);
    frame();
    expect(kinds('load')).toEqual([]);
  });

  it('defers a direct preview until activation and notifies presentation only after saving', () => {
    const { lifecycle, until, savedProfile, frame, kinds } = setup({ hasView: () => true });
    lifecycle.prepare('first-shade');
    frame();
    expect(kinds('load')).toEqual([]);
    lifecycle.dispatch({ type: 'activate' });
    until('playing');
    let completed = false;
    lifecycle.subscribe((state) => {
      if (state.screen === 'victory') completed = savedProfile().stages['first-shade'].completed;
    });
    frame({ completed: true });
    expect(completed).toBe(true);
  });

  it('boots straight into the stage behind the curtain and plays only once it is ready', () => {
    const { lifecycle, frame, until, kinds, log } = setup();
    lifecycle.boot('first-shade');
    expect(lifecycle.state.screen).toBe('transition');
    expect(lifecycle.stepping).toBe(false);
    frame();
    expect(kinds('load')).toEqual([]);
    until('playing');
    expect(kinds('load')).toEqual([['load', 'first-shade', { immune: false }]]);
    expect(log.slice(-2)).toEqual([
      ['curtain', 'open', false],
      ['shown', 'first-shade'],
    ]);
    expect(lifecycle.stepping).toBe(true);
  });

  it('moves the castle map cursor to the campaign stage that became ready, without writing', () => {
    const { lifecycle, store, until, kinds } = setup();
    lifecycle.boot('forest-entrance');
    until('playing');
    expect(getActiveProfile(store.get()).lastStageId).toBe('forest-entrance');
    expect(store.dirty).toBe(true);
    expect(kinds('write')).toEqual([]);
  });

  it('leaves the cursor alone for a stage outside the campaign', () => {
    const { lifecycle, store, until } = setup();
    lifecycle.boot('castle-courtyard');
    until('playing');
    expect(getActiveProfile(store.get()).lastStageId).toBe(null);
  });
});

describe('stage lifecycle: completion', () => {
  it('records and writes the completion in the frame of the event, before any stage change', () => {
    const { lifecycle, frame, until, savedProfile, log } = setup();
    lifecycle.boot('first-shade');
    until('playing');
    log.length = 0;
    frame({ completed: true });
    expect(lifecycle.state.screen).toBe('victory');
    expect(savedProfile().stages['first-shade']).toEqual({ completed: true, firstCompletedAt: T0 });
    expect(log.filter(([kind]) => kind === 'write').length).toBeGreaterThan(0);
    lifecycle.dispatch({ type: 'confirm' });
    until('playing');
    const firstLoad = log.findIndex(([kind]) => kind === 'load');
    const lastWrite = log.findLastIndex(([kind]) => kind === 'write');
    expect(lastWrite).toBeLessThan(firstLoad);
    expect(log[firstLoad]).toEqual(['load', 'forest-entrance', { immune: false }]);
  });

  it('records a completion once even when the completed event repeats', () => {
    const { lifecycle, frame, until, kinds, savedProfile } = setup();
    lifecycle.boot('first-shade');
    until('playing');
    frame({ completed: true });
    const writes = kinds('write').length;
    frame({ completed: true });
    frame({ completed: true });
    expect(kinds('write')).toHaveLength(writes);
    expect(savedProfile().stages['first-shade'].completed).toBe(true);
  });

  it('keeps the completed stage frozen until confirmation', () => {
    const auto = setup();
    auto.lifecycle.boot('first-shade');
    auto.until('playing');
    auto.frame({ completed: true });
    const writes = auto.kinds('write').length;
    for (let i = 0; i < 600; i += 1) expect(auto.frame()).toBeNull();
    expect(auto.lifecycle.state.screen).toBe('victory');
    expect(auto.kinds('load')).toHaveLength(1);
    expect(auto.kinds('write')).toHaveLength(writes);

    const skip = setup();
    skip.lifecycle.boot('first-shade');
    skip.until('playing');
    skip.frame({ completed: true });
    skip.lifecycle.dispatch({ type: 'confirm' });
    expect(skip.lifecycle.state).toMatchObject({ screen: 'transition', stageId: 'forest-entrance' });
    // Repeated confirms during the curtain never load the stage twice.
    skip.lifecycle.dispatch({ type: 'confirm' });
    skip.until('playing');
    expect(skip.kinds('load').map(([, id]) => id)).toEqual(['first-shade', 'forest-entrance']);
  });

  it('skips pending campaign ids when advancing', () => {
    const { lifecycle, frame, until, loaded, store } = setup();
    lifecycle.boot('forest-entrance');
    until('playing');
    frame({ completed: true });
    lifecycle.dispatch({ type: 'confirm' });
    until('playing');
    expect(loaded()).toBe('summit');
    expect(isStageUnlocked(getActiveProfile(store.get()), ORDER, 'summit')).toBe(true);
  });

  it('advances without recording anything when no profile is active', () => {
    const { lifecycle, frame, until, kinds, loaded, store } = setup({ profile: false });
    lifecycle.boot('first-shade');
    until('playing');
    frame({ completed: true });
    expect(lifecycle.state.screen).toBe('victory');
    lifecycle.dispatch({ type: 'confirm' });
    until('playing');
    expect(loaded()).toBe('forest-entrance');
    expect(kinds('write')).toEqual([]);
    expect(store.dirty).toBe(false);
  });

  it('drops a restart pressed during the victory card and the curtain', () => {
    const { lifecycle, frame, until, loaded } = setup();
    lifecycle.boot('first-shade');
    until('playing');
    frame({ completed: true });
    expect(frame({ actions: { restart: true, interact: true } })).toBeNull();
    expect(lifecycle.state.screen).toBe('victory');
    lifecycle.dispatch({ type: 'confirm' });
    until('playing', { actions: { restart: true, interact: true } });
    expect(loaded()).toBe('forest-entrance');
    expect(frame()).toEqual(NO_EDGES);
    // While playing, a press reaches the next fixed step once.
    expect(frame({ actions: { restart: true, interact: false } })).toEqual({ restart: true, interact: false });
    expect(frame()).toEqual(NO_EDGES);
  });
});

describe('stage lifecycle: the final stage and the ending', () => {
  const confirmPages = (lifecycle, frame, until) => {
    for (let page = 0; page < FLOW.endingPages.pages; page++) {
      expect(lifecycle.state).toMatchObject({ screen: 'storyPages', storySet: 'ending', storyPage: page });
      // Held or repeated presses and long waits never turn a page.
      for (let i = 0; i < 30; i++) expect(frame({ seconds: 1, actions: { restart: true, interact: true } })).toBeNull();
      expect(lifecycle.state.storyPage).toBe(page);
      lifecycle.dispatch({ type: 'confirm' });
    }
    // The curtain closes over the last page before returning to the tower for the shared jump.
    expect(lifecycle.state).toMatchObject({ screen: 'storyPages', cover: { to: { kind: 'summitDeparture' } } });
    until('summitDeparture');
  };

  it('saves the ending before victory, then plays the reunion, pages, and shared jump before credits', () => {
    let starts = 0;
    const reunions = [];
    const { lifecycle, frame, until, kinds, savedProfile } = setup({
      hasView: () => true,
      ports: {
        playReunion: (stageId) => reunions.push(stageId),
        beginImmunityLap: () => {
          starts++;
          expect(savedProfile().flags).toMatchObject({ reunionSeen: true, finalPagesSeen: true });
          return true;
        },
      },
    });
    lifecycle.boot(FINAL);
    until('playing');
    frame({ completed: true });
    expect(lifecycle.state.screen).toBe('victory');
    expect(savedProfile().flags).toMatchObject({ campaignComplete: true, endingSeen: true });
    expect(savedProfile().stages[FINAL].completed).toBe(true);
    expect(savedProfile().flags.reunionSeen).toBeUndefined();
    // The victory card waits indefinitely and drops gameplay presses.
    for (let i = 0; i < 120; i++) expect(frame({ seconds: 1, actions: { restart: true, interact: true } })).toBeNull();
    expect(lifecycle.state.screen).toBe('victory');
    expect(reunions).toEqual([]);
    lifecycle.dispatch({ type: 'confirm' });
    expect(lifecycle.state).toMatchObject({ screen: 'victory', cover: { to: { kind: 'reunion' } } });
    expect(reunions).toEqual([]);
    until('reunion');
    expect(lifecycle.state.screen).toBe('reunion');
    expect(reunions).toEqual([FINAL]);
    expect(lifecycle.stepping).toBe(false);
    expect(frame({ actions: { restart: true, interact: true } })).toBeNull();
    until('storyPages');
    expect(savedProfile().flags.reunionSeen).toBe(true);
    expect(savedProfile().flags.finalPagesSeen).toBeUndefined();
    confirmPages(lifecycle, frame, until);
    expect(lifecycle.state.screen).toBe('summitDeparture');
    expect(savedProfile().flags).toMatchObject({ reunionSeen: true, finalPagesSeen: true });
    expect(starts).toBe(0);
    expect(reunions).toEqual([FINAL]);
    expect(kinds('load')).toHaveLength(1);
    expect(lifecycle.takeEdges()).toEqual(NO_EDGES);
    frame();
    expect(starts).toBe(0);
    until('credits');
    expect(lifecycle.state.screen).toBe('credits');
    expect(lifecycle.stepping).toBe(false);
    lifecycle.dispatch({ type: 'back' });
    expect(lifecycle.state.screen).toBe('title');
  });

  it('resumes an interrupted first ending from the castle map without replaying the final stage', () => {
    const reunions = [];
    let starts = 0;
    const { lifecycle, frame, until, kinds, log, savedProfile } = setup({
      hasView: () => true,
      ports: { playReunion: (stageId) => reunions.push(stageId), beginImmunityLap: () => ++starts > 0 },
    });
    lifecycle.boot(FINAL);
    until('playing');
    frame({ completed: true });
    lifecycle.dispatch({ type: 'confirm' });
    until('reunion');
    // Leaving during the reunion: it was never fully watched, so it plays again.
    lifecycle.prepare();
    lifecycle.dispatch({ type: 'activate' });
    expect(lifecycle.state.screen).toBe('title');
    log.length = 0;
    lifecycle.dispatch({ type: 'levels' });
    expect(lifecycle.state).toMatchObject({ screen: 'transition', stageId: FINAL, afterLoad: 'reunion' });
    until('reunion');
    expect(kinds('load')).toEqual([['load', FINAL, { immune: false, ending: true }]]);
    expect(log.filter(([kind]) => kind === 'curtain').at(-1)).toEqual(['curtain', 'open', false]);
    expect(reunions).toEqual([FINAL, FINAL]);
    until('storyPages');
    // Leaving on a later page keeps the pages pending; the reunion was watched, so they resume from page one.
    lifecycle.dispatch({ type: 'confirm' });
    lifecycle.dispatch({ type: 'confirm' });
    lifecycle.dispatch({ type: 'back' });
    until('title');
    expect(savedProfile().flags.finalPagesSeen).toBeUndefined();
    log.length = 0;
    lifecycle.dispatch({ type: 'levels' });
    until('storyPages');
    expect(kinds('load')).toEqual([['load', FINAL, { immune: false, ending: true }]]);
    expect(reunions).toHaveLength(2);
    confirmPages(lifecycle, frame, until);
    expect(lifecycle.state.screen).toBe('summitDeparture');
    expect(starts).toBe(0);
    expect(savedProfile().flags.finalPagesSeen).toBe(true);
    // Once the pages were confirmed, the castle map opens normally.
    lifecycle.prepare();
    lifecycle.dispatch({ type: 'activate' });
    lifecycle.dispatch({ type: 'levels' });
    expect(lifecycle.state.screen).toBe('levelSelect');
  });
});

describe('stage lifecycle: load failure', () => {
  it('goes to the fatal screen with the curtain open and the previous completion already saved', () => {
    const { lifecycle, frame, until, log, savedProfile } = setup({ failOn: 'forest-entrance' });
    lifecycle.boot('first-shade');
    until('playing');
    frame({ completed: true });
    lifecycle.dispatch({ type: 'confirm' });
    until('fatal');
    expect(lifecycle.state.fatalReason).toBe('stageLoad');
    expect(log.at(-1)).toEqual(['curtain', 'open', true]);
    expect(savedProfile().stages['first-shade'].completed).toBe(true);
    expect(lifecycle.stepping).toBe(false);
    expect(lifecycle.loading).toBe(false);
  });
});

describe('stage lifecycle: development stage switch', () => {
  it('replaces a pending advance with the selected stage', () => {
    const { lifecycle, frame, until, kinds } = setup();
    lifecycle.boot('first-shade');
    until('playing');
    frame({ completed: true });
    lifecycle.dispatch({ type: 'confirm' });
    frame({ seconds: 0.1 });
    lifecycle.boot('castle-courtyard');
    until('playing');
    expect(kinds('load').map(([, id]) => id)).toEqual(['first-shade', 'castle-courtyard']);
    expect(lifecycle.state.stageId).toBe('castle-courtyard');
  });
});

describe('stage lifecycle: the opening story', () => {
  it('covers profile creation, shows the five pages, and only then loads the first stage through the curtain', () => {
    const screens = [];
    let cleared = 0;
    const { lifecycle, frame, until, log, kinds, savedProfile, loaded } = setup({
      profile: false,
      hasView: () => true,
      ports: { screenChanged: (state) => screens.push(state.screen), clearInput: () => cleared++ },
    });
    lifecycle.prepare();
    lifecycle.dispatch({ type: 'activate' });
    lifecycle.dispatch({ type: 'play' });
    expect(lifecycle.state.screen).toBe('profileCreate');
    log.length = 0;
    screens.length = 0;
    lifecycle.dispatch({ type: 'submitName', name: 'Ana' });
    // The profile is saved at once; the curtain closes over the creation screen, without a stage card, before the
    // first page mounts, and no stage loads.
    expect(log).toEqual([
      ['write', saveKeys('test').main],
      ['curtain', 'close', 'no-card'],
    ]);
    expect(lifecycle.state).toMatchObject({ screen: 'profileCreate', cover: { to: { kind: 'pages' } } });
    expect(screens).toEqual([]);
    // Input during the cover is dropped.
    lifecycle.dispatch({ type: 'back' });
    lifecycle.dispatch({ type: 'submitName', name: 'Bia' });
    expect(lifecycle.state.screen).toBe('profileCreate');
    until('storyPages');
    expect(lifecycle.state).toMatchObject({ storySet: 'opening', storyPage: 0, cover: null });
    expect(log.at(-1)).toEqual(['curtain', 'open', false]);
    expect(screens).toEqual(['storyPages']);
    expect(savedProfile().name).toBe('Ana');
    expect(savedProfile().flags.openingSeen).toBeUndefined();
    for (let page = 0; page < FLOW.openingPages.pages; page++) {
      expect(lifecycle.state).toMatchObject({ screen: 'storyPages', storySet: 'opening', storyPage: page });
      // Long waits and held gameplay presses never turn a page or start the stage.
      for (let i = 0; i < 30; i++) expect(frame({ seconds: 1, actions: { restart: true, interact: true } })).toBeNull();
      expect(lifecycle.state.storyPage).toBe(page);
      expect(kinds('load')).toEqual([]);
      lifecycle.dispatch({ type: 'confirm' });
    }
    // Confirming the last page saves the flag, then the curtain closes over that page before the stage loads.
    expect(savedProfile().flags.openingSeen).toBe(true);
    expect(lifecycle.state).toMatchObject({
      screen: 'storyPages',
      cover: { to: { kind: 'stage', stageId: ORDER[0] } },
    });
    expect(log.slice(-2)).toEqual([
      ['write', saveKeys('test').main],
      ['curtain', 'close', 'no-card'],
    ]);
    const before = cleared;
    until('playing');
    expect(kinds('load')).toEqual([['load', ORDER[0], { immune: false }]]);
    expect(loaded()).toBe(ORDER[0]);
    expect(cleared).toBeGreaterThan(before);
    expect(lifecycle.takeEdges()).toEqual(NO_EDGES);
    expect(screens).toEqual(['storyPages', 'transition', 'playing']);
  });

  it('never shows the pages again for that profile: R, death, replays, and the castle map', () => {
    const { lifecycle, frame, until, kinds } = setup({ profile: false, hasView: () => true });
    lifecycle.prepare();
    lifecycle.dispatch({ type: 'activate' });
    lifecycle.dispatch({ type: 'play' });
    lifecycle.dispatch({ type: 'submitName', name: '' });
    until('storyPages');
    for (let page = 0; page < FLOW.openingPages.pages; page++) lifecycle.dispatch({ type: 'confirm' });
    until('playing');
    expect(frame({ actions: { restart: true, interact: false } })).toEqual({ restart: true, interact: false });
    for (let i = 0; i < 30; i++) frame();
    expect(lifecycle.state.screen).toBe('playing');
    lifecycle.prepare();
    lifecycle.dispatch({ type: 'activate' });
    lifecycle.dispatch({ type: 'levels' });
    expect(lifecycle.state.screen).toBe('levelSelect');
    lifecycle.dispatch({ type: 'chooseStage', stageId: ORDER[0] });
    until('playing');
    expect(kinds('load')).toHaveLength(2);
  });
});
