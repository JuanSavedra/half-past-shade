// Legacy per-scene HUD overrides; stages move to stages/<stageId>.js.
export const SCENES_COPY = {
  'first-shade': {
    subtitle: 'The First Shade',
    chapter: 'ISLAND I · THE BEGINNING',
    reset: 'Reset island',
    area: 'Turn the shadow. Reach the banner across the island.',
    canvas:
      'A floating grass island with one central tree and a fallen banner. Stay in shadow and touch the banner to reach the forest island. Use WASD or arrow keys to move. Hold right Shift to rewind time or left Shift to advance it, including while moving. The camera is fixed.',
  },
  'forest-entrance': {
    subtitle: 'Forest Entrance',
    chapter: 'ISLAND II · THE PATH TO THE CASTLE',
    reset: 'Return to cave',
    area: 'Stay in shadow. Your first island is below.',
    canvas:
      'A low-poly clearing with one central tree. Leave the cave and follow the shade toward the castle gateway. Use WASD or arrow keys to move. Hold right Shift to rewind time or left Shift to advance it, including while moving. The camera is fixed.',
  },
  gatehouse: {
    subtitle: 'The Gatehouse',
    chapter: 'ISLAND III · THE LOWER CASTLE',
    reset: 'Return to niche',
    area: 'Stay in shadow. Pass the portcullis while it is raised.',
    canvas:
      'A low-poly castle courtyard before a gatehouse with a timed portcullis. Leave the niche, wait in the shade, and pass the gate while it is raised. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.',
  },
  'covered-walk': {
    subtitle: 'Covered Walk',
    chapter: 'ISLAND III · THE LOWER CASTLE',
    reset: 'Return to chapel',
    area: 'Stay in shadow. Follow the roofs and awnings to the hatch.',
    canvas:
      'A low-poly castle walk with market roofs and striped awnings that unroll at set hours. Leave the chapel and follow the shade to the hatch. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.',
  },
  'kitchen-garden': {
    subtitle: 'Kitchen Garden',
    chapter: 'ISLAND IV · THE INNER GARDENS',
    reset: 'Return to shed',
    area: 'Stay in shadow. After sunset, the moon is just as deadly as the sun.',
    canvas:
      "A low-poly castle kitchen garden with two dovecotes and a windmill whose sails turn with the hours. Leave the tool shed on the dovecote shadows, outlast the sunset, and follow a sail's moonlit shadow to the cellar hatch. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.",
  },
  'noon-terrace': {
    subtitle: 'The Noon Terrace',
    chapter: 'ISLAND IV · THE INNER GARDENS',
    reset: 'Return to hut',
    area: 'Stay in shadow. Morning and afternoon shade fall on opposite sides.',
    canvas:
      'A low-poly castle terrace split by a long wall, with a cloister in the middle. Take the shaded lane, wait in the cloister, and take the other lane to the exit. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.',
  },
  'sundial-court': {
    subtitle: 'The Sundial Court',
    chapter: 'ISLAND IV · THE INNER GARDENS',
    reset: 'Return to alcove',
    area: "Stay in shadow. Cross on the clock hand's shadow when it points your way.",
    canvas:
      "A low-poly castle court with a clock tower whose giant hour hand casts a turning bridge of shade between two alcoves. Leave the west alcove on the hand's shadow, wait in the nook at the foot of the tower, and cross again to the east alcove. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.",
  },
  battlements: {
    subtitle: 'The Battlements',
    chapter: 'ISLAND V · THE RAMPARTS',
    reset: 'Return to tower room',
    area: 'Stay in shadow. At dusk the moon rises and the shade switches sides.',
    canvas:
      "A low-poly castle wall walk between two chasms, with a crenellated parapet, a roofed bastion, and two turrets on rocky islands. Cross the west gap on the sunset turret's shadow, wait in the bastion through dusk, and cross the east gap on the moonrise turret's shadow to the south tower room. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.",
  },
  'lamplit-bridge': {
    subtitle: 'Lamplit Bridge',
    chapter: 'ISLAND V · THE RAMPARTS',
    reset: 'Return to tower room',
    area: 'Stay in shadow. Lamps burn too: put one out beside its post, but turning back time relights it.',
    canvas:
      "A low-poly night bridge between two chasms, with a tall screen wall, two turrets on the far side, and two lamps beside taller pillars. Put out the east lamp, cross the east gap on the east turret's moon shadow, turn time back beside the west lamp, put it out, and cross the west gap to the west tower room. Use WASD or arrow keys to move, hold right Shift to rewind time, hold left Shift to advance it, and press E beside a lamp post with time still to toggle it. The camera is fixed.",
  },
  'tower-interior': {
    subtitle: 'Tower Interior',
    chapter: 'ISLAND VI · THE GREAT TOWER',
    reset: 'Return to landing',
    area: 'Stay in shadow. A window is only dangerous while its light is on its side.',
    canvas:
      "A low-poly tower hall split by a long wall, with a narrow bay whose east and south windows have night shutters. Cross the hall in the late afternoon gap, wait at the bay's doorway through sunset and moonrise, and enter the bay while its shutters are closed to reach the trapdoor. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.",
  },
  'summit-approach': {
    subtitle: 'Summit Approach',
    chapter: 'ISLAND VII · THE SUMMIT',
    reset: 'Return to lodge',
    area: 'Stay in shadow. The lamp, the gate, and the sunrise each want a different hour.',
    canvas:
      "A low-poly castle approach at night, split by a rampart whose only passage is a gate tower with a timed portcullis. Put out the courtyard lamp from behind its pier, wait in the gate tower until the portcullis rises, shelter in the niche through moonset, and run along the keep's sunrise shadow to the summit stair. Use WASD or arrow keys to move, hold right Shift to rewind time, hold left Shift to advance it, and press E beside a lamp post with time still to toggle it. The camera is fixed.",
  },
  summit: {
    subtitle: 'The Summit',
    chapter: 'ISLAND VII · THE SUMMIT',
    reset: 'Return to hut',
    area: 'Stay in shadow. The little sun is waiting past the bell tower.',
    canvas:
      "A low-poly castle summit at the end of the night, with a roofed hut, a tall bell tower, and a long east parapet. Wait in the hut through moonset, advance to just after sunrise, and follow the bell tower's long shadow and the parapet's shadow to the little sun. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.",
  },
  'lower-courtyard': {
    subtitle: 'Lower Courtyard',
    chapter: 'ISLAND III · THE LOWER CASTLE',
    reset: 'Return to cloister',
    area: 'Stay in shadow. Reach the hatch at the foot of the arches.',
    canvas:
      'A low-poly castle courtyard with stone arcades and a tall garden obelisk. Leave the cloister and follow the shade to the hatch. Use WASD or arrow keys to move. Hold right Shift to rewind time or left Shift to advance it, including while moving. The camera is fixed.',
  },
  arcade: {
    subtitle: 'The Arcade',
    chapter: 'ISLAND III · THE LOWER CASTLE',
    reset: 'Return to porch',
    area: 'Stay in shadow. Reach the north room past the arches.',
    canvas:
      'A low-poly castle courtyard beside a tall arcade wall with low and tall arches. Leave the south porch and reach the north room in the shade. Use WASD or arrow keys to move, hold right Shift to rewind time, and hold left Shift to advance it, including while moving. The camera is fixed.',
  },
};
