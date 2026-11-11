import { describe, expect, it } from 'vitest';
import { audioMode, mapFlowChange, mapSessionEvents } from '../src/audio/dispatch.js';

const play = (cue) => ({ type: 'play', cue });
const stop = { type: 'stopLoop', cue: 'sizzle' };
const view = (screen, returnTo = null) => ({
  screen,
  returnTo,
  running: screen === 'playing' || screen === 'immunityLap',
});

describe('session audio commands', () => {
  it.each([
    ['died', 'crumble'],
    ['completed', 'victory'],
  ])('ends danger before %s feedback', (type, cue) => {
    expect(mapSessionEvents([{ type }])).toEqual([stop, play(cue)]);
  });
  it('plays appear only for an automatic death reset, never for manual restart or an unknown cause', () => {
    expect(mapSessionEvents([{ type: 'reset', cause: 'death' }])).toEqual([stop, play('respawn')]);
    expect(mapSessionEvents([{ type: 'reset', cause: 'restart' }])).toEqual([stop]);
    expect(mapSessionEvents([{ type: 'reset' }])).toEqual([stop]);
  });
  it('distinguishes time direction, limit, lamp state, gate, other mechanisms, and pushes', () => {
    expect(
      mapSessionEvents([
        { type: 'hourCrossed', direction: 1 },
        { type: 'hourCrossed', direction: -1 },
        { type: 'timeLimitReached', edge: 'min' },
        { type: 'timeLimitReached', edge: 'max' },
        { type: 'lampToggled', on: true },
        { type: 'lampToggled', on: false },
        { type: 'mechanismChanged', mechanismType: 'gate', previous: { open: false }, state: { open: true } },
        { type: 'mechanismChanged', mechanismType: 'awning' },
        { type: 'pushed' },
      ]),
    ).toEqual(
      ['hourTick', 'rewindTick', 'timeLock', 'lampOn', 'lampOff', 'gateMove', 'mechanismMove', 'push'].map(play),
    );
  });
  it('deduplicates cues across fixed substeps and retains their first event order', () => {
    const events = Object.freeze([
      Object.freeze({ type: 'hourCrossed', direction: 1 }),
      Object.freeze({ type: 'pushed' }),
      Object.freeze({ type: 'hourCrossed', direction: 1 }),
    ]);
    expect(mapSessionEvents(events)).toEqual([play('hourTick'), play('push')]);
  });
  it('sounds a gate only when it changes from closed to open, ignoring closure and cosmetic lift changes', () => {
    const change = (previous, state) => ({ type: 'mechanismChanged', mechanismType: 'gate', previous, state });
    expect(mapSessionEvents([change({ open: false, lift: 0.8 }, { open: true, lift: 1 })])).toEqual([play('gateMove')]);
    expect(
      mapSessionEvents([
        change({ open: true, lift: 1 }, { open: false, lift: 1 }),
        change({ open: false, lift: 0 }, { open: false, lift: 0.3 }),
        change({ open: true, lift: 1 }, { open: true, lift: 1 }),
        change(null, { open: true }),
        change({ open: false }, null),
        change({ open: false }, { open: 1 }),
      ]),
    ).toEqual([]);
    const opening = change({ open: false }, { open: true });
    expect(mapSessionEvents([opening, opening])).toEqual([play('gateMove')]);
  });
  it('uses the final danger-loop intention at its first position in the frame', () => {
    expect(mapSessionEvents([{ type: 'dangerStarted' }, { type: 'died' }, { type: 'reset', cause: 'death' }])).toEqual([
      stop,
      play('crumble'),
      play('respawn'),
    ]);
    expect(mapSessionEvents([{ type: 'dangerStarted' }, { type: 'dangerEnded' }, { type: 'dangerStarted' }])).toEqual([
      { type: 'startLoop', cue: 'sizzle' },
    ]);
    expect(mapSessionEvents([{ type: 'dangerEnded' }, { type: 'dangerEnded' }])).toEqual([stop]);
  });
  it('ignores unknown and malformed events without guessing cue parameters', () => {
    expect(
      mapSessionEvents([
        null,
        undefined,
        3,
        'died',
        {},
        { type: 'unknown' },
        { type: 'hourCrossed', direction: 0 },
        { type: 'lampToggled', on: 'yes' },
        { type: 'mechanismChanged' },
      ]),
    ).toEqual([]);
  });
});
describe('audio suspension and flow cleanup', () => {
  it('keeps pause menus audible and suspends any hidden screen', () => {
    for (const state of [view('paused'), view('options', 'paused')]) expect(audioMode(state, false)).toBe('running');
    for (const screen of ['playing', 'title', 'victory', 'options'])
      expect(audioMode(view(screen), true)).toBe('suspended');
  });
  it('runs on title, profiles, maps, transitions, endings, credits, and gameplay', () => {
    for (const screen of [
      'title',
      'profiles',
      'options',
      'levelSelect',
      'victory',
      'transition',
      'reunion',
      'credits',
      'playing',
      'immunityLap',
    ])
      expect(audioMode(view(screen), false)).toBe('running');
  });
  it('stops gameplay loops when leaving the stage for a running menu or victory', () => {
    for (const screen of ['title', 'levelSelect', 'victory', 'transition', 'reunion', 'credits'])
      expect(mapFlowChange(view('playing'), view(screen))).toEqual([{ type: 'stopLoops' }]);
    expect(mapFlowChange(view('paused'), view('title'))).toEqual([{ type: 'stopLoops' }]);
  });
  it('clears gameplay loops for pause menus, ignores unchanged screens, and resumes without replay commands', () => {
    expect(mapFlowChange(view('playing'), view('paused'))).toEqual([{ type: 'stopLoops' }]);
    expect(mapFlowChange(view('paused'), view('options', 'paused'))).toEqual([{ type: 'stopLoops' }]);
    expect(mapFlowChange(view('title'), view('title'))).toEqual([]);
    expect(mapFlowChange(view('paused'), view('playing'))).toEqual([]);
  });
});
