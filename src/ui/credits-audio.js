// Source links and creator handles supplied by the user for the shared credits.
export const AUDIO_CREDITS = [
  { name: 'Next Level', author: 'yetiancai_audio', id: 875915, category: 'effects' },
  { name: 'Game Loop Music', author: 'FoolBoyMedia', id: 264295, category: 'music' },
  { name: 'Clock Main Loop Speed Up', author: 'Rollo145', id: 256479, category: 'effects' },
  { name: 'Clock Tick (Future)', author: 'Beetlemuse', id: 539818, category: 'effects' },
  { name: 'Clock Tick (Past)', author: 'Beetlemuse', id: 539828, category: 'effects' },
  { name: 'Error Sound', author: 'distillerystudio', id: 327738, category: 'effects' },
  { name: 'Hint Sound', author: 'packsmithy', id: 873642, category: 'effects' },
  { name: 'Footsteps', author: 'darcyadam', id: 651463, category: 'effects' },
  { name: 'Light Switch', author: 'ChrisTutorials', id: 440499, category: 'effects' },
  { name: 'Appear', author: 'Negraovictor', id: 394357, category: 'effects' },
  { name: 'Disappear', author: 'Qvantor', id: 878252, category: 'effects' },
  { name: 'Ambience Morning', author: 'Alcappuccino', id: 416205, category: 'ambience' },
  { name: 'Ambience Night', author: 'raoul_slayer', id: 101345, category: 'ambience' },
].map((sound) => ({ ...sound, url: `https://freesound.org/people/${sound.author}/sounds/${sound.id}/` }));
