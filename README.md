# Half Past Shade

A browser puzzle game about a little shadow climbing a castle to find a friendly sun at its summit. The player changes the time of day to move the sun and connect safe shadows. The planned ending brings the two characters together so sunlight can no longer harm the shadow.

Built with **JavaScript ES modules, Three.js, Vite, and Vitest**, using **Node.js 24 LTS**. Requirements and decisions live in [PRD.md](PRD.md). [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md) contain identical development instructions. Project content uses **US English (en-US)**; conversation with the user may use **pt-BR**.

## Current scene

**The Sunlit Court** replaces the old checkered playground. It is the first castle environment and UI modeling prototype, requested by the user before building the complete puzzle progression.

The courtyard contains stone paving, a raised terrace, crenellated walls, open stone arcades, a decorative stairway, covered galleries, a faceted tower and terracotta roofs, heraldic banners, ivy, flower planters, barrels, tables, benches, chairs, and lanterns. Distant hills and castle turrets provide a backdrop. Models are built in code from simple low-poly geometry with flat shading and a warm cartoon palette. The supplied image guides atmosphere, composition, and interface design; its models are not copied literally or used as a background. No generated images, external models, or textures are used.

The UI uses a parchment clock, heraldic ribbon, ornamental rules, framed keyboard controls, and responsive layouts. UI art is authored as SVG/CSS. The camera gives an angled orthographic overview with restrained follow and adjustable zoom. Camera, materials, lighting, and shadow settings remain configurable. This is a visual prototype, not a finalized art or filter selection. CRT and hardware-specific PS1 effects remain pending.

The stairway and distant castle currently provide scenery. Traversable elevation, exits, puzzle progression to the summit, the friendly sun character, and the ending are not implemented yet. Background scenery and emissive lantern decorations do not introduce clouds, point lights, or nighttime gameplay mechanics.

## Playable mechanics

- **Movement:** WASD or arrow keys, relative to the camera. Diagonals have the same speed as cardinal movement. The creature collides with solid footprints and stays inside the courtyard's rectangular bounds.
- **Time:** the clock starts at **06:00**. Hold **left Shift** to stand still and advance time at a configurable one in-game hour per second. Release it to freeze time. A complete day wraps at 24 hours. Right Shift only immobilizes the creature.
- **Environment:** the sun direction, ambient lighting, background, fog color, and analytical shadows come from the clock. Night uses ambient illumination; point-light mechanics remain deferred.
- **Shadows:** convex ground polygons are projected from each structural prism or convex volume, including individual arch stones and pitched roof ridges. The same polygons drive rendering, shadow queries, and sun death. The daytime minimum elevation prevents infinite shadows. Floating roofs keep detached projections; open archways are not filled by bounding-box shadows. Polygons are clipped to the courtyard and disappear at night.
- **Shadow presentation:** a translucent batch preserves paving detail. A stencil mask shades each ground pixel once so overlaps do not accumulate darkness. This is presentation of analytical polygons, not a GPU shadow map. Shadows currently fall on the ground only.
- **Safe start:** the character begins inside the west cloister, beneath a roof and in analytical shade at 06:00. The actual castle spawn is tested for collision clearance and protection through a full clock cycle. Roof cutaway transparency keeps it visible and never changes collision or shadow geometry.
- **Death:** exposing the creature's **center** to sunlight starts a **0.28-second** crumbling effect, then resets to the sheltered start and 06:00. Movement and clock input freeze during death. Exposed edge probes alone do not kill. There is no automatic blocking at shadow boundaries.
- **Reset:** **R** restores position, heading, movement state, clock, sun, and shadows, including during death. Character animation, camera follow, fragments, and splashes reset together.

The creature remains procedural, with walking hops, arm motion, breathing, blinking, a fixed cosmetic contact shadow, and continuous cosmetic goo while alive. These effects do not create safe areas. Edge danger feedback, audio, and nighttime lamp safety are not implemented yet.

## Controls and debugging

| Action | Control |
|---|---|
| Move | WASD / arrow keys |
| Advance time while standing still | Hold left Shift |
| Stand still without advancing time | Hold right Shift |
| Reset to the cloister at 06:00 | R |
| Zoom | Mouse wheel |
| Development overlay | F1 |

F1 is available only in development. It displays time, sun angles, shadow polygon outlines, collision status, center/edge queries, and the alive/crumbling state. Green probes are in shadow, red outside, and gray indicates that solar queries are inactive at night. Edge probes are diagnostic only. Keyboard state clears on focus loss or a hidden tab.

## Install and run

Use **Node.js 24 LTS** (`.nvmrc`). Dependencies are pinned exactly; keep `package-lock.json` updated with intentional dependency changes.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. In PowerShell, use `npm.cmd` if the script policy blocks `npm.ps1`; do not change the system policy.

```sh
npm test
npm run test:watch
npm run build
npm run preview
```

Run `npm test` and `npm run build` before finishing code changes. The suite must be nonempty. Tests validate pure movement, collision, clock, sun, analytical geometry, spawn safety, and death/reset rules without WebGL or the DOM. Castle tests cover passable archways, solid piers and furniture, convex-volume projections, pitched roof ridges, and rectangular floor limits. No appearance, layout, animation, rendering, or screenshot comparison tests are used; evaluate visuals by playing. Manual preview captures are local ignored artifacts, not tests or assets.

## Scene data and architecture

`levels/castle-courtyard.json` defines the current bounds, sheltered start, architectural structures, props, and decoration placement. Vite reloads changes. The old playground layout and its presentation module have been removed.

```text
src/
  main.js                  # Bootstrap and presentation loop
  config.js                # Tunable mechanics, camera, materials, and lighting
  game/session.js          # Renderer-independent lifecycle and reset
  input/keyboard.js        # Input and focus cleanup
  player/movement.js       # Pure state and movement
  player/collision.js      # Circle sweeps against solid rectangle footprints
  player/model.js          # Procedural creature and animation
  time/clock.js            # Pure player-controlled clock
  time/sun.js              # Pure sun geometry
  world/castle-layout.js   # Pure architecture, occluders, and collision data
  world/structures.js      # Shared prism construction
  world/castle-kit.js      # Low-poly mesh and instance helpers
  world/castle-model.js    # Castle architecture and props
  world/ground.js          # Stone paving and terrace
  world/backdrop.js        # Noninteractive distant scenery
  world/daylight.js        # Clock-driven lighting and fog
  shadow/geometry.js       # Pure hulls, projections, clipping, and containment
  shadow/query.js          # Shared ground polygons and queries
  shadow/render.js         # Analytical polygon presentation
  fx/                      # Goo and short crumbling effect
  ui/                      # Localizable copy and SVG/CSS interface
  debug/overlay.js         # Development-only diagnostics
tests/                     # Essential logic regression tests
```

Simulation uses `x`/`y` for the ground and `z` for height. Three.js maps those to `x`/`z` for the ground and `y` for height. Broad collision footprints remain axis-aligned rectangles; shadows can use the actual vertices of convex volumes. Fine masonry, plants, and furniture details use simplified analytical occluders. Ground shadows and safety queries always share the exact resulting polygons.

## Distribution

Vite builds to `dist/` with relative paths (`base: './'`) for itch.io HTML5 distribution. ZIP **the contents of `dist/`**, with `index.html` at the ZIP root. `npm run preview` serves the build locally; publishing is not automatic. Do not commit `node_modules/`, `dist/`, ignored preview artifacts, or secrets. Commits, pushes, and history changes require explicit user authorization.
