// Single import point for player-facing text (en-US).
// Namespaces live in src/ui/copy/ (see README.md);
// per-stage names and hints live in src/ui/copy/stages/<stageId>.js.
import { HUD_COPY } from './copy/hud.js';
import { SCREENS_COPY } from './copy/screens.js';
import { CLOCK_COPY } from './copy/clock.js';
import { SCENES_COPY } from './copy/scenes.js';
import { DEBUG_COPY } from './copy/debug.js';
import { HINTS_COPY } from './copy/hints.js';
import { REWIND_CARD_COPY } from './copy/rewind-card.js';
import { SAVE_COPY } from './copy/save.js';
import { ENDING_COPY } from './copy/ending.js';
import { STAGES_COPY } from './copy/stages/index.js';

export const COPY = {
  ...HUD_COPY,
  ...SCREENS_COPY,
  clock: CLOCK_COPY,
  scenes: SCENES_COPY,
  debug: DEBUG_COPY,
  hints: HINTS_COPY,
  rewindCard: REWIND_CARD_COPY,
  save: SAVE_COPY,
  ending: ENDING_COPY,
  stages: STAGES_COPY,
};
