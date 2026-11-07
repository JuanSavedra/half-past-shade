import { hintNoticeWidget } from './widgets/hint-notice.js';
import { rewindCardWidget } from './widgets/rewind-card.js';

/**
 * The single list of per-stage HUD widgets, in DOM order. A widget is
 * { id, mount(container, ctx) } where mount returns { update(frame), dispose() } or null
 * when it does not apply to the stage.
 * ctx: { level, levelId, stageCopy, cameraMode, hintsPort, requestPause, announce };
 * frame: { session, hour, advancingTime, events, hints, rewindPrompt }.
 * @type {{ id: string, mount(container: HTMLElement, ctx: object): ({ update(frame: object): void, dispose(): void } | null) }[]}
 */
export const HUD_WIDGETS = [hintNoticeWidget, rewindCardWidget];
