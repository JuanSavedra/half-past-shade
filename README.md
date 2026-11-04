# Half Past Shade

A browser puzzle game about a little shadow climbing a castle to find a friendly sun at its summit. The player changes the time of day to move the sun and connect safe shadows. The planned ending brings the two characters together so sunlight can no longer harm the shadow.

Built with **JavaScript ES modules, Three.js, Vite, and Vitest**, using **Node.js 24 LTS**. Requirements and decisions live in [PRD.md](PRD.md). [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md) contain identical development instructions. Project content uses **US English (en-US)**; conversation with the user may use **pt-BR**.

## Current scene

**Forest Entrance** is the opening tutorial. The creature starts safely inside a cave at 06:00, then follows tree shadows toward a stone passage leading to the castle. The scene contains faceted oak trees, rocks, meadow borders, stone paving, a sheltered cave with an arched mouth, banners, ivy, flowers, and lanterns. A distant castle and bridge suggest the journey ahead.

The camera is **fixed**: movement, death, reset, and the mouse wheel do not move or zoom it. Resizing fits the entire playable area into the viewport. Cave and canopy cutaways reveal the creature without changing collisions or analytical shadows.

Contextual parchment cards teach movement, sunlight danger, left Shift time control, and the castle approach. Learning survives automatic death resets; R restarts the tutorial. Entering the sheltered stone passage completes this introduction and freezes movement/time until R. There is no automatic stage transition or saved progress yet.

**The Sunlit Court is preserved**, along with its JSON and procedural assets. Open `?scene=castle-courtyard` to revisit it. Its paving, terrace, arcades, decorative stairs, covered galleries, faceted tower, terracotta roofs, furniture, gardens, and earlier camera follow/zoom remain available for reuse. The forest shares the castle's modeling kit, masonry, banners, ivy, lanterns, and UI.

All models use simple procedural low-poly geometry with flat shading and warm cartoon colors. Reference images guide atmosphere, composition, and UI; they are not copied literally or used as backgrounds. No generated images, external models, textures, or dependencies were added. This remains a PS1-inspired visual prototype; CRT and hardware-specific PS1 effects are pending.

Traversable elevation, the remaining castle stages, summit character, reunion, and sunlight immunity are not implemented. Distant scenery and emissive lanterns do not introduce gameplay occluders or point lights.

## Playable mechanics

- **Movement:** WASD or arrow keys, relative to the camera. Diagonals have the same speed as cardinal movement. The creature collides with solid footprints and stays inside the active scene's rectangular bounds.
- **Time:** the clock starts at **06:00**. Hold **left Shift** to stand still and advance time at a configurable one in-game hour per second. Release it to freeze time. A complete day wraps at 24 hours. Right Shift only immobilizes the creature.
- **Environment:** the sun direction, ambient lighting, background, fog color, and analytical shadows come from the clock. Night uses ambient illumination; point-light mechanics remain deferred.
- **Shadows:** convex ground polygons are projected from each structural prism or convex volume, including individual arch stones, pitched roof ridges, branches, rocks, and elevated tree canopies. The same polygons drive rendering, shadow queries, and sun death. The daytime minimum elevation prevents infinite shadows. Floating roofs keep detached projections; open archways are not filled by bounding-box shadows. Polygons are clipped to the active stage and disappear at night.
- **Shadow presentation:** a translucent batch preserves paving detail. A stencil mask shades each ground pixel once so overlaps do not accumulate darkness. This is presentation of analytical polygons, not a GPU shadow map. Shadows currently fall on the ground only.
- **Safe start:** the forest starts inside the cave; the archived courtyard starts in its west cloister. Both actual spawns are tested for collision clearance and analytical protection through a full clock cycle. Cutaway transparency never changes collision or shadow geometry.
- **Death:** exposing the creature's **center** to sunlight starts a **0.28-second** crumbling effect, then resets to the sheltered start and 06:00. Movement and clock input freeze during death. Exposed edge probes alone do not kill. There is no automatic blocking at shadow boundaries.
- **Reset:** **R** restores position, heading, movement state, clock, sun, and shadows, including during death. Character animation, fragments, and splashes reset together. The forest camera remains fixed.

The creature remains procedural, with walking hops, arm motion, breathing, blinking, a fixed cosmetic contact shadow, and continuous cosmetic goo while alive. These effects do not create safe areas. Edge danger feedback, audio, and nighttime lamp safety are not implemented yet.

## Controls and debugging

| Action | Control |
|---|---|
| Move | WASD / arrow keys |
| Advance time while standing still | Hold left Shift |
| Stand still without advancing time | Hold right Shift |
| Restart the active scene at 06:00 | R |
| Zoom in the archived courtyard only | Mouse wheel |
| Development overlay | F1 |

F1 is available only in development. It displays time, sun angles, shadow polygon outlines, collision status, center/edge queries, and the alive/crumbling/complete state. Green probes are in shadow, red outside, and gray indicates that solar queries are inactive at night. Edge probes are diagnostic only. Keyboard state clears on focus loss or a hidden tab.

## Agent skills

Community agent skills used during development are committed in `.claude/skills/` and pinned in `skills-lock.json`. Restore them with `npx skills experimental_install`, and update them with `npx skills update -p`.

| Skill | Source | Use |
|---|---|---|
| `threejs-fundamentals`, `threejs-shaders`, `threejs-postprocessing`, `threejs-performance` | `cloudai-x/threejs-skills` | Rendering, shaders, retro post-processing, frame budget |
| `level-design`, `game-feel`, `audio-design`, `game-jam`, `itch-publish` | `gamedev-skills/awesome-gamedev-agent-skills` | Stage blockouts, feedback polish, audio mixing, jam scoping, itch.io release |
| `vite`, `vitest` | `antfu/skills` | Build and test tooling |

Skills are reference material. `AGENTS.md`, `CLAUDE.md`, and `PRD.md` take precedence; for example, visual tests and AI-generated art remain out of scope.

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

Run `npm test` and `npm run build` before finishing code changes. The suite must be nonempty. Tests validate pure movement, collision, clock, sun, analytical geometry, spawn safety, death/reset, tutorial learning, and completion rules without WebGL or the DOM. Castle tests cover passable archways, solid piers and furniture, convex-volume projections, pitched roof ridges, and rectangular floor limits. Forest tests protect a full-day safe cave spawn, solid trunks/passable canopies, the rotated stone passage, and a simulated end-to-end shadow route at 16:00. No appearance, layout, animation, rendering, or screenshot comparison tests are used; evaluate visuals by playing. Manual preview captures are local ignored artifacts, not tests or assets.

## Scene data and architecture

`levels/forest-entrance.json` defines the default bounds, cave start, exit region, path, structures, trees, rocks, and decorations. `levels/castle-courtyard.json` preserves the earlier courtyard. Vite reloads changes. Scene selection currently uses a query parameter, not a campaign loader.

```text
src/
  main.js                  # Bootstrap and presentation loop
  config.js                # Tunable mechanics, camera, materials, and lighting
  game/session.js          # Renderer-independent lifecycle, reset, and exit completion
  game/tutorial.js         # Pure tutorial learning state
  input/keyboard.js        # Input and focus cleanup
  player/movement.js       # Pure state and movement
  player/collision.js      # Circle sweeps against solid rectangle footprints
  player/model.js          # Procedural creature and animation
  time/clock.js            # Pure player-controlled clock
  time/sun.js              # Pure sun geometry
  world/forest-layout.js   # Pure cave, tree, rock, shadow, and collision data
  world/natural-geometry.js # Pure faceted ellipsoid and branch vertices
  world/forest-model.js    # Forest meshes and cosmetic cutaways
  world/forest-ground.js   # Clearing, paving, grass, and flowers
  world/forest-backdrop.js # Noninteractive valley and distant castle
  world/castle-layout.js   # Reusable architecture, occluders, and collision data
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
