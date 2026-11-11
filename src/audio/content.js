import hoverUrl from '../assets/audio/ui/select-hover.wav?url';
import selectUrl from '../assets/audio/ui/select-click.wav?url';

/** Only user-approved content is registered; all other cues remain silent. */
export function loadAudioContent(audio) {
  return Promise.all([audio.loadBuffers('uiHover', [hoverUrl]), audio.loadBuffers('uiSelect', [selectUrl])]);
}
