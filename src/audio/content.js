import hoverUrl from '../assets/audio/ui/select-hover.wav?url';
import selectUrl from '../assets/audio/ui/select-click.wav?url';
import footstepOneUrl from '../assets/audio/player/footstep-1.wav?url';
import footstepTwoUrl from '../assets/audio/player/footstep-2.wav?url';
import nextLevelUrl from '../assets/audio/progression/next-level.wav?url';
import gameMusicUrl from '../assets/audio/music/game-loop.wav?url';
import clockBaseUrl from '../assets/audio/clock/clock-base.wav?url';
import clockFutureUrl from '../assets/audio/clock/clock-future.wav?url';
import clockPastUrl from '../assets/audio/clock/clock-past.wav?url';
import errorUrl from '../assets/audio/clock/error.wav?url';
import lightSwitchUrl from '../assets/audio/lamps/light-switch.wav?url';
import disappearUrl from '../assets/audio/player/disappear.wav?url';
import appearUrl from '../assets/audio/player/appear.wav?url';
import gateOpenUrl from '../assets/audio/mechanisms/gate-open.wav?url';
import morningUrl from '../assets/audio/ambience/morning.wav?url';
import nightUrl from '../assets/audio/ambience/night.wav?url';

/** Only user-approved content is registered; all other cues remain silent. */
export function loadAudioContent(audio) {
  audio.setMusic('gameMusic');
  // Music loads independently so its larger file never delays the first UI click.
  void audio.loadBuffers('gameMusic', [gameMusicUrl]);
  audio.setAmbience('ambienceMorning');
  void audio.loadBuffers('ambienceMorning', [morningUrl]);
  void audio.loadBuffers('ambienceNight', [nightUrl]);
  // Continuous clock feedback follows current input once ready; never hold up UI clicks.
  void audio.loadBuffers('clockBase', [clockBaseUrl]);
  void audio.loadBuffers('clockFuture', [clockFutureUrl]);
  void audio.loadBuffers('clockPast', [clockPastUrl]);
  return Promise.all([
    audio.loadBuffers('uiHover', [hoverUrl]),
    audio.loadBuffers('uiSelect', [selectUrl]),
    audio.loadBuffers('footstep', [footstepOneUrl, footstepTwoUrl]),
    audio.loadBuffers('victory', [nextLevelUrl]),
    audio.loadBuffers('timeLock', [errorUrl]),
    audio.loadBuffers('lampOn', [lightSwitchUrl]),
    audio.loadBuffers('lampOff', [lightSwitchUrl]),
    audio.loadBuffers('crumble', [disappearUrl]),
    audio.loadBuffers('respawn', [appearUrl]),
    audio.loadBuffers('gateMove', [gateOpenUrl]),
  ]);
}
