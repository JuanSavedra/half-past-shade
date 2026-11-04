# Half Past Shade

Read `PRD.md` and `README.md` before starting any task. The PRD is the source of truth for requirements, decisions, and scope. Use **US English (en-US)** for project content, including documentation, code, tests, player-facing text, and commit messages. Conversation with the user may use **Brazilian Portuguese (pt-BR)** at their request.

`AGENTS.md` and `CLAUDE.md` must have identical contents. Update both in the same change whenever these instructions change.

## Game context

- Browser puzzle game created for Game Off 2026, with the theme SHIFT. The creature survives only in shadow; the player changes the time of day to move the sun and open paths.
- Outside time mode, WASD/arrow keys move the creature. In the current test yard, holding **left Shift** immobilizes the creature and directly advances the clock, starting at 06:00 and wrapping every 24 hours. Releasing left Shift freezes time; right Shift only immobilizes the creature. The clock drives the sun direction, ambient lighting, background, and analytical ground shadows, with configurable prototype colors. Daytime center-based sun death and F1 probes are implemented; edge danger feedback, point lights, and nighttime gameplay safety rules are not. The earlier Shift + A/D scrubbing scheme remains a future design proposal.
- The world is deterministic: the sun, clouds, and cars depend on the time of day. The same time must produce the same world state.
- The test yard includes user-requested prototype blocks, canopies, and a covered passage from `levels/test-yard.json`. Pure circle-versus-rectangle collision blocks ground-level parts and leaves elevated roofs passable underneath. Rendering, collision, and analytical shadows share prism data. Roof and wall transparency is cosmetic and never changes their projected shadows. Solar ground polygons use both prism heights, are clipped to the yard, and disappear at night; nighttime probes remain inactive until safety rules are implemented.
- Analytical geometry is the source of truth for shadows and creature safety. Never base gameplay on the GPU shadow map.
- Death depends on the creature's center; edge danger warnings remain planned. The creature can enter the light and die, without automatic blocking at the boundary. The test-yard start is inside the covered passage, defined in `levels/test-yard.json`, and must be beneath a roof, collision-free, and analytically shadowed at 06:00. Death freezes movement/clock, plays a configurable 0.28-second crumbling effect, then uses the same reset as R to restore the sheltered player state and 06:00 environment. Nighttime has no solar exposure death; lamp mechanics remain deferred. Keep essential lifecycle rules in the renderer-independent session module, and never test the appearance of fragments or animation.
- The defined visual direction is an original, cheerful, engaging, cozy world with extremely simple low-poly models, predominantly warm colors, and subtle PS1 and CRT effects. Shapes and proportions should serve the puzzles; realism is not a goal. Preserve light and shadow readability.
- The exact palette, filter settings, final camera, and nighttime Shift behavior remain open in the PRD. Do not turn suggestions into decisions without consulting the user.
- Nighttime levels are a stretch goal. Respect the PRD's scope cuts; do not produce final art before the playable greybox or expand scope unnecessarily. The user-requested procedural character prototype can be evaluated in the test yard before final level art.

## Stack and structure

- **JavaScript with ES modules, Three.js, Vite, and Vitest**, without a game engine or physics library. Keep dependencies to the minimum needed. JavaScript was selected during setup.
- Use **Node.js 24 LTS**. Pin exact dependency versions in `package.json` and keep `package-lock.json` up to date.
- The web project lives at the repository root. The entry point is `index.html`, the bootstrap is `src/main.js`, and production output goes to `dist/`.
- Use `npm ci` to install, `npm run dev` to develop, `npm run build` to build, `npm run preview` to inspect the build, `npm test` to run the suite, and `npm run test:watch` during development.
- In PowerShell, use `npm.cmd` if the script policy blocks `npm.ps1`; do not change the system policy.
- Preserve relative build paths for HTML5 distribution on itch.io. Never commit `node_modules/`, `dist/`, or secrets.

## Required tests for essential mechanics

- **Unit tests are required when implementing or changing essential mechanics that must not regress.** Bug fixes in these mechanics must include a test that reproduces the issue and protects the expected behavior.
- **Evaluate whether a test is appropriate before writing it:** identify the essential rule, failure scenario, regression being prevented, and existing coverage. Add only the missing protection. Tests that merely mirror the implementation or do not protect an essential rule are inappropriate.
- Prioritize shadow geometry, convex hulls, directional and point-light projections, point-in-polygon checks, elevation limits, floating occluders, `z >= H` cases for point lights, clock limits, determinism, collisions, death, reset, victory, and progress as these mechanics are implemented.
- Test pure logic without requiring WebGL, the DOM, or a renderer. `shadow/geometry.js` must remain independent of Three.js, as specified in the PRD.
- **Never create visual tests:** appearance, colors, fonts, layout, animations, effects, rendering, art, or screenshot comparisons. Evaluate visuals by playing. Test state rules in the logic layer, separate from presentation.
- Purely visual or documentation changes do not require new tests. Briefly explain when a test is inappropriate. Do not create decorative or redundant tests merely to increase coverage.
- The test yard already includes movement and unit tests for that mechanic. Keep the scripts requiring a nonempty suite, without `--passWithNoTests`. Report which mechanics were actually validated.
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
- Keep materials, lighting, and filters configurable to validate variations within the visual direction defined in the PRD. Implement final art and filters after the playable greybox. Do not use AI-generated art for the main visuals.
- Provide the F1 overlay from the start of the playable greybox, only in development, with shadow polygons, creature samples, and the current time. Explicitly identify any information that is not implemented yet.
- Protect progress reads and writes in `localStorage` with `try/catch` when implemented.
- Update the decision log in PRD section 15 after each milestone. Do not mark a mechanic as implemented just because its structure exists.
