import { AUDIO } from '../config.js';
import { CUES } from './cues.js';
import { busGains, canRetrigger, combinedDuckDb, dbToGain, pruneDucks } from './mix.js';

function browserContext() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  return Context ? new Context() : null;
}

/** Browser shell. The audio context remains locked until a real user gesture. */
export function createAudioEngine({ createContext = browserContext, cues = CUES, config = AUDIO } = {}) {
  let context = null;
  let unavailable = false;
  let disposed = false;
  let mode = 'running';
  let musicCue = null;
  let ambienceCue = null;
  let clockDirection = 0;
  let volumes = null;
  let buses = {};
  let duckNode = null;
  let ducks = [];
  let previousDuckDb = 0;
  const buffers = new Map();
  const rotations = new Map();
  const lastPlayedAt = new Map();
  const voices = new Map();
  const loops = new Map();
  const gestureRemovers = new Set();
  let resolveContext;
  const contextReady = new Promise((resolve) => {
    resolveContext = resolve;
  });

  function applyMode() {
    const requested = musicCue ? 'running' : mode;
    if (!context || disposed || context.state === 'closed') return;
    if (context.state === requested) {
      syncMusic();
      syncAmbience();
      return;
    }
    try {
      const operation = requested === 'running' ? context.resume() : context.suspend();
      return Promise.resolve(operation)
        .then(() => {
          // A rapid pause/resume can change the desired state while an operation is pending.
          if (!disposed && requested !== (musicCue ? 'running' : mode)) applyMode();
          else {
            syncMusic();
            syncAmbience();
          }
        })
        .catch(() => {});
    } catch {
      /* An unavailable browser audio device must not affect the game. */
    }
  }
  function applyVolumes(initial = false) {
    if (!context || !duckNode) return;
    const gains = busGains(volumes, config);
    if (mode === 'suspended') {
      gains.sfx = 0;
      gains.ambience = 0;
    }
    for (const [bus, node] of Object.entries(buses)) {
      node.gain.cancelScheduledValues(context.currentTime);
      if (initial) {
        // Establish silence/defaults even before the first audio rendering quantum.
        node.gain.value = gains[bus];
        node.gain.setValueAtTime(gains[bus], context.currentTime);
      } else node.gain.setTargetAtTime(gains[bus], context.currentTime, config.smoothingSeconds);
    }
  }
  function syncMusic() {
    if (!disposed && musicCue && context?.state === 'running') start(musicCue, true);
  }
  function syncAmbience() {
    if (disposed || context?.state !== 'running') return;
    const desired = mode === 'running' ? ambienceCue : null;
    const active = desired ? loops.get(desired) : null;
    const now = context.currentTime;
    let startAt = now;
    for (const list of voices.values()) {
      for (const voice of list) {
        if (voice === active || voice.ended || cues[voice.cue]?.bus !== 'ambience') continue;
        if (!voice.stopping) {
          // Cancel a scheduled incoming track if the clock reverses again before it starts.
          if (voice.startAt > now) stop(voice, false);
          else stop(voice, true, config.ambience.fadeSeconds);
        }
        startAt = Math.max(startAt, voice.stopAt ?? now);
      }
    }
    if (!desired || active || !buffers.get(desired)?.length) return;
    const incoming = start(desired, true, startAt);
    if (!incoming) return;
    incoming.gain.gain.setValueAtTime(0, startAt);
    incoming.gain.gain.linearRampToValueAtTime(dbToGain(cues[desired].gainDb), startAt + config.ambience.fadeSeconds);
  }
  function release(voice) {
    if (voice.ended) return;
    voice.ended = true;
    voice.source.onended = null;
    voice.source.disconnect();
    voice.gain.disconnect();
    const remaining = (voices.get(voice.cue) ?? []).filter((item) => item !== voice);
    if (remaining.length) voices.set(voice.cue, remaining);
    else voices.delete(voice.cue);
    if (loops.get(voice.cue) === voice) loops.delete(voice.cue);
  }
  function stop(voice, fade = true, fadeSeconds = null) {
    if (voice.ended || (voice.stopping && (fade || voice.stopAt <= (context?.currentTime ?? 0)))) return;
    voice.stopping = true;
    if (loops.get(voice.cue) === voice) loops.delete(voice.cue);
    const seconds =
      fade && mode === 'running' && context?.state === 'running' ? (fadeSeconds ?? config.loopFadeSeconds) : 0;
    if (seconds) {
      voice.gain.gain.cancelScheduledValues(context.currentTime);
      if (fadeSeconds === null) voice.gain.gain.setTargetAtTime(0, context.currentTime, seconds / 3);
      else {
        voice.gain.gain.setValueAtTime(voice.gain.gain.value, context.currentTime);
        voice.gain.gain.linearRampToValueAtTime(0, context.currentTime + seconds);
      }
    }
    try {
      voice.stopAt = (context?.currentTime ?? 0) + seconds;
      voice.source.stop(voice.stopAt);
    } catch {
      release(voice);
    }
  }
  function start(cue, loop, startAt = context.currentTime) {
    const spec = cues[cue];
    const choices = buffers.get(cue);
    // Missing content is dropped, not queued, throttled, ducked, or synthesized.
    if (!spec || !choices?.length || (loop && (!spec.loop || loops.has(cue)))) return;
    const now = context.currentTime;
    if (!loop && !canRetrigger(lastPlayedAt.get(cue) ?? null, now, spec.minIntervalSeconds)) return;
    const rotation = rotations.get(cue) ?? 0;
    const source = context.createBufferSource();
    const gain = context.createGain();
    const voice = { cue, source, gain, startAt, stopAt: null, ended: false, stopping: false };
    source.buffer = choices[rotation % choices.length];
    source.loop = loop;
    gain.gain.setValueAtTime(dbToGain(spec.gainDb), now);
    source.connect(gain);
    gain.connect(buses[spec.bus]);
    source.onended = () => release(voice);
    try {
      source.start(startAt);
    } catch {
      release(voice);
      return;
    }
    rotations.set(cue, rotation + 1);
    lastPlayedAt.set(cue, now);
    const active = [...(voices.get(cue) ?? []), voice];
    voices.set(cue, active);
    if (loop) loops.set(cue, voice);
    if (spec.duckSeconds > 0) ducks.push({ start: now, holdSeconds: spec.duckSeconds });
    const playing = active.filter((item) => !item.stopping);
    for (const oldest of playing.slice(0, Math.max(0, playing.length - config.maxVoicesPerCue))) stop(oldest);
    return voice;
  }
  const engine = {
    get status() {
      if (disposed) return 'locked';
      if (unavailable || context?.state === 'closed') return 'unavailable';
      return context ? (context.state === 'running' ? 'running' : 'suspended') : 'locked';
    },
    get context() {
      return context;
    },
    unlock() {
      if (disposed || unavailable) return;
      if (!context) {
        try {
          context = createContext();
          if (!context) {
            unavailable = true;
            resolveContext(null);
            return;
          }
          for (const bus of ['master', 'music', 'sfx', 'ambience']) buses[bus] = context.createGain();
          duckNode = context.createGain();
          duckNode.gain.setValueAtTime(1, context.currentTime);
          buses.music.connect(duckNode);
          buses.ambience.connect(duckNode);
          duckNode.connect(buses.master);
          buses.sfx.connect(buses.master);
          buses.master.connect(context.destination);
          applyVolumes(true);
          resolveContext(context);
        } catch {
          unavailable = true;
          resolveContext(null);
          try {
            context?.close()?.catch(() => {});
          } catch {
            /* Nothing to close. */
          }
          context = null;
          buses = {};
          duckNode = null;
          return;
        }
      }
      return applyMode();
    },
    attachGestureUnlock(target) {
      if (disposed) return () => {};
      const unlock = () => engine.unlock();
      const options = { capture: true, passive: true };
      target.addEventListener('pointerdown', unlock, options);
      target.addEventListener('keydown', unlock, options);
      const remove = () => {
        target.removeEventListener('pointerdown', unlock, true);
        target.removeEventListener('keydown', unlock, true);
        gestureRemovers.delete(remove);
      };
      gestureRemovers.add(remove);
      return remove;
    },
    setVolumes(next) {
      if (disposed) return;
      volumes = { ...next };
      applyVolumes();
    },
    /** Persistent music intent survives loading, screen changes, and hidden-tab SFX suspension. */
    setMusic(cue) {
      if (disposed || cues[cue]?.bus !== 'music' || !cues[cue].loop || cue === musicCue) return;
      const previous = loops.get(musicCue);
      if (previous) stop(previous);
      musicCue = cue;
      applyMode();
    },
    setAmbience(cue) {
      if (disposed || (cue !== null && (cues[cue]?.bus !== 'ambience' || !cues[cue].loop))) return;
      if (cue === ambienceCue && (!cue || loops.has(cue))) return;
      ambienceCue = cue;
      syncAmbience();
    },
    setMode(next) {
      if (disposed || next === mode || !['running', 'suspended'].includes(next)) return;
      mode = next;
      if (mode === 'suspended') {
        engine.setClock(0);
        ducks = [];
        previousDuckDb = 0;
        if (context && duckNode) duckNode.gain.setTargetAtTime(1, context.currentTime, config.smoothingSeconds);
      }
      applyVolumes();
      applyMode();
    },
    /** The two clock voices share a start time; directional layers never overlap. */
    setClock(direction) {
      if (disposed) return;
      const selected = direction === 1 ? 'clockFuture' : 'clockPast';
      const ready =
        context?.state === 'running' &&
        mode === 'running' &&
        buffers.get('clockBase')?.length &&
        buffers.get(selected)?.length;
      const next = ready && (direction === 1 || direction === -1) ? direction : 0;
      if (next === clockDirection) return;
      for (const cue of ['clockBase', 'clockFuture', 'clockPast']) {
        const voice = loops.get(cue);
        if (voice) stop(voice, true, config.clock.edgeFadeSeconds);
      }
      clockDirection = 0;
      if (!next) return;
      // Outgoing voices reach zero before either incoming voice begins.
      const startAt = context.currentTime + config.clock.edgeFadeSeconds;
      const base = start('clockBase', true, startAt);
      const overlay = start(selected, true, startAt);
      if (!base || !overlay) {
        if (base) stop(base, false);
        if (overlay) stop(overlay, false);
        return;
      }
      base.source.playbackRate.setValueAtTime(config.clock.startRate, startAt);
      base.source.playbackRate.linearRampToValueAtTime(config.clock.maxRate, startAt + config.clock.rampSeconds);
      overlay.source.playbackRate.setValueAtTime(config.clock.overlayRate, startAt);
      for (const voice of [base, overlay]) {
        voice.gain.gain.setValueAtTime(0, startAt);
        voice.gain.gain.linearRampToValueAtTime(
          dbToGain(cues[voice.cue].gainDb),
          startAt + config.clock.edgeFadeSeconds,
        );
      }
      clockDirection = next;
    },
    handle(commands) {
      if (disposed) return;
      for (const command of commands) {
        // Stops must still clear paused voices before a menu resumes the context.
        if (command.type === 'stopLoop') {
          const voice = loops.get(command.cue);
          if (voice) stop(voice);
        } else if (command.type === 'stopLoops') {
          engine.setClock(0);
          for (const [cue, voice] of loops) if (cues[cue]?.bus === 'sfx') stop(voice);
        } else if (context?.state === 'running' && mode === 'running') {
          if (command.type === 'play' || command.type === 'startLoop') start(command.cue, command.type === 'startLoop');
        }
      }
    },
    update() {
      if (disposed || mode !== 'running' || context?.state !== 'running') return;
      ducks = pruneDucks(ducks, context.currentTime, config.duck);
      const db = combinedDuckDb(ducks, context.currentTime, config.duck);
      if (db === previousDuckDb) return;
      previousDuckDb = db;
      duckNode.gain.setTargetAtTime(dbToGain(db), context.currentTime, config.smoothingSeconds);
    },
    registerBuffers(cue, choices) {
      if (
        disposed ||
        !Object.hasOwn(cues, cue) ||
        !Array.isArray(choices) ||
        !choices.length ||
        choices.some((buffer) => !buffer || typeof buffer.getChannelData !== 'function' || !(buffer.duration > 0))
      )
        return false;
      buffers.set(cue, [...choices]);
      rotations.set(cue, 0);
      syncMusic();
      syncAmbience();
      return true;
    },
    async loadBuffers(cue, urls) {
      try {
        const files = await Promise.all(
          urls.map(async (url) => {
            const response = await fetch(url);
            if (!response.ok) throw new Error(`Audio request failed: ${response.status}`);
            return response.arrayBuffer();
          }),
        );
        const decoder = await contextReady;
        if (!decoder || disposed) return false;
        const decoded = await Promise.all(files.map((file) => decoder.decodeAudioData(file)));
        return engine.registerBuffers(cue, decoded);
      } catch {
        // Missing content or an unavailable decoder must never block menu actions.
        return false;
      }
    },
    getBusInput(bus) {
      return disposed ? null : (buses[bus] ?? null);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      musicCue = null;
      ambienceCue = null;
      clockDirection = 0;
      resolveContext(null);
      for (const remove of [...gestureRemovers]) remove();
      for (const list of [...voices.values()])
        for (const voice of list) {
          stop(voice, false);
          release(voice);
        }
      loops.clear();
      voices.clear();
      buffers.clear();
      rotations.clear();
      lastPlayedAt.clear();
      ducks = [];
      for (const node of [...Object.values(buses), duckNode]) node?.disconnect();
      try {
        context?.close()?.catch(() => {});
      } catch {
        /* A closed device needs no further cleanup. */
      }
      context = null;
      buses = {};
      duckNode = null;
    },
  };
  return engine;
}
