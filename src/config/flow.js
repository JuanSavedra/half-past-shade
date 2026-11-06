// @ts-check
// Screen flow, pause, and transitions. Data only; no imports.
export const FLOW = {
  victorySeconds: 1.5, // victory card shown before the automatic advance
  transitionSeconds: 0.6, // minimum curtain time; playing also waits for the stage to be ready
  reunionSeconds: 10, // non-interactive reunion beat after the final stage
  immunityLapSeconds: 90, // safety net only; the lap normally ends with the stage's completed event
};
// Skipping the reunion depends on FlowContext.canSkipReunion, and quitting to the title never asks for
// confirmation, so there are no flags for either here.
