# Half Past Shade

A browser puzzle game about a little shadow climbing a castle spread across floating islands to find a friendly sun at its summit. The player changes the time of day to move the sun and connect safe shadows. The planned ending brings the two characters together so sunlight can no longer harm the shadow.

Built with **JavaScript ES modules, Three.js, Vite, and Vitest**, using **Node.js 24 LTS**. [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md) contain identical development instructions. Project content uses **US English (en-US)**; conversation with the user may use **pt-BR**.

## Current stages

The castle now rises across a chain of **floating islands**. Each completed island remains visible below and behind later stages. The planned summit reunion with the friendly sun remains the ending.

1. **The First Shade** is the default opening: a simple grass island with one central tree and a fallen banner on the opposite side from the creature. The creature starts in the tree's actual 06:00 shadow. Walk and hold left Shift as needed to bring the shade toward the tree, turn it around the canopy, and stretch it across to the banner in the afternoon. Touching the banner with the creature's footprint completes the island and automatically ascends to the forest after a short fade.
2. **Forest Entrance** is the second island: a narrow, elongated clearing with a rock-framed cave on the right, one central oak along the stone path, and a crenellated castle gateway on the left. Side and rear walls enclose the castle entrance, so the arch is the only way inside. Flowers, ivy, boulders, and meadow strips border the route. The supplied reference guides this layout while models retain the simple cartoon low-poly style. The background remains clouds and the actual first island, with its original grass, tree, flag, cliff, and clock-driven shadows. No unrelated distant castle or bridge is added.
3. **The Gatehouse** is campaign stage 2: an open courtyard between a roofed niche in the west curtain (the start, open only to the north) and a two-block gatehouse in the east whose covered gate hall holds the exit hatch. Its 06:00–12:00 window starts in the niche. A portcullis at the hall's west mouth is open only from 09:00 to 10:30, while the gatehouse shadow covers the courtyard only until about 07:03. The creature crosses the courtyard right away, waits against the shaded gatehouse face, holds time forward until the portcullis rises, and walks through the hall. When the portcullis closes on the creature, in either time direction, it is pushed back to the courtyard side, which stays shaded until about 11:08.
4. **Lower Courtyard** is campaign stage 3: a copy of the preserved courtyard plus a tall, isolated garden obelisk on a low plinth and a wooden hatch at the foot of the east arch. Its 08:00–16:00 window starts in the roofed cloister. The obelisk's narrow shadow sweeps along the foot of the arcade from west to east like a clock hand; the creature follows it in short hops (advance the clock a little, walk east with the shadow, repeat) until the shadow reaches the hatch.
5. **The Arcade** is campaign stage 4: a long courtyard beside a tall arcade wall that runs north–south along its west side, from a roofed porch in the south (the start, open to the east) to a roofed room in the north (the exit). Its 13:00–17:00 window starts in the porch, and the sun is turned 30° with a 55° peak so every afternoon shadow of the wall falls east across the courtyard, toward the camera. The south half of the wall is low, with two small arches behind deep flower beds; the north half is tall, with two tall arches of different heights under solid masonry. Through each arch the sun casts a light tunnel that starts at the wall's foot and reaches farther as the afternoon goes on. Early on, the low wall's shadow does not reach past the flower beds, while late in the day the tall arches' tunnels cross the whole courtyard, so no single time shades the whole walk: the creature advances to about 16:30, walks past the flower beds to the foot of the middle pier, rewinds to about 14:00 there, and walks on under the tall arches.
6. **Covered Walk** is campaign stage 5: an east–west walk lined with three flat market roofs, from a roofed chapel in the west (the start, with its door on the east face) to a garden-gate hatch in the east. Its 06:00–11:00 window starts in the chapel, and the sun is turned 30° so its shadows fall north of the roofs onto the walk: standing under a roof is never standing in its shade. Two awnings fill the gaps between the roofs, the west one unrolling from 10:00 and the east one only out from 08:30 to 09:30. The creature advances past 10:15, walks the shaded strip to the middle roof, rewinds to about 09:15 while standing in its shade, then finishes under the east awning's shadow.
7. **Kitchen Garden** is campaign stage 6 and the first stage that crosses sunset: a walled kitchen garden with a roofed tool shed in the southwest (the start, open to the north), two dovecotes, a roofed mill house open to the north, and a windmill whose four wide sails turn 45° per hour on a tower behind the mill house. Its 15:00–21:00 window starts in the shed, and the moon takes over at 18:00 and is just as lethal as the sun. The first dovecote's long late-afternoon shadow links the shed to the slot between the second dovecote and the mill house only from about 16:51 to 17:37; the slot stays shaded through sunset because the second dovecote shades it by day and the mill house by moonlight. From about 19:22 to 20:36 the moon shadow of the mill house, the hub, and a sail that points almost straight up reaches the cellar hatch in the northwest. The creature advances to about 17:20 in the shed, crosses on the dovecote shadows to the slot, holds time forward past sunset to about 20:00, and follows the sail's moon shadow to the hatch; it may instead rewind to about 16:00 in the slot and wait inside the mill. Without the first dovecote, the second dovecote, or the sails, no interleaving of walking and clock changes reaches the hatch. Its fixed camera looks from the north, like The Sundial Court's. Beds, a well, a bean trellis, and a compost box are scenery that never changes a route.
8. **The Noon Terrace** is campaign stage 7: a daytime terrace split north–south by a tall spine wall, with a roofed cloister to the north (two doors on its north face) and two roofed huts to the south, on either side of the wall. Its 09:00–15:00 window starts in the west hut and the exit is in the east hut. It adds no mechanism: the spine wall shades the west lane in the morning and the east lane in the afternoon, while both lanes are mostly lit around noon. The creature walks the west lane right away (open until about 09:31), circles the cloister and enters by its northwest door, holds time forward to about 14:45 inside, then leaves by the northeast door and walks the east lane (open from about 14:29) to the exit.
9. **The Sundial Court** is campaign stage 8: an open court with two roofed alcoves open to the north (west: the start; east: the exit) and a central clock tower whose giant horizontal hour hand turns 30° per hour, twice as fast as the sun. A roofed nook, open to the north, stands against the tower's north face. Its 07:30–16:30 window starts in the west alcove. The hand's detached shadow is a 3.4-unit-wide bridge that reaches the west alcove's mouth only in the morning (until about 08:49) and the east alcove's mouth only in the afternoon (from about 15:11); no single time links the two alcoves, and without the hand neither bridge ever opens. The creature crosses on the hand's shadow around 08:00, waits in the tower nook while holding time forward, and crosses again around 16:00. Its fixed camera looks from the north, so every shadow, including the hand's, falls toward the camera and the hand never hides the creature on a crossing.

All campaign stages use a fixed orthographic camera, and the two natural islands have faceted rocky undersides (the castle stage sits on the courtyard's stone slab): movement, death, reset, and wheel input do not move or zoom it. Framing changes only on stage entry or viewport resize. In the forest, cave stones and canopy batches between the creature and camera fade selectively to keep it visible. These cutaways never change collision or analytical safety. The current island stays at the simulation's local ground height; older islands are rendered lower and farther away. The steps beyond the forest gate are scenery after its completion region, not a traversable elevation mechanic.

The HUD shows a circular sun/moon dial, the location heading, and keyboard controls. The dial has no numeric time or text below it; the status messages and tutorial system have been removed. The development-only F1 overlay still reports simulation time. R restarts the **current island**, including during the flag fade. Entering island two resets the clock to its window start (06:00), places the creature safely inside the cave, and clears held keys/effects. Completing the forest gate ascends to the next campaign stage that has a level file (pending ids are skipped), currently The Gatehouse, Lower Courtyard, The Arcade, Covered Walk, Kitchen Garden, The Noon Terrace, and then The Sundial Court; completing The Sundial Court ends the available sequence until R. Saved progress is not implemented.

Normal visits always start on **The First Shade**. Advancing between islands does not write the active stage into the URL, so reloading the normal game starts at island one. Legacy `scene` parameters are ignored and removed to prevent older links from reopening island two.

In development builds, explicit previews use `?preview=<id>`, such as `?preview=first-shade` or `?preview=forest-entrance`; production builds ignore `?preview=` and always start the normal launch. **The Sunlit Court remains preserved** at `?preview=castle-courtyard`, outside the campaign. Its data, architecture, furniture, gardens, follow camera, and zoom remain available for future reuse. The forest shares its procedural castle kit and interface.

All models use simple procedural low-poly geometry with flat shading and warm cartoon colors. No generated images, external models, textures, or dependencies were added. This remains a PS1-inspired visual prototype; CRT and hardware-specific PS1 effects are pending.

## Playable mechanics

- **Movement:** WASD or arrow keys, relative to the camera. Diagonals have the same speed as cardinal movement. Movement remains available while advancing or rewinding time. The creature collides with solid footprints and stays inside the active scene's rectangular bounds.
- **Time:** each stage has a time window and starts at its lower bound. Hold **right Shift** to rewind time or **left Shift** to advance it at a configurable one in-game hour per second, including while moving. Release both to freeze time; holding both also freezes time without stopping movement. The clock stops at both ends of the window and never wraps. The First Shade runs from 06:00 to 17:45, Forest Entrance from 06:00 to 17:30, The Gatehouse from 06:00 to 12:00, Lower Courtyard from 08:00 to 16:00, The Arcade from 13:00 to 17:00, Covered Walk from 06:00 to 11:00, Kitchen Garden from 15:00 to 21:00 (across sunset, so the lethal moon takes over at 18:00), The Noon Terrace from 09:00 to 15:00, The Sundial Court from 07:30 to 16:30, and the archived courtyard one full day from 06:00 to the next 06:00.
- **Environment:** the sun direction, ambient lighting, background, fog color, and analytical shadows come from the clock. The rendered directional light follows the sun by day and the moon by night (`MOONLIGHT` color and intensity in `src/config/sun.js`); point-light mechanics remain deferred.
- **Moon and lights:** night is not automatically safe. The moon is lethal like the sun, with a lower arc (`MOON`: 40° peak, 12° floor) from 18:00 until just before 06:00, so long shadows flip 180° in one step at 18:00 and 06:00. A level may declare `"moon": null` (no moon) or `"moon": { "azimuthOffsetDegrees", "phase" }` (phase in `[0, 1)`, cosmetic only); rise/set hours are global. `getLighting(hour, sky)` lists the active lights (sun, then moon), and `createLightField` projects every occluder from each one; `isPointSafe` keeps a point safe only when every active light reaching it has a shadow containing it (union within a light, intersection across lights). The field takes lights with a `reach` disk so point lights can be added without changing it. `rules.lethalLight: false` disables light death.
- **Shadows:** convex ground polygons are projected from each structural prism or convex volume, including individual arch stones (adjacent stones share their joints, so an arch ring casts no lit seams), pitched roof ridges, branches, rocks, and elevated tree canopies. The same polygons drive rendering, shadow queries, and sun death. The daytime minimum elevation prevents infinite shadows. Floating roofs keep detached projections; open archways are not filled by bounding-box shadows. Polygons are clipped to the active stage and disappear at night.
- **Shadow presentation:** a translucent batch preserves paving detail. A stencil mask shades each ground pixel once so overlaps do not accumulate darkness. This is presentation of analytical polygons, not a GPU shadow map. Shadows currently fall on the ground only.
- **Safe start:** the first island starts in the central tree's projected dawn shade, without an invisible safety exemption or extra shelter. Advancing time can expose that start. The first island's start is guaranteed only at 06:00. The forest cave, The Gatehouse's roofed niche, the Lower Courtyard and archived courtyard cloisters, The Arcade's south porch, Covered Walk's chapel, Kitchen Garden's tool shed (through the 18:00 handover from sun to moon), The Noon Terrace's west hut, and The Sundial Court's west alcove remain protected throughout their whole time windows. All starts have collision-clearance checks. Cutaway transparency never changes collision or shadow geometry.
- **Death:** exposing the creature's **center** to sunlight or moonlight starts a **0.28-second** crumbling effect, then resets to the sheltered start and the window start. Movement and clock input freeze during death. Exposed edge probes alone do not kill. There is no automatic blocking at shadow boundaries.
- **Reset:** **R** restores position, heading, movement state, clock, sun, and shadows, including during death. Character animation, fragments, and splashes reset together. Both campaign cameras remain fixed.

The creature remains procedural, with walking hops, arm motion, breathing, blinking, a fixed cosmetic contact shadow, and continuous cosmetic goo while alive. These effects do not create safe areas. Edge danger feedback, audio, and nighttime lamp safety are not implemented yet.

## Controls and debugging

| Action | Control |
|---|---|
| Move | WASD / arrow keys |
| Advance time, including while moving | Hold left Shift |
| Rewind time, including while moving | Hold right Shift |
| Restart the active stage at its window start | R |
| Zoom in the archived courtyard only | Mouse wheel |
| Development overlay | F1 |

F1 is available only in development. Its stage buttons switch directly between The First Shade, Forest Entrance, and the preserved Sunlit Court. The current stage is highlighted. Switching creates fresh state at the window start at that stage's safe start, clears held input/effects and any pending transition, and keeps the overlay open. It does not change the launch URL or campaign order; a normal reload still starts on island one.

The overlay also displays time, sun angles, shadow polygon outlines, collision status, center/edge queries, and the alive/crumbling/complete state. Green probes are safe under every active light (sun or moon), red are exposed, and gray means no light is active. Edge probes are diagnostic only. Keyboard state clears on focus loss or a hidden tab.

## Agent skills

Community agent skills used during development are committed in `.claude/skills/` and pinned in `skills-lock.json`. Restore them with `npx skills experimental_install`, and update them with `npx skills update -p`.

| Skill | Source | Use |
|---|---|---|
| `threejs-fundamentals`, `threejs-shaders`, `threejs-postprocessing`, `threejs-performance` | `cloudai-x/threejs-skills` | Rendering, shaders, retro post-processing, frame budget |
| `level-design`, `game-feel`, `audio-design`, `game-jam`, `itch-publish` | `gamedev-skills/awesome-gamedev-agent-skills` | Stage blockouts, feedback polish, audio mixing, jam scoping, itch.io release |
| `vite`, `vitest` | `antfu/skills` | Build and test tooling |

Skills are reference material. `AGENTS.md` and `CLAUDE.md` take precedence; for example, visual tests and AI-generated art remain out of scope.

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
npm run lint
npm run format
npm run typecheck
npm run check
```

`npm run check` runs lint, the Prettier check, type checking, the test suite, and the build; run it before finishing code changes. Pure modules start with `// @ts-check` and are type-checked from JSDoc annotations (`src/types.js` holds the shared typedefs); ESLint keeps them free of Three.js and browser globals. To skip the Prettier formatting pass in local blame, run `git config blame.ignoreRevsFile .git-blame-ignore-revs`. The suite must be nonempty. Tests validate the fixed-step accumulator, pure movement, collision, clock, sun, analytical geometry, spawn safety, death/reset, and completion rules without WebGL or the DOM. Level tests cover the schema rules, the compiled geometry of the three existing stages, quarter-turn rotation of colliders and covers, and the prism shadows of cave and vault roofs. Castle tests cover passable archways, solid piers and furniture, convex-volume projections, pitched roof ridges, and rectangular floor limits. Forest tests protect solid trunks/passable canopies, the gate opening and solid piers, and prevention of side/rear bypasses. The shared level tests (see [Level tests](#level-tests)) protect every registered stage's start throughout its time window, replay each campaign solution through the real session, and keep the forest's dawn cave-to-gate route and the first island's lack of static shortcuts in check. Campaign tests protect failure of a direct frozen-dawn walk and a complete daylight route to the opposite flag using alternating movement and time changes. They also cover footprint contact, death priority, safe stage arrival, active-island reset, canceling pending advancement, and ordered history over explicit stage orders. Registry tests protect campaign order, pending ids, and the consistency of file names, JSON ids, and stage-number prefixes; selection tests protect normal entry, ignored legacy `scene`/`level` parameters, and development-only `?preview=` links. Scene manager tests protect the stage lifecycle: a failed load (unknown or invalid level) keeps the current stage, the previous view is disposed exactly once before the next is built, earlier campaign worlds arrive in order, and a failed view build leaves no stage. Presentation data tests require a known theme on every level and a fixed camera on every campaign stage. No appearance, layout, animation, rendering, or screenshot comparison tests are used; evaluate visuals by playing. Manual preview captures are local ignored artifacts, not tests or assets.

## Scene data and architecture

`levels/00-first-shade.json` defines the grass island, central tree, dawn start, and touch-triggered flag. `levels/01-forest-entrance.json` defines island two's cave start, exit region, path, structures, trees, rocks, and decorations. `levels/02-gatehouse.json` defines The Gatehouse's walls, gatehouse blocks, roofed niche and gate hall, portcullis, and solution. `levels/03-lower-courtyard.json` copies the courtyard unchanged and adds the obelisk, its plinth, the hatch exit, a fixed camera, and a solution. `levels/04-arcade.json` defines The Arcade's wall of low and tall arches, flower beds, porch, north room, sun settings, and solution. `levels/05-covered-walk.json` defines Covered Walk's chapel, market roofs, hedge, awnings, sun offset, and solution. `levels/06-kitchen-garden.json` defines Kitchen Garden's tool shed and garden walls, dovecotes, mill house and windmill tower, the windmill rotor, scenery beds, well, trellis, and compost box, the present moon, a north-facing camera, and the solution. `levels/07-noon-terrace.json` defines The Noon Terrace's spine wall, cloister, huts, planters, and solution. `levels/08-sundial-court.json` defines The Sundial Court's clock tower, tower nook, alcoves, hour hand, north-facing camera, and solution. `levels/castle-courtyard.json` preserves the courtyard. In development, saving an existing level file rebuilds only that stage (see [Level authoring loop](#level-authoring-loop)); Vite ignores local preview artifacts. `levels/campaign.json` lists every campaign id in order; campaign stage files are named `levels/NN-id.json`, where NN is the stage number and must equal the id's position in that list. `level/registry.js` discovers those files, exposes the available stages in campaign order, keeps ids without a file pending, and registers the courtyard as an extra outside the campaign. `level/select.js` resolves the starting level: only the `preview` parameter selects one, and only in development. `game/campaign.js` holds pure progression over that available order. Earlier-stage scenery derives from the same order rather than an unrelated miniature.

```text
src/
  main.js                  # Bootstrap: legacy URL cleanup, level selection, app start, HMR hooks
  app/app.js               # Renderer, persistent objects, input, fixed-step loop, flag ascent, dispose
  app/scene-manager.js     # Pure stage lifecycle: validated, transactional load/unload by id
  app/dispose.js           # Releases geometries, materials, textures, and instanced buffers
  app/fixed-step.js        # Pure 60 Hz fixed-step accumulator
  config.js                # Index: re-exports every domain file in config/
  config/                  # Tunable constants by domain (closed list below)
  game/campaign.js         # Pure order helpers, history, advancement, and active-stage reset
  game/objectives.js       # Flag footprint contact and rectangle-center exit rules
  game/session.js          # Renderer-independent lifecycle, reset, and exit completion
  game/exposure.js         # Pure lighting state at an hour and the single death predicate
  game/mechanisms.js       # Pure per-stage mechanism frames, state changes, and pushes
  mechanisms/registry.js   # Mechanism type registry, level validation, dial marks, output checks
  mechanisms/<type>.js     # One clock-driven mechanism type per file (gate: portcullis with push; awning; clock-hand; windmill)
  mechanisms/lib/rotor.js  # Pure rotor helpers: unwrapped-hour angle, vertex bounds, authoring warnings
  input/keyboard.js        # Input and focus cleanup
  player/movement.js       # Pure state and movement
  player/collision.js      # Circle sweeps against solid rectangle footprints
  player/model.js          # Procedural creature and animation
  time/clock.js            # Pure per-stage clock window
  time/sun.js              # Pure sun geometry
  time/moon.js             # Pure moon geometry (lower arc, cosmetic phase)
  time/lighting.js         # Pure active lights at an hour (sun, moon)
  level/registry.js        # Campaign order plus discovered levels/NN-id.json files and extras
  level/select.js          # Pure ?preview= level selection (development only)
  level/world.js           # Pure createWorld: compiled level plus light field, clock window, sky (sun, moon), rules
  level/validate.js        # Pure level schema (documented here) and static validator
  level/compile.js         # Pure compileLevel: parts, colliders, and cutaway covers
  level/kit.js             # Structure kit registry built from level/kit/
  level/kit/<type>.js      # One structure piece per file: keys, validate, compile
  level/rotation.js        # Pure structure rotation: exact right angles, collisionless scenery otherwise
  level/parts.js           # Part sink, ring points, and pitched roof vertices
  level/natural.js         # Pure tree and rock volumes and their rules
  level/natural-geometry.js # Pure faceted ellipsoid and branch vertices
  level/structures.js      # Shared prism construction
  world/scene-builder.js   # Builds and disposes one stage view from its data
  world/camera-rig.js      # Fixed overview and courtyard follow/zoom camera modes
  world/stage-scenery.js   # Theme table: shared scenery for active and earlier islands
  world/floating-island.js # Faceted grass surface and rocky underside
  world/meadow-model.js    # Central tree, sparse grass, and fallen banner
  world/island-backdrop.js # Earlier island copies and cosmetic clouds
  world/natural-meshes.js  # Shared convex tree/rock mesh batches
  world/forest-model.js    # Forest meshes and cosmetic cutaways
  world/forest-ground.js   # Clearing, paving, grass, and flowers
  world/castle-kit.js      # Low-poly mesh and instance helpers
  world/castle-model.js    # Castle architecture, banners, lanterns, and ivy
  world/kit-views/<type>.js # Visuals for one structure type (towers, barrels, tables, planters, chasm pits, market roofs, trellises, wells)
  world/part-frame.js      # Local frame for drawing parts that carry a yaw
  world/mechanism-views/   # Mechanism visuals by type, with a placeholder fallback
  world/sightline.js       # Camera sightline test and fade shared by occlusion cutaways
  world/kit-decor.js       # Flower clumps and chairs shared by kit views
  world/ground.js          # Stone paving and terrace
  world/backdrop.js        # Noninteractive distant scenery
  world/daylight.js        # Clock-driven lighting and fog
  shadow/geometry.js       # Pure hulls, projections, clipping, and containment
  shadow/query.js          # Multi-light field, isPointSafe, and shared ground polygons
  shadow/render.js         # Analytical polygon presentation
  fx/                      # Goo and short crumbling effect
  ui/copy.js               # Index: builds COPY from ui/copy/ (en-US)
  ui/copy/                 # Player-facing text by namespace; stages/<stageId>.js per stage
  ui/hud.js                # Persistent HUD plus per-stage text and widgets
  ui/hud-widgets.js        # The single list of per-stage HUD widgets (empty for now)
  ui/                      # SVG/CSS interface
  debug/overlay.js         # Development-only diagnostics
  dev/params.js            # Pure development-only URL parameters (?hour=, ?unlockAll=, ?resetSave=)
  dev/carry-over.js        # Pure development-only clock fast-forward and free-position check
tests/                     # Essential logic regression tests
  helpers/level-harness.js # Shared level test harness
  helpers/time-expanded-search.js # Walk-and-clock route search over the harness samples
  levels.contract.test.js  # Checks applied to every registered level
  levels/                  # Per-stage assertions (NN-id.test.js, <id>.test.js for extras)
```

Every level JSON follows schema version 1, documented at the top of `src/level/validate.js`. In development, `src/app/app.js` validates every registered level at startup and shows the full error list on the page and in the console; tests validate the same files. Each error names its path, such as `structures[1].h`. Rejecting unknown keys catches typos, so a change that adds a level field must extend the validator in the same change. Level text is not stored in JSON: stage names come from `COPY.stages[id].name`. `compileLevel` in `src/level/compile.js` is the only way to turn level data into geometry; it applies the `appearance` flags (`cave`, `vault`) that replace checks by id and then `rotationDegrees` through `src/level/rotation.js`. Any finite angle is accepted: multiples of 90 degrees keep exact axis-aligned colliders and covers (width and depth swap only at 90 and 270), while any other angle requires `"collision": "none"` and compiles to scenery whose parts carry rotated vertices and a `yaw`, with no colliders or covers. A blocking diagonal is built from unrotated, axis-aligned segments. Snapshot files in `tests/__snapshots__/` record the compiled geometry of the existing stages and must never be regenerated to hide a change.

Presentation is driven by level data, never by stage id. `theme` (`meadow`, `forest`, or `castle`) picks the ground, models, and, for levels outside the campaign, the distant backdrop through the `THEMES` table in `src/world/stage-scenery.js`. A present `camera` (`focus`, optional `offset`, `verticalSpan`, `horizontalSpan`) gives a fixed overview that always fits the whole span; an absent `camera` keeps the preserved courtyard's follow camera and wheel zoom, and only then does the HUD show the zoom hint. Every campaign stage declares `camera`. `src/app/scene-manager.js` validates, compiles, and builds the earlier-island history for a stage before touching the current one, then disposes the old view and builds the new one through `src/world/scene-builder.js`; everything a stage owns lives below its view root and is released with `disposeObject3D`. Resources shared across stages must set `userData.shared = true` and be disposed by their owner. In development, `globalThis.__halfPastShade` offers `loadLevel(id)`, `levelIds()`, and `memory()` (`renderer.info.memory`) for checking that switching stages does not leak; production builds omit it. Structure-specific visuals live in `src/world/kit-views/<type>.js` (exporting `types` and `build(structure, ctx)`), and per-stage HUD widgets are registered in `src/ui/hud-widgets.js`.

To add a structure piece, create `src/level/kit/<type>.js` exporting `keys` (its required fields), `validate(structure, check)`, and `compile(structure)` built with `createPartSink` from `src/level/parts.js`, and add a test for the piece's essential collision or shadow rule. A piece may also export `appearances` (the `appearance` values it accepts, replacing the default `cave`/`vault`; `[]` accepts none) and may return `voids` from `compile`: rectangles the castle ground cuts out and draws as a drop, never read by the simulation. `check.level` exposes the whole raw level for bounds, exit, and sibling checks, and `check.fail('', message)` reports on the item itself. A `block` is a plain prism up to the absolute top height `h` (floating, passable, and still shadow-casting when `z0 > 0`); a `chasm` collides over its whole rectangle and casts no shadow. A `parapet` is a colliding sill with floating merlons centered along its long axis, so its shadow is a comb; a `market-roof` is a flat slab (no ridge, cosmetic cover only) with posts on one declared edge; a `trellis` casts striped shadows from floating slats and collides only at its four corner posts; a `well` is a low polygonal rim that collides over its bounding square. The file name is the `type`; the registry picks it up automatically. Keep shared helpers outside `kit/`, because every file there is treated as a piece. Any part with the `roof` role receives a pitched ridge.

Clock-driven mechanisms (gates, rotors, awnings, and similar) are pure functions of the unwrapped stage hour; `gate` is the first shipped type. To add one, create `src/mechanisms/<type>.js` default-exporting `{ type, validate(spec, level), evaluate(spec, hour), resolvePlayer?, marks?, pushProbes? }`, where `type` equals the file name, and list instances under `mechanisms` in the level JSON. `validate(spec, level, { registry, kit })` returns en-US messages (the registry adds the path and id) and must reject unknown keys; `level` is raw data, and `registry`/`kit` are the ones validating it. `evaluate` returns `{ parts, colliders, state }`: parts in the compiled part format with `structureId` equal to the spec id, axis-aligned colliders independent of the parts, and a flat state of primitives; the same hour must always yield the same output. A type whose colliders can appear over walkable ground must implement `resolvePlayer` to move the creature out when the hour changes. `marks` lists discrete change hours for the clock dial. A type that pushes the creature should implement `pushProbes(spec, hour)`, returning every `{ from, to }` pair it can produce at that hour (`to` is always the spec's push target); the level tests require each `to` whose `from` is reachable (inside bounds and clear of the other colliders) to fit the creature inside bounds and clear of every collider, and replay each push through `stepSession`. The session combines mechanism parts and colliders with the static ones for shadows, collision, and death, and emits `mechanismChanged` and `pushed`. An optional `src/world/mechanism-views/<type>.js` default-exports `{ type, create(spec, context) }` (where `context.level` is the raw level, for views that dress a referenced structure) returning `{ root, update(state, frame, view), dispose() }` (where `view` is `{ player, deltaSeconds, instant }`, for occlusion cutaways through `src/world/sightline.js`); without it, a placeholder box is drawn per part. Views draw the resolved frame and never interpolate by real time. Shared helpers go in `src/mechanisms/lib/`, outside the registry. Test the type's essential collision, shadow, or push rule with an injected registry (`createMechanismRegistry`).

**Gate (portcullis).** `{ "id", "type": "gate", "x", "y", "w", "d", "h", "openFrom", "openTo", "pushTo", "bars"? }`: an axis-aligned footprint with `w !== d` (the smaller side is the thickness), open while `openFrom <= hour < openTo` in unwrapped stage hours. Closed, it adds one full-footprint collider plus non-collidable metal bar and rail occluders, so its shadow is a lattice with lit gaps; open, it adds nothing. When it closes over the creature, advancing or rewinding, the creature is always pushed to the `pushTo` side (`"+x"`, `"-x"`, `"+y"`, or `"-y"`, on the thickness axis), keeping its lateral coordinate, and the session emits `pushed` (and `died` in the same step when the target is lit). The validator rejects a gate whose push target, from any reachable origin at any closed tick of the window, leaves bounds or overlaps a static collider or another mechanism's collider. Its dial marks are `open` at `openFrom` and `close` at `openTo`. The view raises the bars by a cosmetic lift that ramps only while the gate is still closed (`GATE` in `src/config/mechanisms.js`).

**Awning.** `{ "id", "type": "awning", "x", "y", "w", "d", "z0", "z1", "anchor", "openFrom", "openTo", "transitionHours"?, "posts"? }`: `x`, `y`, `w`, `d` is the fully extended rectangle and `0 < z0 < z1` its floating fabric slab. The fabric is rolled up on the `anchor` edge (`north`, `south`, `east`, or `west`; remember that north is −y) and unrolls toward the opposite edge: the slab is `extent × depth` long (depth is `d` for north/south anchors and `w` for east/west), where `extent` ramps linearly from 0 to 1 over `transitionHours` (default `AWNING.transitionHours`, 0.25) after `openFrom`, stays 1, and ramps back to 0 over the last `transitionHours` before `openTo`; `transitionHours: 0` switches instantly. Either hour may lie outside the stage window. A retracted awning casts no shadow. The fabric never collides and is never cover; `posts: "anchor"` (default) adds two static square wooden posts inset into the anchor-edge corners, the only colliders, identical at every hour, and `posts: "none"` adds none. Posts never stand on the free edge, where their shadow strips could bypass the puzzle. The validator rejects a start circle that overlaps the extended rectangle, and the level tests check start safety with awning fabric shadows removed, so a start can never rely on an awning's detached shadow. Its state is `{ phase, extent }` (`retracted`, `extending`, `extended`, or `retracting`); because `extent` changes every tick of a transition, consumers that only care about discrete changes should compare `phase`. Its dial marks are `open` at `openFrom` and `close` at `openTo`. The view draws striped fabric from the same slab rectangle plus a thin cosmetic roll on the anchor edge (`AWNING` and `AWNING_VIEW` in `src/config/mechanisms.js`).

**Clock hand.** `{ "id", "type": "clock-hand", "pivot": { "x", "y" }, "z0", "z1", "length", "width", "angleAtMidnightDegrees", "degreesPerHour"?, "towerId"?, "cosmeticMinuteHand"? }`: the giant horizontal hour hand of a clock tower, a floating convex slab (`0 < z0 < z1`) that starts at `pivot` and reaches `length` toward its tip, with `width` centered on its axis (no counterweight behind the pivot). Its angle is `angleAtMidnightDegrees + degreesPerHour × hour` on the unwrapped stage hour, normalized to [0, 360), with 0° = east (+x) and 90° = south (+y); the rate defaults to 30°/h (twice the sun's speed) and must satisfy `0 < |degreesPerHour| <= 30` (`CLOCK_HAND` in `src/config/mechanisms.js`), so hours above 24 continue without a jump and the hand always moves within a window. It resolves to one `clock-hand` part whose eight vertices (bottom ring at `z0`, top ring at `z1`) are the analytical occluder: its shadow is a detached blade displaced away from the sun, so the ground right under the hand can be lit. The hand never collides, is never cover, and has no dial marks; its state is `{ type, hour, angleDegrees, nextChangeHour: null }` and therefore changes, emitting `mechanismChanged`, on every tick the clock moves. `towerId`, when present, must name a `tower` structure centered on the pivot whose spire apex (`h + roofHeight`) lies below `z0`; that tower is drawn without its gilded finial and with twelve hour marks on its spire eave (inside the spire volume, sharing the tower's cutaway material). The view rewrites the slab mesh from the resolved vertices on every hour change, so what is drawn is exactly what casts shadow. `cosmeticMinuteHand: true` (default off) adds a purely visual minute hand turning 360°/h from the resolved hour, below the hour hand and inside the mark ring; it never becomes a part, shadow, or collider (`CLOCK_HAND_VIEW`).

**Windmill.** `{ "id", "type": "windmill", "hub": { "x", "y", "z" }, "axisDegrees", "body"?: { "x", "y", "w", "d", "h" }, "blades": { "count", "innerRadius", "length", "width", "thickness" }, "phase0", "rate" }`: a rotor whose sails turn in a vertical plane around a horizontal hub axis that points `axisDegrees` from +x toward +y. Sail `i` sits at `phase0 + i × 360 / count + rate × hour` on the unwrapped stage hour, normalized to [0, 360) before any trigonometry; 0° points along `(sin axis, −cos axis)` on the ground (east for `axisDegrees: 90`) and 90° points up. Each sail is a convex slab of eight real vertices (`innerRadius` to `innerRadius + length` from the hub, `width` across, `thickness` along the axis), so its shadow is projected from every active light (sun and moon) and the ground between sails stays lit. The floating hub is a static box (`WINDMILL.hubRadius`, `WINDMILL.hubDepth`) that also casts shadow. Sails and hub never collide and are never cover; the optional `body` is a grounded axis-aligned prism (`z0 = 0`, top `h`) and the only collider, identical at every hour. Without a body, the mill can stand on kit structures. The validator rejects non-finite numbers, unknown keys, any `collidable` key at any depth, `count` outside 1–`WINDMILL.maxBlades` (8), non-positive sizes, a hub so low that any rotor point dips below `ROTOR.minClearance` (2.4, above the creature; the message names the lowest valid `hub.z`), and `|rate|` above `ROTOR.maxRateDegreesPerHour` (180°/h, where fast-forward strobes); `rate: 0` is valid but reported by `rotorWarnings` in `src/mechanisms/lib/rotor.js`, which nothing surfaces yet. Its state is `{ type, hour, angleDegrees, nextChangeHour: null }` (sail 0's angle) and has no dial marks. The view rewrites each canvas sail from the resolved vertices on every hour change and adds a cosmetic wooden spar per sail; the whole mill fades like tall stonework when it hides the creature from the fixed camera (`WINDMILL_VIEW`).

Tunable constants live in a closed list of domain files under `src/config/`: `world`, `player`, `time`, `sim`, `sun`, `shadow`, `view`, `islands`, `forest`, `castle`, `fx`, `input`, `mechanisms`, `lamps`, `night`, `crt`, `settings`, `flow`, `hints`, `audio`, `graphics`, and `ending` (some are still empty). Add a new constant to the matching domain file and import it from `src/config.js`; each name is exported by exactly one file, and domain files hold only data with no imports. Player-facing text lives in the namespaces under `src/ui/copy/`: `hud`, `screens`, `clock`, `scenes` (legacy per-scene overrides), `debug`, `hints`, `rewind-card`, `save`, and `ending`; import it through `COPY` from `src/ui/copy.js`. Per-stage names, chapters, and hints go in `src/ui/copy/stages/<stageId>.js`, named after the stage `id` in its level JSON, and are collected automatically into `COPY.stages`. Adding a domain or namespace file requires updating this list and the matching index in the same change.

The simulation runs at a fixed 60 Hz step (`SIM` in `src/config/sim.js`): each rendered frame runs zero to five fixed steps through `app/fixed-step.js` and then renders the latest state, so the same inputs produce the same clock, positions, deaths, and completions at any frame rate. Frame time beyond five steps is discarded, and focus loss, tab visibility changes, stage switches, and stage arrival clear the accumulator. Simulation edge actions such as restart apply once, on the first step after they are pressed. The island ascent timer counts simulation time. `VIEW.maxFrameDelta` only limits presentation deltas.

Simulation uses `x`/`y` for the ground and `z` for height. Three.js maps those to `x`/`z` for the ground and `y` for height. Broad collision footprints remain axis-aligned rectangles; shadows can use the actual vertices of convex volumes. Fine masonry, plants, and furniture details use simplified analytical occluders. Ground shadows and safety queries always share the exact resulting polygons.

## Level authoring loop

1. Run `npm run dev` and open the stage with `?preview=<id>`, adding `&hour=13:30` when a specific moment matters.
2. Edit and save `levels/NN-id.json` (or `levels/castle-courtyard.json`). A custom HMR event from the `half-past-shade:level-hot-reload` plugin in `vite.config.js` sends the file to the page, which revalidates it and rebuilds only that stage without a page reload. The clock keeps its hour (clamped to an edited window) by replaying the real session forward, and the creature keeps its position when it still fits clear of colliders and outside the exit; otherwise it returns to `start`. Invalid JSON, an `id` that does not match the file name, or validator errors are logged in the browser console with the `[level-hmr]` prefix, and the previous version stays playable. Saving a stage that is not loaded stores the new version for its next load (F1 or `__halfPastShade.loadLevel`). Edited versions live only in page memory until the next reload.
3. `levels/campaign.json`, created or deleted level files, and JavaScript modules (copy, kit views, config) still trigger a full page reload.
4. Before opening a pull request, run `npm test` (validation, safe start, solution replay, and exploit sweep through the level harness) and `npm run build`.

| Parameter | Effect |
|---|---|
| `?preview=<id>` | Starts on a registered stage, including `?preview=castle-courtyard` |
| `?hour=H`, `H.d`, or `H:MM` | Starts the previewed stage's first load at that hour; a time of day maps past midnight when only that fits the window, out-of-window values are clamped with a warning, and invalid values are ignored with a warning |
| `?unlockAll=1` | Reserved for unlocking every available campaign stage for the session; no effect until saved progress exists |
| `?resetSave=1` | Reserved for clearing the development save before it loads; no effect until saved progress exists |

All four parameters exist only under `npm run dev`; production builds ignore them, and the normal launch always starts on stage 0 without writing campaign advancement into the URL. R, death, F1 stage selection, and the flag ascent always start at the window start. F1 remains the diagnostics overlay.

## Level tests

Level tests run without WebGL or the DOM through one shared harness, `tests/helpers/level-harness.js`. It loads a level with the real `compileLevel` and `createWorld`, samples the world at an hour through `exposureAt`/`isExposed` in `src/game/exposure.js` (the same death predicate `stepSession` uses), and drives `stepSession` one fixed 60 Hz step at a time. Level tests import only the harness, never `src/` directly.

`tests/levels.contract.test.js` generates one `describe` per registered level, campaign stages first and then extras such as the courtyard:

- structural validation with `validateLevel`;
- the start circle inside bounds and clear of colliders, under a static `roof` part when the start policy requires cover;
- an active light at every clock tick of the window (`findUnlitSteps`; a stage whose night has no moon and no lamp fails, without exception);
- the start safe under every active light at every clock tick of the window, statically with every lamp on and without awning fabric shadows (`sampleWorld(fixture, hour, lampMask, { excludeRoles })` drops mechanism shadows by part role), and through a real session that holds time forward to `max` and back to `min` without dying, resetting, being pushed, or moving;
- a free side for every pushing mechanism (`pushProbes`);
- every push replayed through one real `stepSession` tick in each time direction around the pushing mechanism's marks: one `pushed` event with the probe's `from`/`to`, a target inside bounds and clear of colliders, and `died` exactly when the target is lit;
- mechanism frames that match a fresh evaluation at marks, between marks, and at `min`/`max`, whether the clock advanced from `min` or rewound from `max`;
- for campaign stages only: a non-empty `solution` that replays to completion without dying, identical results across two 60 Hz replays, the same solution completing at 30 and 144 frames per second through the fixed-step accumulator with every hour on the tick grid, and a static exploit sweep that runs within budget.

**Start policies.** The default policy (`window`) requires cover and a safe start at every tick. `START_POLICIES` in the harness lists exceptions by id; `first-shade` uses `min-only`: its start is real tree shade with no roof, so only `min` (06:00) is checked, and its per-stage file asserts that the exception is still needed. The preserved `castle-courtyard` uses `until-moonrise`: only the ticks before the first tick with an active moon are checked, because its cloister start, designed against the sun, is exposed to the default moon from about 21:40 to 02:15 and its night behavior awaits a decision. The contract fails if `START_POLICIES` names an unregistered level. Level JSON has no start policy field.

**Writing a `solution`.** Every campaign level stores an ordered `solution` in its JSON. Each step has exactly one operation, plus an optional `"expectPush": true`:

| Operation | Value | Meaning |
|---|---|---|
| `advanceTo` | hour in `(current, max]` | Hold time forward until the clock reaches the hour |
| `rewindTo` | hour in `[min, current)` | Hold time backward until the clock reaches the hour |
| `walkTo` | `[x, y]` inside bounds by the creature radius | Walk straight at full speed until within one tick of the point |
| `interact` | lamp id | One tick with `interact` (no effect until lamps are simulated) |
| `wait` | integer `>= 1` | Idle ticks |

Hours use the stage's unwrapped scale (01:30 in a `{ min: 20, max: 28 }` window is `25.5`). Coordinates are ground-plane `x`/`y`, never camera-relative. Any `died` or `reset` fails the replay; a `pushed` event fails unless its step declares `expectPush`. The replay ends successfully on `completed`, even with steps left (a warning is recorded), so a flag can be touched before its center is reached. Because `advanceTo` can pass the target by up to one frame and `walkTo` stops up to one tick (about 0.08 units) short, keep at least about 0.1 h from danger hours and about 0.2 units from shadow edges, and finish inside the exit rather than on its edge. `solutionFromRoute(staticRoute(fixture, sampleWorld(fixture, hour)))` turns a static route into `walkTo` turning points as a starting draft.

**Per-stage files.** Add stage-specific assertions in `tests/levels/NN-id.test.js` (NN is the campaign stage number, as in the level file name) or `tests/levels/<id>.test.js` for levels outside the campaign, without editing the contract or the harness:

```js
import { describe, it } from 'vitest';
import { LEVEL_TEST_BUDGET_MS, expectNoStaticRoute, loadRegisteredLevel, sweepStaticRoutes } from '../helpers/level-harness.js';

const fixture = loadRegisteredLevel('gatehouse');

describe('stage 02 gatehouse', () => {
  it('has no static route at any sampled hour', () => {
    expectNoStaticRoute(fixture, sweepStaticRoutes(fixture), { hours: 'all' });
  }, LEVEL_TEST_BUDGET_MS.sweep);
});
```

The exploit sweep runs a breadth-first search on a 0.25-unit grid at every 0.25 h sample plus `min`, `max`, mechanism marks (with their neighboring ticks), and sunrise/sunset. A cell is open when the creature fits and its center is safe; moving between neighbors also requires a safe midpoint, so light strips thinner than a cell still block. `expectNoStaticRoute` checks `min`, `max`, or every sample; `expectRouteBand` checks a measured band for single-moment stages. Sampling is an alarm, not a proof: narrow windows need their own assertions.

**Time-expanded search.** `searchTimeExpanded(fixture, options)` in `tests/helpers/time-expanded-search.js` searches (grid cell, clock node) states on the same grid and open-cell rules as the static route: the creature walks between open cells at a fixed hour or stands still while the clock moves one node (5 game minutes by default), which requires its cell to stay safe at every tick in between. Rewinding is allowed unless `forwardOnly` is set; `hourMin`, `hourMax`, `startHour`, `start`, and `goals` restrict the search for guards such as "no route before 18:00" or ablations that remove a structure or mechanism. Every "no route" guard needs a positive control that finds a route in the full stage at the same resolution.

**Time budget.** Per-case timeouts live in `LEVEL_TEST_BUDGET_MS` and are passed to each `it`: 1 s for each validation/start case, 3 s for replay and determinism, 3 s for the sweep (6 s with lamps). The complete `npm test` must stay under 60 s with every campaign stage; when a stage exceeds its budget, speed up the harness (sample cache, polygon bounding boxes, collision masks) or the stage, never remove the check.

**Reading a failure.** Messages name the level, the check, the hour as `HH:MM (decimal)`, and the point, for example `level "forest-entrance" [start-safe] at 06:09 (6.15) point (13.2, -2): start is exposed to light`. Solution failures add the step index, the step, and the reason (`died`, `blocked`, `timeout`, `clock-stuck`, `out-of-window`, `unexpected-push`, `not-completed`, or `max-ticks`).

## Distribution

Vite builds to `dist/` with relative paths (`base: './'`) for itch.io HTML5 distribution. ZIP **the contents of `dist/`**, with `index.html` at the ZIP root. `npm run preview` serves the build locally; publishing is not automatic. Do not commit `node_modules/`, `dist/`, ignored preview artifacts, or secrets. Commits, pushes, and history changes require explicit user authorization.
