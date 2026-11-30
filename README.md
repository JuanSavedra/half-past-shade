# Half Past Shade

**A cozy time-bending puzzle game about a little shadow that can never step into the light.**
Made for [GitHub Game Off 2026](https://itch.io/jam/game-off-2026), theme **SHIFT**.

![Node.js 24](https://img.shields.io/badge/node-24_LTS-339933?logo=node.js&logoColor=white)
![Three.js](https://img.shields.io/badge/three.js-0.187-000000?logo=three.js&logoColor=white)
![Vite](https://img.shields.io/badge/vite-8-646CFF?logo=vite&logoColor=white)
![Languages](https://img.shields.io/badge/languages-en--US_%7C_pt--BR_%7C_es-8b2f3c)

![The Service Courtyard: the shadow waits in a sheltered porch of a floating castle yard while a round tower casts a long morning shadow, with the forest island behind](docs/images/hero.webp)

## About

A little shadow lives in a dark, cool cave. It survives only in shade: a single step into sunlight, moonlight, or a lit lamp crumbles it away. An old cave drawing tells of a shadow hugged by the sun that never had to run from the light again, and far above, on top of a castle spread across a staircase of floating islands, a friendly little sun is waving.

You cannot hide from the light, but you can **shift it**. Turn the clock forward or back and the sun (and later the moon) swings across the sky, dragging every shadow with it. Walls, towers, awnings, portcullises, window shutters, and windmills all answer to the same clock. Find the hour that builds a safe path, walk it, and climb twenty stages from the forest floor to the summit for a reunion with the sun.

## Screenshots

| Forest prologue | Clockwork castle |
| :---: | :---: |
| ![Leaving the Cave: a floating forest island with the shadow sheltered under the cave arch beside a sunlit trail](docs/images/forest.webp) | ![The Court of Two Hours: a striped awning and walled rooms on a castle island, with earlier stages floating behind](docs/images/awnings.webp) |
| _Leaving the Cave: find the shade under the trees_ | _The Court of Two Hours: awnings and gates keep their own hours_ |
| ![The Lamplit Court at night: a lit lamp throws a warm pool with a cut-out shadow beside the creature, under streaks of moonlight](docs/images/lamps.webp) | ![The Upper Service Rooms: a windmill turns over the void beside a castle walkway with a striped awning](docs/images/windmill.webp) |
| _The Lamplit Court: moonlight kills too, and lamps can be switched off_ | _The Upper Service Rooms: the windmill's sails sweep shade with the clock_ |
| ![The Climb: the castle map with numbered stage markers on its terraces and the selected stage's details](docs/images/castle-map.webp) | ![The title screen: Half Past Shade with Play, Castle map, Options, Profiles, and Credits over the menu artwork](docs/images/title.webp) |
| _The Climb: replay any cleared stage_ | _Title screen_ |

## How to play

Each stage has a time window. Move the shadow from its sheltered start to the exit without its center ever touching light. Movement and time are independent, so you can walk while the clock runs. The clock never wraps: it stops at both ends of the stage's window, and **R** puts everything back at the start.

| Action                                  | Keyboard            | Controller (standard mapping) |
| --------------------------------------- | ------------------- | ----------------------------- |
| Move                                    | WASD / arrow keys   | Left stick / D-pad            |
| Advance time (hold)                     | Left Shift          | RT / RB                       |
| Rewind time (hold)                      | Right Shift         | LT / LB                       |
| Toggle the nearest lamp (clock still)   | E                   | South (A / Cross)             |
| Restart the stage                       | R                   | Back / Select                 |
| Pause                                   | Esc / P             | Start                         |
| Hint                                    | H                   | North (Y / Triangle)          |

Every action can be remapped in **Options > Controls** (two slots per device), and time input can switch from Hold to Toggle.

## Features

- **Twenty handcrafted stages** in two chapters: from the forest cave through the daylight castle, then a day-and-night ascent to the summit.
- **One clock drives everything.** The sun, moon, lamps, and every mechanism are pure functions of the hour, so rewinding restores the exact same world.
- **Exact shadows.** Safety is computed from analytical shadow geometry, never from the GPU, so what you see is what keeps you alive.
- **Day and night.** From Chapter 2, moonlight is just as lethal as sunlight, the shadows flip at dusk and dawn, and lamps can be switched off to open a path.
- **Clockwork castle.** Portcullises, retractable awnings, window shutters, and windmills, each moving on its own schedule.
- **A story in pictures.** Illustrated opening, Chapter 1 interlude, and ending pages, with a reunion at the summit.
- **Gentle help.** Progressive hints after repeated deaths, never revealed automatically.
- **Three save profiles**, a castle map to replay any cleared stage, and automatic local saves.
- **English, Brazilian Portuguese, and Spanish**, keyboard and controller support, an optional CRT filter, high-contrast shadows, and reduced-motion support.
- **Low-poly, PS1-inspired castle** modeled entirely in code, with music and sound effects from Freesound.

## Quick start

Requires **Node.js 24 LTS** (see `.nvmrc`).

```sh
npm ci          # install the pinned dependencies
npm run dev     # start the dev server (usually http://localhost:5173)
```

| Command           | What it does                                                         |
| ----------------- | -------------------------------------------------------------------- |
| `npm run dev`     | Vite dev server with level hot reload and the F1 debug overlay       |
| `npm run build`   | Production build into `dist/` with relative paths for itch.io HTML5  |
| `npm run preview` | Serve the production build locally                                   |
| `npm test`        | Run the Vitest suite (mechanics, levels, flow, saves, input)         |
| `npm run check`   | Lint, format check, type check, tests, and build: run before merging |
| `npm run bench`   | Simulation benchmarks (not part of `npm test`)                       |

In development, `?preview=<stage-id>&hour=13:30` opens a stage at a chosen hour. See [Development](docs/development.md) and [Level authoring](docs/level-authoring.md) for more.

## Tech stack

- **JavaScript (ES modules)** with JSDoc types checked by TypeScript (`// @ts-check`)
- **[Three.js](https://threejs.org/)** for rendering; no game engine and no physics library
- **[Vite](https://vite.dev/)** for development and builds, **[Vitest](https://vitest.dev/)** for tests
- **Web Audio** for music and sound; **localStorage** for saves

Gameplay is simulated by pure, renderer-independent modules at a fixed 60 Hz step; Three.js only presents the state the simulation computes.

## Project structure

```text
levels/           Stage files (levels/NN-id.json) and the campaign order (campaign.json)
src/
  app/            Screen flow, stage lifecycle, settings, pause, fixed-step loop
  game/           Session rules: movement, death, exposure, hints, progress, ending
  shadow/         Analytical shadow geometry and light-safety queries (no Three.js)
  time/           Sun and moon curves driven by the clock
  level/          Level validation, compilation, structure kit, registry
  mechanisms/     Clock-driven gates, awnings, shutters, windmills, and more
  world/          Three.js scene: castle, forest, islands, camera
  ui/             HUD, menus, castle map, story pages, copy and translations
  input/          Keyboard and controller actions, bindings, remapping
  audio/          Web Audio engine, cues, and mix
  save/           Versioned local save with migrations and backups
  config/         Tunable constants, one domain file per area
tests/            Vitest suites, including one file per official stage
docs/             Technical documentation
```

## Documentation

The technical notes live in [`docs/`](docs/README.md):

- [Stages](docs/stages.md): every stage's layout, time window, mechanisms, and solution
- [Gameplay and mechanics](docs/gameplay.md): time, light, shadows, lamps, death, controls, and the F1 overlay
- [Interface](docs/ui.md): menus, options, hints, castle map, profiles, CRT, and accessibility
- [Audio](docs/audio.md): approved content, cues, and the mix
- [Architecture](docs/architecture.md): source tree, config domains, app flow, saves, and rendering
- [Level authoring](docs/level-authoring.md): level schema, structure kit, mechanisms, and hot reload
- [Testing](docs/testing.md) and [Performance](docs/performance.md)
- [Development](docs/development.md): scripts, distribution, and agent skills

[AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md) contain the project's binding development instructions.

## Credits

**Jogo feito por**

Juan Savedra<br>
Vitor Savedra

_Um jogo para: Game Off 2026_

### Music and sound

All audio comes from [Freesound](https://freesound.org/):

| Sound                    | Creator          | Use           |
| ------------------------ | ---------------- | ------------- |
| [Game Loop Music](https://freesound.org/people/FoolBoyMedia/sounds/264295/) | FoolBoyMedia | Music |
| [Next Level](https://freesound.org/people/yetiancai_audio/sounds/875915/) | yetiancai_audio | Sound effect |
| [Clock Main Loop Speed Up](https://freesound.org/people/Rollo145/sounds/256479/) | Rollo145 | Sound effect |
| [Clock Tick (Future)](https://freesound.org/people/Beetlemuse/sounds/539818/) | Beetlemuse | Sound effect |
| [Clock Tick (Past)](https://freesound.org/people/Beetlemuse/sounds/539828/) | Beetlemuse | Sound effect |
| [Error Sound](https://freesound.org/people/distillerystudio/sounds/327738/) | distillerystudio | Sound effect |
| [Hint Sound](https://freesound.org/people/packsmithy/sounds/873642/) | packsmithy | Sound effect |
| [Footsteps](https://freesound.org/people/darcyadam/sounds/651463/) | darcyadam | Sound effect |
| [Light Switch](https://freesound.org/people/ChrisTutorials/sounds/440499/) | ChrisTutorials | Sound effect |
| [Appear](https://freesound.org/people/Negraovictor/sounds/394357/) | Negraovictor | Sound effect |
| [Disappear](https://freesound.org/people/Qvantor/sounds/878252/) | Qvantor | Sound effect |
| [Ambience Morning](https://freesound.org/people/Alcappuccino/sounds/416205/) | Alcappuccino | Ambience |
| [Ambience Night](https://freesound.org/people/raoul_slayer/sounds/101345/) | raoul_slayer | Ambience |
