# Half Past Shade

A browser puzzle game about a creature that survives only in shadow. The player controls the time of day to move the sun and build paths to the exit.

The project uses **JavaScript, Three.js, Vite, and Vitest**. Requirements, planning, and design decisions live in [PRD.md](PRD.md). Development instructions live in [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md), which must remain identical. Everything in the project uses **US English (en-US)**.

## Current state

The first character test yard features a flat, checkered 120 x 120-unit floor and a low-poly 3D creature built entirely in code. Inspired by the user-provided reference, the model has a teardrop body, large eyes, arms, feet, and small droplets. It uses no images, external textures, or imported models.

The character moves at a constant speed, turns toward its movement direction, and stays within the floor boundaries. Decorative animations include a bouncy walk, breathing, and blinking. While walking, the arms rise and gently swing forward and backward in opposite phases; when movement stops, they ease back down. The small hops do not change the logical ground position and are not a jump mechanic. The orthographic camera follows the creature at approximately 38° above the ground and is **temporary**; the mouse wheel adjusts zoom.

Goo continuously renews beneath the creature, including while idle or holding Shift. Its black ground marks are wider than the creature's body and fade over 0.2 seconds, leaving only a short extension behind it while moving. This effect replaces the original oval contact shadow. Droplets emit continuously, fly backward while walking and outward while idle, flatten on landing, and shrink away in about 0.3 seconds. Splashes can travel beyond the nearby ground marks; their lifetime is independent of distance from the creature. R clears the effects, which then resume emitting at the reset position. Both effects use fixed-size instance pools and remain in world space. Their settings live in `src/config.js`.

The yard allows free character testing: the clock, controllable sun, analytical shadows, obstacle collisions, death, and levels **are not implemented yet**. The goo serves as the creature's visual contact shadow, independently of gameplay shadows and safe areas. Its animation time is separate from the future world clock.

The visual direction is an original, cheerful, cozy world with extremely simple low-poly models, predominantly warm colors, and subtle PS1 and CRT effects. This prototype uses a temporary warm palette; final art, retro filters, and the final camera still await validation, as described in PRD section 9.

### Yard controls

| Action | Control |
|---|---|
| Move relative to the camera | WASD / arrow keys |
| Immobilize the creature | Hold Shift; time does not change yet |
| Return to the center | R |
| Zoom the camera in / out | Mouse wheel |
| Show center, radius, and reference samples | F1, development only |

Keyboard state clears when the window loses focus or the tab is hidden, preventing stuck movement. The overlay explicitly states that time and shadow polygons are not implemented yet. The displayed samples are references for the future danger mechanic; no safety queries run at this stage.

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

The model and its animations are evaluated visually, without appearance tests. Other mechanics do not have implementations or coverage yet.

Tests are required for essential rules that must not regress: shadow geometry and queries, clock limits, determinism, collisions, death, and level completion, as each mechanic is introduced. Evaluate the need and existing coverage before adding tests. Never test appearance, rendering, layout, or animations.

Code, tests, documentation, interface text, accessibility labels, and commit messages must all use **en-US**.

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
  src/
    main.js           # Bootstrap, camera, renderer, and animation loop
    config.js         # Yard, movement, and presentation parameters
    input/keyboard.js # Keyboard input and focus-loss cleanup
    player/
      movement.js     # Pure state and movement, without Three.js or DOM
      model.js        # Procedural 3D model and decorative animations
    world/ground.js   # Instanced checkered floor
    fx/movement.js    # World-space goo splashes and fading trail
    ui/
      copy.js         # Player-facing text
      hud.js          # Instructions and character status
    debug/overlay.js  # Position and sample references, development only
    style.css         # Canvas and interface styling
  tests/
    movement.test.js  # Essential movement rules
```

Simulation modules and analytical geometry must remain independent of Three.js and the DOM. As the game evolves, follow the module structure suggested in PRD section 6, keeping levels in JSON and tunable parameters separate from presentation.

In the logic layer, `x` and `y` represent the ground plane. In the Three.js presentation layer, they map to `x` and `z`; the Three.js `y` axis represents height. The current yard is created in code and does not use the JSON level loader yet.

## Validation before finishing code changes

```sh
npm test
npm run build
```

Commit messages must use en-US and conventional prefixes, for example: `chore: set up the project foundation`. The user normally handles commits; creating commits, pushing, or rewriting history requires explicit user authorization.

References: [Three.js installation](https://threejs.org/manual/pages/installation.html), [Vite guide](https://vite.dev/guide/), and [Vitest guide](https://vitest.dev/guide/).
