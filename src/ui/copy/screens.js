export const SCREENS_COPY = {
  gate: {
    eyebrow: 'A little journey through light and time',
    label: 'Start the game',
    prompt: 'Click to play',
    hint: 'Keyboard and mouse',
  },
  menu: {
    label: 'Main menu',
    tagline: 'A shadow climbs toward the sun.',
    play: 'Play',
    levels: 'Castle map',
    options: 'Options',
    profiles: 'Profiles',
    credits: 'Credits',
  },
  noWebGL: 'Unable to start 3D rendering. Check that hardware acceleration is enabled in your browser.',
  levelLoadFailed: 'This stage could not be loaded. Please reload the page.',
  reload: 'Reload',
  victory: {
    heading: 'Stage cleared',
    continue: 'Continue',
    // The fixed menu confirmation key; menu keys are not remappable, so this text does not follow the bindings.
    continueHint: 'Enter',
    announce: 'Stage cleared',
  },
  transition: {
    prologue: 'Prologue', // label for campaign number 0
    stageNumber: 'Stage {n}',
  },
};
