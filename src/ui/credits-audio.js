// Source links and creator handles supplied by the user for the shared credits.
export const AUDIO_CREDITS = [
  { name: 'Next Level', author: 'yetiancai_audio', id: 875915 },
  { name: 'Game Loop Music', author: 'FoolBoyMedia', id: 264295 },
  { name: 'Clock Main Loop Speed Up', author: 'Rollo145', id: 256479 },
  { name: 'Clock Tick (Future)', author: 'Beetlemuse', id: 539818 },
  { name: 'Clock Tick (Past)', author: 'Beetlemuse', id: 539828 },
  { name: 'Error Sound', author: 'distillerystudio', id: 327738 },
  { name: 'Hint Sound', author: 'packsmithy', id: 873642 },
  { name: 'Footsteps', author: 'darcyadam', id: 651463 },
  { name: 'Light Switch', author: 'ChrisTutorials', id: 440499 },
  { name: 'Appear', author: 'Negraovictor', id: 394357 },
  { name: 'Disappear', author: 'Qvantor', id: 878252 },
  { name: 'Ambience Morning', author: 'Alcappuccino', id: 416205 },
  { name: 'Ambience Night', author: 'raoul_slayer', id: 101345 },
].map((sound) => ({ ...sound, url: `https://freesound.org/people/${sound.author}/sounds/${sound.id}/` }));
