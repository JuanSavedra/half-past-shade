# Half Past Shade

A browser puzzle game about a creature that survives only in shadow. The player controls the time of day to move the sun and build paths to the exit.

The project uses **JavaScript, Three.js, Vite, and Vitest**. Requirements, planning, and design decisions live in [PRD.md](PRD.md). Development instructions live in [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md), which must remain identical. Everything in the project uses **US English (en-US)**.

## Current state

The first character test yard features a flat, checkered 120 x 120-unit floor and a low-poly 3D creature built entirely in code. Inspired by the user-provided reference, the model has a teardrop body, large eyes, arms, feet, and small droplets. It uses no images, external textures, or imported models.

The character moves at a constant speed, turns toward its movement direction, and stays within the floor boundaries. Decorative animations include a bouncy walk, breathing, and blinking. While walking, the arms rise and gently swing forward and backward in opposite phases; when movement stops, they ease back down. The small hops do not change the logical ground position and are not a jump mechanic. The orthographic camera follows the creature at approximately 38° above the ground and is **temporary**; the mouse wheel adjusts zoom.

The creature has a fixed oval contact shadow that follows its ground position with constant size, color, and opacity. The ground trail has been removed. Goo droplets emit continuously while alive, including while idle or holding Shift: they fly backward while walking and outward while idle, flatten on landing, and shrink away in about 0.3 seconds. Splashes have no distance cutoff. Death clears and suspends them; reset clears all effects and resumes emission at the sheltered start. Droplets use a fixed-size instance pool and remain in world space. Shadow and splash settings live in `src/config.js`.

The top-center clock starts at **06:00**. Holding **left Shift** immobilizes the creature and advances time at one in-game hour per second; releasing it freezes the clock immediately. The sun and moon orbit opposite each other on the dial, with the sun rising at 06:00 and the moon rising at 18:00. Time wraps from 24:00 to 00:00 and continues through repeated days. R resets the yard and clock to 06:00. Start time and clock speed are configurable in `src/config.js`.

The clock also drives the world lighting: warm dawn at 06:00, brighter daylight, warm dusk at 18:00, and a dimmer night with ambient light. Sun direction, direct and ambient light colors and intensities, and the background come from the current hour. Lighting freezes with the clock and returns to dawn on R. The daytime sun moves from east to west, peaks at 65° at noon, and stays at least 8° above the horizon to keep analytical shadow projections finite. `SUN` and `DAYLIGHT` in `src/config.js` hold the adjustable model and temporary lighting palette; final visual tuning remains pending. The night uses ambient light only, without choosing a moonlight or streetlight mechanic.

The yard includes four upright rectangular blocks, two canopies on four posts each, and a covered passage with two side walls and open ends. The creature starts inside that passage, at `start` in `levels/test-yard.json`, sheltered from the low 06:00 sun by its walls. The spawn is beneath the roof, outside solid footprints, and in analytical shadow. Positions, dimensions, and clearances also live in that JSON file; editing it reloads the yard through Vite. These are simple prototype boxes, with configurable materials and structural thicknesses in `src/config.js`.

The creature's circle collides with blocks, posts, and side walls, and slides along their sides. It can walk under the elevated roofs and enter or leave the passage at either end. Each axis sweeps the full movement distance to avoid passing through thin walls during long frames. Roofs and passage walls fade when the creature is underneath, keeping it visible; fading affects presentation only and does not change collision. Both rendering and collision use the same generated prism data (`x`/`y` footprint, `z0`/`z1` heights).

Blocks, posts, walls, and elevated roofs cast **analytical ground shadows** from those same prisms. Each shadow is the convex hull of the footprint projected from its bottom and top heights opposite the sun. This preserves detached roof shadows instead of attaching every shadow to the ground footprint. Shadows rotate and change length as time advances, freeze when the clock stops, and restore with R. The 8° daytime elevation floor limits their length. Shadows are clipped to the yard boundaries and disappear at 18:00 until the next sunrise. Cosmetic structure transparency never changes their shadow geometry.

Ground polygons are drawn as one batch in a solid prototype color, so overlapping shadows do not become progressively darker. The exact same polygons support point-in-shadow queries and the F1 overlay. No GPU shadow map is used, and shadows currently appear only on the ground, not on other objects or the creature. `SHADOW_VIEW` and `SHADOW_GEOMETRY` in `src/config.js` hold presentation settings and numerical tolerance. This is a prototype implementation; final shadow styling remains pending.

If the creature's **center** leaves every analytical shadow while the sun is up, it immediately starts dying. Movement can cross a shadow edge freely; light kills rather than blocking the creature. Exposing only an edge probe does not kill it. Changing time can also move the shadow away from a stationary creature and trigger death. `src/game/session.js` owns the logical lifecycle independently of Three.js and the DOM.

Death replaces the model with a short burst of small fragments for **0.28 seconds**, then automatically restores the initial sheltered position, heading, movement state, 06:00 clock, sun, and shadows. Movement and clock input freeze during death. Camera follow, idle animation state, and cosmetic effects reset on return; R invokes the same reset immediately, including during death. `DEATH` and `CRUMBLE_FX` in `src/config.js` control the timer and visual effect. Fragments are a fixed-size instance pool and never affect collision or safety.

There is no solar exposure death at night because the sun is absent. Lamp mechanics, nighttime gameplay safety rules, edge danger warnings, and playable puzzle levels remain unimplemented. Point-light projection is deferred with nighttime gameplay. The oval contact shadow and splashes remain cosmetic and do not define safe areas.

The visual direction is an original, cheerful, cozy world with extremely simple low-poly models, predominantly warm colors, and subtle PS1 and CRT effects. This prototype uses a temporary warm palette; final art, retro filters, and the final camera still await validation, as described in PRD section 9.

### Yard controls

| Action | Control |
|---|---|
| Move relative to the camera | WASD / arrow keys |
| Advance the clock while standing still | Hold left Shift |
| Immobilize without advancing time | Hold right Shift |
| Return to the shelter and reset time to 06:00 | R |
| Zoom the camera in / out | Mouse wheel |
| Show shadow polygons, center, radius, and shadow probes | F1, development only |

Keyboard state clears when the window loses focus or the tab is hidden, preventing stuck movement or clock advancement. The overlay shows the current time, active lighting, structure collision status, daytime sun azimuth/elevation or the ambient-only night state, and analytical polygon outlines/count. It queries the creature's center and four edge probes against the same polygons: green indicates a point inside a shadow, red outside, and gray indicates that nighttime queries are inactive. These are diagnostics, not edge danger feedback. The overlay reports whether the player is alive or crumbling, identifies center-based sun death as active, and identifies edge danger warnings as unimplemented.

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

`tests/shadow.test.js` protects convex hulls, directional projection, floating and zero-thickness elevated occluders, oblique and overhead sun directions, minimum-elevation shadow length, point containment including edges/vertices, floor clipping, overlap queries, clock pause/reset/determinism, night/sunrise transitions, and roof shadows distinct from support shadows. Pure shadow geometry and queries do not import Three.js or require WebGL. Point lights are not implemented or covered yet.

`tests/session.test.js` protects the actual yard's sheltered, shadowed, collision-free start; holding Shift safely through a full cycle in the shelter; center-based death with free entry into sunlight; survival with only exposed edges; death from time changes; frozen movement/clock during death; one-shot death events; complete automatic/manual reset; short timer behavior across frame rates; and the absence of solar death at night with exposure returning at sunrise.

The models, structure layout and transparency, clock dial, lighting, shadow appearance, fragments, debug colors, and animations have no appearance tests; they require visual evaluation by playing. The death timer and lifecycle are tested as state rules, separately from the fragment animation. Other mechanics do not have implementations or coverage yet.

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
  levels/test-yard.json # Sheltered start and prototype structure layout
  src/
    main.js           # Bootstrap, camera, renderer, and animation loop
    config.js         # Yard, movement, and presentation parameters
    game/session.js   # Pure movement/clock/death lifecycle and reset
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
    shadow/geometry.js # Pure hulls, sun projections, clipping, and containment
    shadow/query.js   # Shared clock-driven polygons and point queries
    shadow/render.js  # Batched analytical ground polygons
    fx/splashes.js    # Continuous world-space goo splashes
    fx/crumble.js     # Short cosmetic fragment burst on death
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
    shadow.test.js    # Analytical projection, containment, and clock rules
    session.test.js   # Safe spawn, center-based sun death, and reset rules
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
