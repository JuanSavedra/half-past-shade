# Audio content

Only the two UI effects supplied by the user are currently approved. Music,
ambience, and gameplay effects remain unregistered.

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
