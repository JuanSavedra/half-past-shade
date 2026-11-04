# Half Past Shade

A browser puzzle game about a creature that survives only in shadow. The player controls the time of day to move the sun and build paths to the exit.

The project uses **JavaScript, Three.js, Vite, and Vitest**. Requirements, planning, and design decisions live in [PRD.md](PRD.md). Development instructions live in [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md), which must remain identical. Everything in the project uses **US English (en-US)**.

## Current state

The first character test yard features a flat, checkered 120 x 120-unit floor and a low-poly 3D creature built entirely in code. Inspired by the user-provided reference, the model has a teardrop body, large eyes, arms, feet, and small droplets. It uses no images, external textures, or imported models.

The character moves at a constant speed, turns toward its movement direction, and stays within the floor boundaries. Decorative animations include a bouncy walk, breathing, and blinking. While walking, the arms rise and gently swing forward and backward in opposite phases; when movement stops, they ease back down. The small hops do not change the logical ground position and are not a jump mechanic. The orthographic camera follows the creature at approximately 38° above the ground and is **temporary**; the mouse wheel adjusts zoom.

The creature has a fixed oval contact shadow that follows its ground position with constant size, color, and opacity. The ground trail has been removed. Goo droplets still emit continuously, including while idle or holding Shift: they fly backward while walking and outward while idle, flatten on landing, and shrink away in about 0.3 seconds. Splashes have no distance cutoff. R clears them, and emission resumes at the reset position. Droplets use a fixed-size instance pool and remain in world space. Shadow and splash settings live in `src/config.js`.

The top-center clock starts at **06:00**. Holding **left Shift** immobilizes the creature and advances time at one in-game hour per second; releasing it freezes the clock immediately. The sun and moon orbit opposite each other on the dial, with the sun rising at 06:00 and the moon rising at 18:00. Time wraps from 24:00 to 00:00 and continues through repeated days. R resets the yard and clock to 06:00. Start time and clock speed are configurable in `src/config.js`.

The clock also drives the world lighting: warm dawn at 06:00, brighter daylight, warm dusk at 18:00, and a dimmer night with ambient light. Sun direction, direct and ambient light colors and intensities, and the background come from the current hour. Lighting freezes with the clock and returns to dawn on R. The daytime sun moves from east to west, peaks at 65° at noon, and stays at least 8° above the horizon during daylight for future analytical projections. `SUN` and `DAYLIGHT` in `src/config.js` hold the adjustable model and temporary lighting palette; final visual tuning remains pending. The night uses ambient light only, without choosing a moonlight or streetlight mechanic.

The yard includes four upright rectangular blocks, two canopies on four posts each, and a covered passage with two side walls and open ends. The nearby canopy is east of the starting point; the passage is south and slightly west. Positions, dimensions, and clearances live in `levels/test-yard.json`; editing it reloads the yard through Vite. These are simple prototype boxes, with configurable materials and structural thicknesses in `src/config.js`.

The creature's circle collides with blocks, posts, and side walls, and slides along their sides. It can walk under the elevated roofs and enter or leave the passage at either end. Each axis sweeps the full movement distance to avoid passing through thin walls during long frames. Roofs and passage walls fade when the creature is underneath, keeping it visible; fading affects presentation only and does not change collision. Both rendering and collision use the same generated prism data (`x`/`y` footprint, `z0`/`z1` heights).

Analytical shadows, safety queries, death, and playable puzzle levels **are not implemented yet**. The structures do not cast ground shadows yet. The oval contact shadow and splashes are cosmetic and do not define safe areas. Their presentation is independent of the world clock.

The visual direction is an original, cheerful, cozy world with extremely simple low-poly models, predominantly warm colors, and subtle PS1 and CRT effects. This prototype uses a temporary warm palette; final art, retro filters, and the final camera still await validation, as described in PRD section 9.

### Yard controls

| Action | Control |
|---|---|
| Move relative to the camera | WASD / arrow keys |
| Advance the clock while standing still | Hold left Shift |
| Immobilize without advancing time | Hold right Shift |
| Return to the center and reset time to 06:00 | R |
| Zoom the camera in / out | Mouse wheel |
| Show center, radius, and reference samples | F1, development only |

Keyboard state clears when the window loses focus or the tab is hidden, preventing stuck movement or clock advancement. The overlay shows the current time, active lighting, structure collision status, and daytime sun azimuth/elevation or the ambient-only night state. It explicitly states that analytical shadows are not implemented yet. The displayed samples are references for the future danger mechanic; no safety queries run at this stage.

## Prerequisites

- **Node.js 24 LTS**, with npm. `.nvmrc` specifies the major version.
- A browser with WebGL 2 support.

In PowerShell, replace `npm` with `npm.cmd` if the execution policy blocks `npm.ps1`. There is no need to change the execution policy.

## Install and run

Open a terminal in the **`half-past-shade`** directory:

```sh
npm ci
npm run dev
```

Open the address shown in the terminal, usually `http://localhost:5173`. Vite updates the page during development. Press `Ctrl+C` to stop the server.

Dependencies use exact versions, and `package-lock.json` records a reproducible installation. When intentionally changing a dependency, use `npm install` to update the lockfile together with `package.json`.

## Run tests

```sh
npm test
```

To watch for changes:

```sh
npm run test:watch
```

The suite in `tests/movement.test.js` protects diagonal speed, frame-rate independence, immobilization with either Shift key, stopping when keys are released, equivalent and opposing key combinations, camera-relative movement, floor boundaries, and initial-state recreation. The scripts require a nonempty suite. Tests run in Node.js, without a browser or WebGL.

The suite in `tests/clock.test.js` protects the 06:00 initial state and reset, left-Shift-only advancement, freezing on release, constant speed regardless of other keys, nonpositive frame durations, progression into night, midnight wrapping, and deterministic results across frame rates. `tests/sun.test.js` protects the pure sun model: daylight boundaries, east-to-west travel, noon elevation, the minimum daytime elevation, unit direction coordinates, azimuth offsets, and repeatability across days and queries. These rules will also support future shadow geometry.

`tests/collision.test.js` protects circle-versus-rectangle movement from all four sides, wall sliding, rounded-corner clearance, tangent movement, thin-wall sweeps, nearest-obstacle ordering, stopping while blocked, and repeated corner contact. It also checks walking through both ends of canopies and tunnels while their supports and side walls remain solid.

The models, structure layout and transparency, clock dial, lighting colors and transitions, and animations have no appearance tests; they require visual evaluation by playing. Other mechanics do not have implementations or coverage yet.

Tests are required for essential rules that must not regress: shadow geometry and queries, clock limits, determinism, collisions, death, and level completion, as each mechanic is introduced. Evaluate the need and existing coverage before adding tests. Never test appearance, rendering, layout, or animations.

Code, tests, documentation, interface text, accessibility labels, and commit messages must all use **en-US**. Conversation with the user may use **pt-BR**, as requested.

## Production build

```sh
npm run build
npm run preview
```

The build generates `dist/`. Preview serves that output locally, usually at `http://localhost:4173`, and should be started after building. It is intended for local inspection, not production hosting.

Vite uses relative paths (`base: './'`) for HTML5 distribution on itch.io. To prepare an upload, ZIP **the contents of `dist/`**, with `index.html` at the ZIP root. Publishing is not automatic.

Open the project through the development server or preview; opening `index.html` directly in a file explorer does not replace these commands.

## Structure

```text
half-past-shade/
  AGENTS.md           # Development context and rules
  CLAUDE.md           # Identical to AGENTS.md
  PRD.md              # Requirements and decision log
  README.md           # Setup and usage
  package.json        # Commands and exact dependencies
  package-lock.json   # Reproducible installation
  vite.config.js      # Relative paths for the HTML5 build
  index.html          # Entry page
  levels/test-yard.json # Prototype structure positions and dimensions
  src/
    main.js           # Bootstrap, camera, renderer, and animation loop
    config.js         # Yard, movement, and presentation parameters
    input/keyboard.js # Keyboard input and focus-loss cleanup
    time/clock.js     # Pure player-controlled 24-hour clock
    time/sun.js       # Pure clock-driven sun direction and elevation
    player/
      movement.js     # Pure state and movement, without Three.js or DOM
      collision.js    # Pure circle sweeps against rectangular footprints
      model.js        # Procedural 3D model and decorative animations
    world/ground.js   # Instanced checkered floor
    world/daylight.js # Clock-driven sun, ambient lighting, and background
    world/structures.js # Pure prism and collision data for yard structures
    world/structure-render.js # Box models and covered-space transparency
    fx/splashes.js    # Continuous world-space goo splashes
    ui/
      copy.js         # Player-facing text
      hud.js          # Instructions and character status
      clock.js        # Clock dial, sun/moon orbit, and time formatting
    debug/overlay.js  # Position and sample references, development only
    style.css         # Canvas and interface styling
  tests/
    movement.test.js  # Essential movement rules
    clock.test.js     # Essential clock rules
    sun.test.js       # Essential sun geometry and determinism rules
    collision.test.js # Solid structures and open passage rules
```

Simulation modules and analytical geometry must remain independent of Three.js and the DOM. As the game evolves, follow the module structure suggested in PRD section 6, keeping levels in JSON and tunable parameters separate from presentation.

In the logic layer, `x` and `y` represent the ground plane. In the Three.js presentation layer, they map to `x` and `z`; the Three.js `y` axis represents height. The floor is created in code and the structure layout is imported from JSON. A complete gameplay level loader, exits, and level progression remain unimplemented.

## Validation before finishing code changes

```sh
npm test
npm run build
```

Commit messages must use en-US and conventional prefixes, for example: `chore: set up the project foundation`. The user normally handles commits; creating commits, pushing, or rewriting history requires explicit user authorization.

References: [Three.js installation](https://threejs.org/manual/pages/installation.html), [Vite guide](https://vite.dev/guide/), and [Vitest guide](https://vitest.dev/guide/).
