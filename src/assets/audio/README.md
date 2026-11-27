# Audio content

The two UI effects, Footsteps.wav, Next Level.wav, and Game Loop.wav supplied by
the user are approved, along with the three clock recordings described below.
Error.wav, Light Switch.wav, Disappear.wav, Appear.wav, and Gate.wav are also approved.
Ambience Morning.wav and Ambience Night.wav are also approved. Other unapproved
gameplay effects remain unregistered.

`ui/select-click.wav` and `ui/select-hover.wav` are stereo, 44.1 kHz, 16-bit PCM
WAVs derived from `source/Select Click.wav` and `source/Select Hover.wav`.
The source files are preserved unchanged for future mastering.

Both playback files have an active RMS level of -20 dBFS, measured across 10 ms
blocks above -50 dBFS. A constant gain preserves their dynamics, timing, and
stereo balance. There is no compression, trimming, looping, or clipping. Use
this same measurement for future short UI effects, keep peaks below -1 dBFS,
and review perceived loudness alongside these references. Runtime category
trims establish the mix hierarchy described below.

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
effects remain available while gameplay is paused; hidden tabs mute SFX while
the global music keeps playing.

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
the gait or trigger footsteps while stationary. Existing animation, movement, collision,
and deterministic clock rules are unchanged.

## Stage completion

`progression/next-level.wav` is the full 1.350 s Next Level.wav recording,
preserved as mono, 44.1 kHz, 16-bit PCM. A constant -3.475 dB gain matches
the existing -20 dBFS active RMS target (10 ms blocks above -50 dBFS), with
a -6.573 dBFS sample peak. No trimming, looping, or compression is applied.
The unchanged original is preserved in `source/Next Level.wav` with SHA-256
`790aab666a38c2b0fe05bf90263d7e6c125ccfe2d04a10d90dc65969a5f8ead2`.

The existing `victory` SFX cue plays on the session's `completed` event,
when the Stage cleared celebration appears, including The Summit's final
completion. It does not replay while waiting for Continue, on confirmation,
or when the next stage loads. Saving, the frozen celebration, the curtain,
and the final reunion retain their existing sequence and timing. The cue
uses the existing SFX/master volume settings and victory duck metadata.

## Global music

`music/game-loop.wav` is a 64.000 s stereo, 44.1 kHz, 16-bit PCM loop prepared
from Game Loop.wav. The source's final 4.151 s reverb tail is folded over the
opening, with a cosine taper on the tail, instead of leaving that quiet tail
between repetitions. The preparation preserves playback speed and stereo
balance. The loop is normalized to the same -20 dBFS active RMS reference
(10 ms blocks above -50 dBFS), with +13.280 dB gain and a -4.837 dBFS peak.
Music uses a -9 dB bus trim and its saved Music slider setting,
so the background mix leaves room for effects. Master still defaults to 5%.

The unchanged 68.151 s original is preserved in `source/Game Loop.wav` with
SHA-256 `9f0c0fa1949c079ae9efc95aab7495bee0ca368c3dad45230f6a265a346ab70d`.

The persistent `gameMusic` cue starts after both gesture unlock and decoding,
in either order. Music loads independently of UI audio readiness. One native
Web Audio looping source remains alive across title, menus, gameplay, pause,
restarts, victory, stage loading, reunion, shared summit jump, credits, and hidden
tabs. SFX loop cleanup cannot stop this music voice. Hidden tabs mute/drop
effects and release ducking while music keeps its playback position. Muting
Music or Master also leaves the source running, so restoring volume resumes
audibility at the current position. Only app disposal/HMR closes the source.
The browser or operating system may still suspend audio outside app control.

## Layered clock

All three unchanged originals are preserved under `source/`. The playback
assets use stereo, 44.1 kHz, 16-bit PCM, with 5 ms edge fades and repeated
sections extracted to avoid loading the originals' two-minute recordings.
The source spelling `Clock (Paste).wav` is preserved; its cue is `clockPast`.

| Playback asset | Source | Source interval | Applied gain | Output sample peak |
| --- | --- | --- | --- | --- |
| `clock/clock-base.wav` | Clock Loop Speed Up.wav | 2–10 s | +1.735 dB | -1.000 dBFS |
| `clock/clock-future.wav` | Clock (Future).wav | 12–24 s | +6.290 dB | -10.694 dBFS |
| `clock/clock-past.wav` | Clock (Paste).wav | 12–24 s | +9.514 dB | -3.716 dBFS |

All three share a -26.394 dBFS active RMS target, measured in 10 ms blocks
above -50 dBFS. This lower reference preserves the base recording's sharp
transients without clipping or compression. The base has a -4 dB cue trim,
while Future/Past use -8 dB, bringing the base forward by 2 dB and lowering
each overlay by 2 dB relative to the initial mix. The two-voice mix retains
headroom and stays below short UI accents. The
usual SFX/Master controls and 5% default master volume still apply.

Source SHA-256 hashes:

- Base: `bd9e9caf0be152043c03d7e9d0762b87379f3319c58e349a7d68d61401543072`
- Future: `94d11f827cf6a9a67fdbb1aab480abf87e8b8b100f55f26f09d9ca7b11933206`
- Past: `ddca6d6e45c9ffd79f7260682c377a61539853491bb361ce8d321d07a9909442`

The base and exactly one directional layer loop together while the resolved
clock direction is active. Both voices share a scheduled start. Only the
base accelerates: playback rate rises linearly from 1.5x to 4x over 2.5 s,
then stays at 4x. Each new activation or direction switch restarts this audio
ramp. Each overlay plays at 0.9x its original speed (10% slower), with no
acceleration ramp. These settings live in
`AUDIO.clock`; they never change the simulation's fixed 1 hour/second rate.

On stop or direction switch, outgoing clock voices fade to zero over 10 ms
before an incoming pair starts, so Future and Past never sound together.
Pause, hidden tabs, input clearing, death, reset, completion, stage loading,
and a blocked time bound stop the clock mix. Turning back from a bound is
available immediately. Missing buffers never play a partial pair, and clock
loading does not delay UI clicks. Global music remains uninterrupted.

Time inputs now use first-held ownership across keyboard, controller, and
remapped controls in both Hold and Toggle modes. The opposite action is
ignored until its own release and fresh press; releasing the winning key
cannot activate a still-held losing key. A simultaneous neutral press with
no owner is blocked until release. Toggle still retains its latched direction
after release and allows a fresh opposite tap once the held owner is released.

## Time limits and lamp switches

`clock/error.wav` uses the complete mono, 48 kHz, 16-bit Error.wav recording
(0.991125 s). Constant -1.312 dB gain matches the -20 dBFS active RMS reference
(10 ms blocks above -50 dBFS), with a -1.313 dBFS sample peak. The unchanged
original is preserved in `source/Error.wav` with SHA-256
`7ac7470240aee7d4a5cf676987352a2dc2c0c0d34e7b68eb8420cd32da4119b3`.

The existing `timeLock` SFX cue plays this sound on `timeLimitReached` at
either stage time bound. The session emits it once when pushing into a bound,
not on every held frame; releasing/retrying or turning away and returning
rearms the event. Cue gain (-9 dB) and retrigger protection (0.4 s)
remain active. The layered clock mix stays silent while blocked.

`lamps/light-switch.wav` preserves the full mono, 44.1 kHz recording (0.360998 s),
converted from unsigned 8-bit PCM to 16-bit PCM. Constant +0.238 dB gain places
the sharp peak at -1 dBFS without compression or clipping; the resulting
active RMS is -22.869 dBFS. The usual -20 dBFS target is peak-limited for this
transient rather than flattening its attack. The unchanged original lives
in `source/Light Switch.wav` with SHA-256
`bc8ad8a53f9feaefc9ed3237628fba368c7868d7b32d59f7786f8c61c769ee09`.

Both `lampOn` and `lampOff` use this same one-shot asset on the existing
`lampToggled` event, using -18 dB cue gain and a 0.1 s retrigger limit.
An unsuccessful interaction (out of reach, while moving time, or outside
active gameplay) produces no switch sound. Holding Interact does not repeat
the action. Rewinding over a prior toggle or resetting a stage does not
synthesize a new manual-interaction event. All sounds use the existing
SFX/Master controls, with the 5% default master volume retained.

## Death and respawn

`player/disappear.wav` and `player/appear.wav` are stereo 16-bit PCM playback
copies of the supplied recordings, normalized with constant gain to -20 dBFS
active RMS (10 ms blocks above -50 dBFS). Their complete timing and stereo
balance are retained, without compression, looping, or clipping. The original
24-bit sources are preserved unchanged under `source/`.

| Asset | Sample rate | Duration | Applied gain | Output sample peak |
| --- | --- | --- | --- | --- |
| `player/disappear.wav` | 48 kHz | 0.497292 s | +0.587 dB | -6.863 dBFS |
| `player/appear.wav` | 44.1 kHz | 1.744376 s | +1.327 dB | -5.619 dBFS |

Source SHA-256 hashes:

- Disappear: `2eadfd5ac980e5f8a9794d670fefdce754851ce9f140ec414b9ba809b420caaf`
- Appear: `82fce5582385551a8278979cad8ec60f115a7f4e3b6e0e783ebb361aa3895189`

The `crumble` cue plays Disappear once on `died`; the `respawn` cue plays
Appear only on `reset` with `cause: 'death'`. Manual R/pause Restart, stage
entry, and ordinary menu changes do not play Appear. Existing cue trims,
ducking, SFX/Master settings, and the 5% default master volume are retained.

`DEATH.durationSeconds` is now 2 seconds of active simulation, with movement
and the clock frozen until the automatic reset. The original fragment path
is stretched across that full duration using `CRUMBLE_FX.trajectorySeconds`,
so fragments continue animating instead of simply waiting for a longer
timer or flying farther away. Pause freezes the timer and fragment pose;
resuming does not replay Disappear. The automatic reset restores the start
and the stage's starting time, then triggers Appear once. Manual restart
remains immediate. The existing global music stays continuous.

## Gate opening

`mechanisms/gate-open.wav` retains the complete Gate.wav recording as stereo,
48 kHz, 16-bit PCM (2.877125 s), converted from 32-bit float. Constant +6.857 dB
gain matches the -20 dBFS active RMS reference (10 ms blocks above -50 dBFS),
with a -1.486 dBFS sample peak and no compression, looping, or clipping. The
unchanged original is preserved in `source/Gate.wav` with SHA-256
`9dce0b5f5284ba7b1c990981de4db6a488cc3b9ebad18784f7d5c75c72bf2880`.

The existing `gateMove` SFX cue plays once for a `mechanismChanged` event
whose gate changes from `previous.open === false` to `state.open === true`.
This works whether advancing or rewinding opens the portcullis. Closing,
cosmetic bar-lift changes, a stationary open gate, and stage initialization
do not trigger this sound. The -21 dB cue gain, 0.3 s retrigger protection,
per-frame deduplication, SFX/Master settings, and the 5% default master remain
active. Other mechanisms keep their separate unregistered cue. No gate
schedule, collision, push, shadow, or visual timing changes are introduced.

## Day and night ambience

`ambience/morning.wav` and `ambience/night.wav` are each exactly 30 seconds of
stereo, 48 kHz, 16-bit PCM, extracted from 5–35 s of the supplied recordings.
Each has a 1-second sine fade at the start and end, reaching zero at both
loop endpoints. The fade is baked into the asset, so native looping has no
abrupt sample discontinuity and requires no JavaScript restart timer.

Both use a shared -25.059 dBFS active RMS reference (10 ms blocks above
-50 dBFS). The reference preserves the morning recording's sharp bird calls
below a -1 dBFS peak without compression; night is leveled to match.

| Asset | Original format | Source duration | Applied gain | Output sample peak |
| --- | --- | --- | --- | --- |
| Morning | 48 kHz, stereo, 24-bit PCM | 211.040 s | +2.056 dB | -1.000 dBFS |
| Night | 48 kHz, stereo, 16-bit PCM | 175.976 s | +14.041 dB | -11.397 dBFS |

Unchanged originals remain in `source/Ambience Morning.wav` and
`source/Ambience Night.wav`, with SHA-256 hashes:

- Morning: `0db4bbaf76ef71d13e5a702e2385131c0df77414b52e2ec60ceed4637276f468`
- Night: `3fd6a5b76ae519434dad2b7870112eb5a1438dfc2a38eb5cd616b45650250934`

`audio/ambience.js` selects Morning from the actual sun's `isDaytime` value
and Night otherwise: daytime is 06:00–18:00, including unwrapped next-day
hours. The same rule applies while rewinding and in moonless stages. Menus
with the static daytime image use Morning. Pause, death, and completion keep
the current stage's ambience; hidden tabs mute/stop ambience while the global
music continues. Loading ambience never delays UI audio readiness.

The engine fades the outgoing track to zero over 0.4 s before starting the
incoming track's 0.4 s fade in. Day and night never overlap. Rapid clock
reversals cancel an incoming track that has not started yet. Unchanged
selections and ordinary gameplay SFX cleanup retain the existing ambience
source. The Ambience slider applies live without resetting saved preferences;
disposal/HMR releases both active and scheduled voices.

## Current mix hierarchy

The authored mix follows the user's order: clock layers, music, items, character
effects, then very quiet ambience. The master default remains 5%; saved player
sliders remain independent overrides. Approximate reference levels below are
before the shared master, using the default Music/SFX/Ambience sliders:

| Category | Mix setting | Reference level |
| --- | --- | --- |
| Clock | Base -4 dB, overlays -8 dB; overlays retain 0.9x speed | Base -34.4 dBFS; overlays -38.4 dBFS |
| Music | Music bus -9 dB | -41 dBFS |
| Items | Gate -21 dB; lamp switches -18 dB | About -45 dBFS |
| Character | Footsteps, death, respawn -25 dB | -49 dBFS |
| Ambience | Ambience bus -22 dB | About -55.1 dBFS |

UI feedback and victory share the item mix level; the time-limit error uses
the clock-feedback tier. Ducking is limited to -3 dB so music stays above the
item/character tiers at the default settings. This updates runtime gain only:
previous mastering assets, the clock's acceleration, gameplay timing, and the
continuous music source are preserved.

## Source attributions

The user supplied these thirteen source mappings on November 27, 2026. They
appear in both title and ending credits through `src/ui/credits-audio.js`.
Sound labels remain in English; the section heading and Music, Sound effects,
and Ambience subtitles follow the UI language. The centered groups appear
before the final Game Off dedication inside the panel's manual scroll region.
`Clock Tick (Past)` corrects the supplied label `Clock Tick (Paste)` without
renaming the preserved source file. Adding the Hint Sound attribution does
not register or change any playback cue.

The following license metadata was checked on the linked Freesound pages on
November 27, 2026. Unavailable pages are marked explicitly rather than guessed.
Existing edits, extracts, mastering, and playback-rate changes remain documented
in the asset sections above.

| In-game credit | Creator | Source | Published license |
| --- | --- | --- | --- |
| Next Level | yetiancai_audio | [Freesound 875915](https://freesound.org/people/yetiancai_audio/sounds/875915/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Game Loop Music | FoolBoyMedia | [Freesound 264295](https://freesound.org/people/FoolBoyMedia/sounds/264295/) | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| Clock Main Loop Speed Up | Rollo145 | [Freesound 256479](https://freesound.org/people/Rollo145/sounds/256479/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Clock Tick (Future) | Beetlemuse | [Freesound 539818](https://freesound.org/people/Beetlemuse/sounds/539818/) | Not verified (source page unavailable) |
| Clock Tick (Past) | Beetlemuse | [Freesound 539828](https://freesound.org/people/Beetlemuse/sounds/539828/) | Not verified (source page unavailable) |
| Error Sound | distillerystudio | [Freesound 327738](https://freesound.org/people/distillerystudio/sounds/327738/) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Hint Sound | packsmithy | [Freesound 873642](https://freesound.org/people/packsmithy/sounds/873642/) | Not verified (source page unavailable) |
| Footsteps | darcyadam | [Freesound 651463](https://freesound.org/people/darcyadam/sounds/651463/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Light Switch | ChrisTutorials | [Freesound 440499](https://freesound.org/people/ChrisTutorials/sounds/440499/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Appear | Negraovictor | [Freesound 394357](https://freesound.org/people/Negraovictor/sounds/394357/) | Not verified (source page unavailable) |
| Disappear | Qvantor | [Freesound 878252](https://freesound.org/people/Qvantor/sounds/878252/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Ambience Morning | Alcappuccino | [Freesound 416205](https://freesound.org/people/Alcappuccino/sounds/416205/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Ambience Night | raoul_slayer | [Freesound 101345](https://freesound.org/people/raoul_slayer/sounds/101345/) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
