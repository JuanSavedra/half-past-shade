// @ts-check
// Screen flow, pause, and transitions. Data only; no imports.
export const FLOW = {
  pauseResumeGuardSeconds: 0.2, // ignore late Escape after fullscreenchange opens the pause menu
  victorySeconds: 1.5, // victory card shown before the automatic advance
  transitionSeconds: 0.6, // minimum curtain time; playing also waits for the stage to be ready; >= curtainCloseSeconds
  reunionSeconds: 10, // non-interactive reunion beat after the final stage
  immunityLapSeconds: 90, // safety net only; the lap normally ends with the stage's completed event
  curtainCloseSeconds: 0.25, // the stage is swapped only once the curtain fully covers the screen
  curtainOpenSeconds: 0.3,
  stageCardSeconds: 2.2, // stage name banner over gameplay after the curtain opens
  stageCardFadeSeconds: 0.4,
};
// Skipping the reunion depends on FlowContext.canSkipReunion, and quitting to the title never asks for
// confirmation, so there are no flags for either here.
