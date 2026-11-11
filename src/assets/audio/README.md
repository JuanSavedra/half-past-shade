# Audio content

The two UI effects and Footsteps.wav supplied by the user are currently approved.
Music, ambience, and other gameplay effects remain unregistered.

`ui/select-click.wav` and `ui/select-hover.wav` are stereo, 44.1 kHz, 16-bit PCM
WAVs derived from `source/Select Click.wav` and `source/Select Hover.wav`.
The source files are preserved unchanged for future mastering.

Both playback files have an active RMS level of -20 dBFS, measured across 10 ms
blocks above -50 dBFS. A constant gain preserves their dynamics, timing, and
stereo balance. There is no compression, trimming, looping, or clipping. Use
this same measurement for future short UI effects, keep peaks below -1 dBFS,
and review perceived loudness alongside these references. Music will need its
own loudness assessment when supplied.

| Effect | Applied gain | Output sample peak | Source SHA-256 |
| --- | --- | --- | --- |
| Click | -3.123 dB | -7.122 dBFS | `9136caeb750756176bd696d639ec74261523fa1f9d8312be6ccd673a506e0a2b` |
| Hover | -3.809 dB | -7.865 dBFS | `00270a1847195cddb82d1b10c9407880ce311f522284afaefdc218fbba70d3ed` |

`src/audio/content.js` loads the approved assets into the existing engine;
`src/audio/cues.js` routes them through SFX and master at matching cue gain.
The master slider defaults to 5% for new settings, using the existing decibel
curve. Valid saved volume preferences are retained.

`src/ui/audio.js` delegates mouse entry and button activation feedback. Moving
between a control's children does not retrigger hover; leaving and entering
does. Touch does not trigger hover, disabled/inert controls remain silent, and
keyboard/controller button activation shares the click effect. Web Audio
requires a user gesture: hover before unlock is dropped, never queued. The
first click waits for loading/unlock without delaying its menu action. Menu
effects remain available while gameplay is paused; hidden tabs suspend audio.

## Footsteps

`source/Footsteps.wav` is preserved unchanged (stereo, 48 kHz, 24-bit PCM;
SHA-256 `a6bb50efaea4bb166b65cd28d8a9a696511d638dbc50b6340a7cd0c7f5141de4`).
Its two separate impacts are extracted into 48 kHz, 16-bit stereo playback
files, with silent gaps removed, a 1 ms edge fade in and 5 ms fade out, and
the same -20 dBFS active RMS target used for UI effects. Each extraction uses
a constant gain and retains the original attack and stereo balance.

| Playback asset | Source interval | Duration | Applied gain | Output sample peak |
| --- | --- | --- | --- | --- |
| `player/footstep-1.wav` | 0.158–0.250 s | 92 ms | +8.726 dB | -7.705 dBFS |
| `player/footstep-2.wav` | 0.588–0.690 s | 102 ms | +11.104 dB | -5.872 dBFS |

The existing engine alternates these two buffers through the `footstep` SFX
cue without a loop or random pitch changes. `player/gait.js` shares the
distance-driven phase between the model and `audio/footsteps.js`. A cue fires
when the phase crosses a multiple of pi, where the raised foot returns to
the floor and the body hop reaches its low point. At full movement speed,
this is about one step every 286 ms. Collision sliding uses only the actual
distance covered; a blocked character makes no footsteps.

The app compares distance before and after the current frame's fixed steps.
Pause, hidden-tab suspension, loading, death, completion, and reset suppress
new footsteps, with no later catch-up. Time advance/rewind does not change
the gait or trigger footsteps while stationary. The playable immunity lap
uses the same walking feedback. Existing animation, movement, collision,
and deterministic clock rules are unchanged.
