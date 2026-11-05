// Legacy per-scene HUD overrides; stages move to stages/<stageId>.js.
export const SCENES_COPY = {
  'first-shade': {
    subtitle: 'The First Shade',
    chapter: 'ISLAND I · THE BEGINNING',
    reset: 'Reset island',
    area: 'Turn the shadow. Reach the banner across the island.',
    canvas:
      'A floating grass island with one central tree and a fallen banner. Stay in shadow and touch the banner to reach the forest island. Use WASD or arrow keys to move. The camera is fixed.',
  },
  'forest-entrance': {
    subtitle: 'Forest Entrance',
    chapter: 'ISLAND II · THE PATH TO THE CASTLE',
    reset: 'Return to cave',
    area: 'Stay in shadow. Your first island is below.',
    canvas:
      'A low-poly clearing with one central tree. Leave the cave and follow the shade toward the castle gateway. Use WASD or arrow keys to move and hold left Shift to advance time. The camera is fixed.',
  },
};
