// Single import point for player-facing text and the active device language.
// Namespaces live in src/ui/copy/ (see docs/architecture.md);
// per-stage names and hints live in src/ui/copy/stages/<stageId>.js.
import { HUD_COPY } from './copy/hud.js';
import { SCREENS_COPY } from './copy/screens.js';
import { CLOCK_COPY } from './copy/clock.js';
import { DEBUG_COPY } from './copy/debug.js';
import { HINTS_COPY } from './copy/hints.js';
import { REWIND_CARD_COPY } from './copy/rewind-card.js';
import { SAVE_COPY } from './copy/save.js';
import { ENDING_COPY } from './copy/ending.js';
import { STAGES_COPY } from './copy/stages/index.js';
import { mergeCatalog, resolveLocale } from '../i18n.js';
import ptBR from './copy/locales/pt-BR.js';
import es from './copy/locales/es.js';

const ENGLISH_COPY = {
  ...HUD_COPY,
  ...SCREENS_COPY,
  clock: CLOCK_COPY,
  debug: DEBUG_COPY,
  hints: HINTS_COPY,
  rewindCard: REWIND_CARD_COPY,
  save: SAVE_COPY,
  ending: ENDING_COPY,
  stages: STAGES_COPY,
};

const catalogs = {
  'en-US': { ...ENGLISH_COPY, locale: 'en-US' },
  'pt-BR': { ...mergeCatalog(ENGLISH_COPY, ptBR), locale: 'pt-BR' },
  es: { ...mergeCatalog(ENGLISH_COPY, es), locale: 'es' },
};

export function getCopy(locale = 'en-US') {
  return catalogs[resolveLocale(locale)];
}

// ES module live binding: long-lived readers see the current catalog without touching game state.
export let COPY = getCopy();
export function setLocale(locale) {
  COPY = getCopy(locale);
  return COPY;
}
