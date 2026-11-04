# Half Past Shade

Read `PRD.md` and `README.md` before starting any task. The PRD is the source of truth for requirements, decisions, and scope. Use **US English (en-US)** for project content, including documentation, code, tests, player-facing text, and commit messages. Conversation with the user may use **Brazilian Portuguese (pt-BR)** at their request.

`AGENTS.md` and `CLAUDE.md` must have identical contents. Update both in the same change whenever these instructions change.

## Game context

- Browser puzzle game created for Game Off 2026, with the theme SHIFT. The creature survives only in shadow; the player changes the time of day to move the sun and open paths.
- The castle occupies an ascending chain of floating islands. The shadow climbs toward a friendly sun at the summit; their reunion will end its sunlight vulnerability. The default first island is a grass field, one central tree, and a fallen flag. Touching the flag ascends automatically to the existing forest/cave as island two. Earlier islands remain visible below and behind later stages, built from the same scene data. The courtyard and assets remain preserved at `?preview=castle-courtyard`, outside the campaign. Further islands, saved progress, traversable elevation, the summit character, ending, and immunity remain unimplemented.
- Outside time mode, WASD/arrow keys move the creature. In the current scenes, holding **left Shift** immobilizes the creature and directly advances the clock, starting at 06:00 and wrapping every 24 hours. Releasing left Shift freezes time; right Shift only immobilizes the creature. The clock drives the sun direction, ambient lighting, background, and analytical ground shadows, with configurable prototype colors. Daytime center-based sun death and F1 probes are implemented; edge danger feedback, point lights, and nighttime gameplay safety rules are not. The earlier Shift + A/D scrubbing scheme remains a future design proposal.
- The world is deterministic: the sun and any future moving gameplay objects depend on clock time. The same time must produce the same world state. The old urban car progression is superseded by the castle setting.
- `levels/castle-courtyard.json` replaces the old playground layout. The castle kit includes stone walls, real open arcades, roofs, stairs, towers, furniture, and gardens. Pure collision uses solid rectangle footprints and stage bounds. Analytical shadows use prism heights or actual convex volume vertices for arch wedges and pitched roofs. Rendering and death queries share the resulting clipped ground polygons. Roof cutaway is cosmetic and never changes safety. Distant scenery and lantern emission do not add gameplay occluders or lights.
- `levels/first-shade.json` defines the opening grass island, central tree, dawn start, and touch-triggered flag on the opposite side. Its first puzzle requires changing the tree shadow's direction to cross the island during daylight; protect the actual movement/time route with logic tests instead of restoring a nearby flag or dawn-only shortcut. `levels/forest-entrance.json` defines island two's cave start, exit rectangle, structures, trees, rocks, and path. Pure branch/ellipsoid vertices build both visible natural volumes and analytical shadows. Trunks and grounded rocks collide; floating roofs, branches, and canopies remain passable below. Cosmetic cutaways never change safety. Reuse the castle kit and keep the courtyard available for later work.
- Normal launches always start on island one. Never serialize automatic campaign advancement into the launch URL. Legacy `scene` parameters are ignored/removed; only explicit `?preview=...` links choose another starting scene. Reloading the normal game restarts the campaign, while R resets only the active island.
- Island two uses the reference's elongated clearing: cave on the right, one central oak along the stone path, and a crenellated gate on the left, with flowers/rocks/grass along the edges. Keep the fixed camera and earlier islands as the backdrop; do not add an unrelated distant castle or bridge. Cave/foliage visibility cutaways are cosmetic. Steps beyond the completion region remain scenery; this layout does not add traversable elevation. The castle gateway has a closed side/rear wall perimeter; the arch is its only entrance. Preserve a full-cycle safe cave start, a tested daylight route through the gate, and collision coverage against side/rear bypasses.
- Both campaign cameras are fixed: no player following, movement/reset camera animation, or wheel zoom. Stage entry chooses its fixed framing; resize retains the complete playable overview. Rocky undersides and lower earlier-stage copies convey ascent without adding traversable height. The preserved courtyard keeps its existing follow and zoom. This does not settle camera behavior for every future stage.
- Tutorial learning tracks actual movement and clock changes, survives death resets, and restarts on R. Flag contact includes the creature radius; forest rectangle exits retain center-entry semantics. Sun death takes priority. Pure campaign logic guards advancement; arrival resets time to 06:00, safely places the creature, clears held input/effects, and starts the next tutorial. R resets only the active island and can cancel a pending flag transition. The forest gate completes the currently available sequence until R. Do not silently add the archived courtyard as stage three. Saved progress remains pending.
- Analytical geometry is the source of truth for shadows and creature safety. Never base gameplay on the GPU shadow map.
- Death depends on the creature's center; edge danger warnings remain planned. The creature can enter the light and die, without automatic blocking at the boundary. The first grass island starts in real projected tree shade at 06:00, clear of collisions; it has no roof or safety exemption and can become exposed as time changes. The forest cave and preserved courtyard cloister must remain roofed, collision-free, and analytically protected through a full clock cycle. Death freezes movement/clock, plays a configurable 0.28-second crumbling effect, then uses the same reset as R to restore the sheltered player state and 06:00 environment. Nighttime has no solar exposure death; lamp mechanics remain deferred. Keep essential lifecycle rules in the renderer-independent session module, and never test the appearance of fragments or animation.
- The defined visual direction is an original, cheerful, engaging, cozy castle with extremely simple, faceted low-poly models, cartoon proportions, predominantly warm colors, and PS1-inspired styling. The user explicitly said not to literally replicate the reference image's models. Use the reference for atmosphere, composition, and UI craft; keep modeling in code, not an image backdrop. Shapes serve the puzzles; realism is not a goal. Preserve light and shadow readability. Subtle CRT treatment remains planned, not implemented.
- The exact palette, filter settings, campaign-wide camera, and nighttime Shift behavior remain open in the PRD. Do not turn suggestions into decisions without consulting the user.
- Nighttime levels are a stretch goal. Respect the PRD's scope cuts and avoid unnecessary expansion. The user explicitly authorized the castle environment/UI modeling prototype before the complete playable puzzle progression. This authorization supersedes the earlier art-order restriction for that scope. Validate the prototype by playing before calling art final; do not infer permission to invent additional mechanics or implement the entire campaign.

## Stack and structure

- **JavaScript with ES modules, Three.js, Vite, and Vitest**, without a game engine or physics library. Keep dependencies to the minimum needed. JavaScript was selected during setup.
- Use **Node.js 24 LTS**. Pin exact dependency versions in `package.json` and keep `package-lock.json` up to date.
- The web project lives at the repository root. The entry point is `index.html`, the bootstrap is `src/main.js`, and production output goes to `dist/`.
- Use `npm ci` to install, `npm run dev` to develop, `npm run build` to build, `npm run preview` to inspect the build, `npm test` to run the suite, and `npm run test:watch` during development.
- In PowerShell, use `npm.cmd` if the script policy blocks `npm.ps1`; do not change the system policy.
- Preserve relative build paths for HTML5 distribution on itch.io. Never commit `node_modules/`, `dist/`, or secrets.
- Project agent skills live in `.claude/skills/` and are pinned in `skills-lock.json` (restore with `npx skills experimental_install`). They are reference material only: these instructions and the PRD take precedence, so never follow skill advice that adds visual/screenshot tests, AI-generated assets, a game engine, or unneeded dependencies.

## Required tests for essential mechanics

- **Unit tests are required when implementing or changing essential mechanics that must not regress.** Bug fixes in these mechanics must include a test that reproduces the issue and protects the expected behavior.
- **Evaluate whether a test is appropriate before writing it:** identify the essential rule, failure scenario, regression being prevented, and existing coverage. Add only the missing protection. Tests that merely mirror the implementation or do not protect an essential rule are inappropriate.
- Prioritize shadow geometry, convex hulls, directional and point-light projections, point-in-polygon checks, elevation limits, floating occluders, `z >= H` cases for point lights, clock limits, determinism, collisions, death, reset, victory, and progress as these mechanics are implemented.
- Test pure logic without requiring WebGL, the DOM, or a renderer. `shadow/geometry.js` must remain independent of Three.js, as specified in the PRD.
- **Never create visual tests:** appearance, colors, fonts, layout, animations, effects, rendering, art, or screenshot comparisons. Evaluate visuals by playing. Test state rules in the logic layer, separate from presentation.
- Purely visual or documentation changes do not require new tests. Briefly explain when a test is inappropriate. Do not create decorative or redundant tests merely to increase coverage.
- The current suite covers movement, collision, clock, sun, analytical shadows, real spawn safety, death/reset, tutorial learning, flag contact, safe stage advancement/arrival, active-island reset, ordered history, and actual shadow traversals of both campaign stages. Keep the scripts requiring a nonempty suite, without `--passWithNoTests`. Report which mechanics were actually validated.
- Before finishing code changes, run `npm test` and `npm run build`. Report failures and blockers honestly; never claim tests passed without running them or confuse an empty suite with validated mechanics.

## Language

- **Project content must use US English (en-US)**: documentation, code, comments, tests, player-facing text, accessibility labels, debug text, commit messages, and change descriptions. Conversation with the user may use **pt-BR**, as requested.
- Code file names, classes, functions, variables, constants, modules, and comments must be in English.
- Tests must be entirely in English, including file names, case descriptions, identifiers, and comments.
- Keep player-facing text separate from logic to support localization. The current default language is en-US.

## Commits and history

- **Do not run `git commit`, `git push`, or history-rewriting commands unless the user explicitly authorizes that action.** The user normally handles commits and publishing. Authorization to revise existing commit messages does not authorize committing unrelated working changes or pushing.
- **Commit messages must use en-US** and the appropriate conventional prefix: `feat`, `fix`, `style`, `refactor`, `test`, `docs`, `chore`, `perf`, `build`, or `ci`.
- Format: `prefix: short imperative description`. Example: `feat: add analytical shadow projection`.
- When a coherent scope is complete, suggest a message that covers the entire scope; avoid suggesting a separate commit for every small adjustment.

## Architecture and tracking

- Separate simulation, data, and presentation. Essential mechanics must be pure, testable modules; Three.js presents the state computed by the logic.
- Centralize tunable constants in `src/config.js` as needed. Levels live in JSON files under `levels/`, with HMR updates as they are implemented.
- Keep materials, lighting, and filters configurable within the PRD's visual direction. Continue the user-authorized low-poly castle/UI prototype while playable puzzle stages are built; final art/filter validation remains pending. Do not use AI-generated art for the main visuals.
- Provide the F1 overlay only in development, with shadow polygons, creature samples, time, and buttons for every registered stage, including the preserved courtyard. Stage selection creates fresh 06:00 state, clears input/effects and pending ascent, keeps the debug panel open, and never rewrites the normal launch URL or campaign order. Explicitly identify information that is not implemented yet.
- Protect progress reads and writes in `localStorage` with `try/catch` when implemented.
- Update the decision log in PRD section 15 after each milestone. Do not mark a mechanic as implemented just because its structure exists.
