// @ts-check
// Screen flow, pause, and transitions. Data only; no imports.
export const FLOW = {
  pauseResumeGuardSeconds: 0.2, // ignore late Escape after fullscreenchange opens the pause menu
  transitionSeconds: 0.6, // minimum curtain time; playing also waits for the stage to be ready; >= curtainCloseSeconds
  reunionSeconds: 10, // non-interactive reunion beat after the final stage
  summitDepartureSeconds: 4.8, // the pair's shared jump after the final illustrated page
  immunityLapSeconds: 90, // safety net only; the lap normally ends with the stage's completed event
  curtainCloseSeconds: 0.25, // the stage is swapped only once the curtain fully covers the screen
  curtainOpenSeconds: 0.3,
  stageCardFadeSeconds: 0.4,
  // Illustrated opening story shown once to a new profile before Stage 1 loads; text in COPY.story.opening.
  openingPages: { pages: 5, charactersPerSecond: 40 },
  // Illustrated pages after the Chapter 1 finale; the page text lives in COPY.story.
  chapterInterlude: { stageId: 'clockwork-keep', pages: 5 },
  // Illustrated pages between the reunion and the shared summit jump; text in COPY.story.ending.
  endingPages: { pages: 4 },
};
// Skipping the reunion depends on FlowContext.canSkipReunion, and quitting to the title never asks for
// confirmation, so there are no flags for either here.
