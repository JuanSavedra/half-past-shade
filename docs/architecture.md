# Architecture

[Back to the README](../README.md) · [Documentation index](README.md)

## Scene data and architecture

`levels/campaign.json` lists the twenty official stages in order, and each one has its file, from `levels/01-leaving-the-cave.json` to `levels/20-crown-keep.json` (see [Current stages](stages.md#current-stages)). `tests/fixtures/levels/` keeps six removed prototype levels and the archived courtyard only as fixtures for generic mechanics tests; they never ship. In development, saving an existing level file rebuilds only that stage (see [Level authoring loop](level-authoring.md#level-authoring-loop)); Vite ignores local preview artifacts. `levels/campaign.json` lists every campaign id in order; campaign stage files are named `levels/NN-id.json`, where NN is the stage number and must equal the id's position in that list. `level/registry.js` discovers those files, exposes the available stages in campaign order, keeps ids without a file pending. `level/select.js` resolves the starting level: only the `preview` parameter selects one, and only in development. `game/campaign.js` holds pure progression over that available order. Earlier-stage scenery derives from the same order rather than an unrelated miniature.

```text
src/
  main.js                  # Bootstrap: legacy URL cleanup, level selection, save store, settings, menu background, audio, screen host, auto-pause, app start, HMR hooks
  app/app.js               # Renderer, persistent objects, input, fixed-step loop, shader precompile, screen views, dispose
  app/settings.js          # Sanitized immutable device settings service with debounced commits
  app/pause.js             # Pure fixed-step gating while paused, auto-pause decisions, resume navigation guard
  app/auto-pause.js        # Browser blur, visibility, and fullscreen listeners that request a pause
  app/scene-manager.js     # Pure stage lifecycle: validated, transactional load/unload by id, view rebuild
  app/dispose.js           # Releases geometries, materials, textures, and instanced buffers
  app/fixed-step.js        # Pure 60 Hz fixed-step accumulator
  app/controller.js        # Synchronous queued dispatch; reentrant events wait for the current effects
  app/effects.js           # Registered ordered effect handlers and isolated failures
  app/gesture.js           # One-time synchronous user gesture port; unlocks the audio engine
  app/quality.js           # Pure automatic render quality ladder (pixel ratio caps, then CRT off) and ?quality=
  app/flow.js              # Pure app screen flow reducer; stateTicks says when a tick can change the state
  app/stage-lifecycle.js   # Pure flow controller: save effects, stage completion, curtain-covered loads, held screens
  app/stage-loader.js      # Pure curtain-covered stage loader (load only when covered, ready after one render)
  app/save-effects.js      # Pure flow profile context and save-effect execution
  app/stage-hints.js       # Progressive hint port for one loaded stage attempt
  app/graphics-recovery.js # Pure WebGL context recovery: suspend, rebuild, restore timeout, loss limit, pause request
  app/fatal.js             # Pure fatal reasons and their player-facing copy keys
  save/storage.js          # The only browser storage access: adapters that never throw, probe, keys
  save/schema.js           # Save schema v1, defaults, sanitization, and migrations
  save/save-store.js       # Load statuses, backup rotation, memory fallback, read-only newer saves
  config.js                # Index: re-exports every domain file in config/
  config/                  # Tunable constants by domain (closed list below)
  game/campaign.js         # Pure order helpers, history, advancement, and active-stage reset
  game/objectives.js       # Flag footprint contact and rectangle-center exit rules
  game/session.js          # Renderer-independent lifecycle, reset, and exit completion
  game/exposure.js         # Pure lighting state at an hour, the single death predicate, and edge exposure
  game/lamps.js            # Pure lamp states from the toggle log, rewind pruning, reach, and toggling
  game/mechanisms.js       # Pure per-stage mechanism frames, state changes, and pushes
  game/progress.js         # Pure profile and progress reducers and derived linear unlocks
  game/events.js           # Session event type names
  game/rules.js            # Pure rule resolution and runtime overrides (immunity)
  game/ending.js           # Frozen completed-session resume for the cinematic ending
  game/hints.js            # Pure progressive hint state (deaths, offers, reveals)
  game/rewind-prompt.js    # Pure one-time rewind lesson and its gate side rule
  mechanisms/registry.js   # Mechanism type registry, level validation, dial marks, output checks
  mechanisms/<type>.js     # One clock-driven mechanism type per file (gate: portcullis with push; awning; clock-hand; windmill; shutter)
  mechanisms/lib/rotor.js  # Pure rotor helpers: unwrapped-hour angle, vertex bounds, authoring warnings
  input/keyboard.js        # Input and focus cleanup
  input/keyboard-state.js  # Pure raw key state; a cleared key stays released through repeats
  input/actions.js         # Pure action resolution: movement, time direction, Hold/Toggle, edges
  input/bindings.js        # Default bindings, overrides, reserved keys, and remapping rules
  input/binding-labels.js  # Binding text for the HUD, hints, prompts, and Options
  input/capture.js         # Pure key and button capture for remapping
  input/gamepad.js         # Shared polling source, read only while a controller may be connected
  input/gamepad-state.js   # Pure controller reading: active pad, dead zones, fresh edges
  input/menu-actions.js    # Pure fixed controller menu navigation with repeat
  audio/engine.js          # Lazy Web Audio engine: gesture unlock, buses, ducking, suspension and approved content loading
  audio/cues.js            # Cue routing metadata only
  audio/dispatch.js        # Pure session and flow changes to audio commands
  audio/mix.js             # Pure gains, trims, crossfades, ducks, and retrigger limits
  audio/ambience.js        # Pure day/night ambience selection from the session sun
  audio/clock.js           # Clock base and direction loop presentation from the resolved time input
  audio/footsteps.js       # Footstep one-shots at animated foot landings
  audio/content.js         # Approved audio asset loading and registration
  player/movement.js       # Pure state and movement
  player/collision.js      # Circle sweeps against solid rectangle footprints
  player/model.js          # Procedural creature and animation
  player/gait.js           # Distance-driven gait phase shared by the model and footsteps
  time/clock.js            # Pure per-stage clock window
  time/sun.js              # Pure sun geometry
  time/moon.js             # Pure moon geometry (lower arc, cosmetic phase)
  time/moon-phase.js       # Cosmetic moon phase offset shared by the sky and the dial
  time/lighting.js         # Pure active lights at an hour (sun, moon, lit lamps) and their directional subset
  level/registry.js        # Campaign order plus discovered levels/NN-id.json files and extras
  level/select.js          # Pure ?preview= level selection (development only)
  level/world.js           # Pure createWorld: compiled level plus light field, clock window, sky (sun, moon), rules
  level/validate.js        # Pure level schema (documented here) and static validator
  level/compile.js         # Pure compileLevel: parts, colliders, cutaway covers, and lamp posts
  level/lamp-post.js       # Pure lamp post part (outside kit/: posts come from lamps[])
  level/kit.js             # Structure kit registry built from level/kit/
  level/kit/<type>.js      # One structure piece per file: keys, validate, compile
  level/rotation.js        # Pure structure rotation: exact right angles, collisionless scenery otherwise
  level/parts.js           # Part sink, ring points, and pitched roof vertices
  level/natural.js         # Pure tree and rock volumes and their rules
  level/natural-geometry.js # Pure faceted ellipsoid and branch vertices
  level/structures.js      # Shared prism construction
  world/scene-builder.js   # Builds and disposes one stage view from its data
  world/camera-rig.js      # Fixed overview and explicit follow camera with eased camera zones
  world/camera-follow.js   # Pure follow target clamp, zone framing (followFraming), and smoothing
  world/stage-scenery.js   # Theme table: shared scenery for active and earlier islands
  world/floating-island.js # Faceted grass surface and rocky underside
  world/meadow-model.js    # Central tree, sparse grass, and fallen banner
  world/island-backdrop.js # Earlier island copies and cosmetic clouds
  world/natural-meshes.js  # Shared convex tree/rock mesh batches
  world/forest-model.js    # Forest meshes, rock dressing on cave walls, and cosmetic cutaways
  world/forest-ground.js   # Clearing, paving, grass, and flowers
  world/castle-kit.js      # Low-poly mesh and instance helpers
  world/castle-model.js    # Castle architecture, garden beds, banners, lanterns, ivy, and murals
  world/mural-view.js      # Wall paintings from level `murals`, modeled in code
  world/garden-view.js     # Castle garden clumps and curbed lawn beds from level `gardens`
  world/kit-views/<type>.js # Visuals for one structure type (towers, barrels, tables, planters, chasm pits, market roofs, trellises, wells, window reveals)
  world/part-frame.js      # Local frame for drawing parts that carry a yaw
  world/mechanism-views/   # Mechanism visuals by type, with a placeholder fallback
  world/lamp-views.js      # Lamp posts and heads; lit or unlit from session.lamps
  world/lamp-light-view.js # Lit lamps' ground pools (minus their analytical shadows) and point lights
  world/sightline.js       # Camera sightline test and fade shared by occlusion cutaways
  world/kit-decor.js       # Flower clumps and chairs shared by kit views
  world/ground.js          # Stone paving and terrace
  world/backdrop.js        # Noninteractive distant scenery
  world/daylight.js        # Clock-driven lighting and fog
  world/night-sky.js       # Camera-relative cosmetic moon disc
  world/ending-view.js     # Reunion staging around the friendly sun
  world/ending-summit.js   # Separate cinematic tower and single tree; fixed reunion framing, no puzzle state
  world/friendly-sun-model.js # Cosmetic friendly sun model
  shadow/geometry.js       # Pure hulls, projections, clipping, and containment
  shadow/query.js          # Multi-light field, isPointSafe, and shared ground polygons
  shadow/render.js         # Analytical polygon presentation: shared fan triangulation, stencil layout
  shadow/night-layers.js   # Pure night layers from the light field: pools, moonlit ground, void clipping
  shadow/style.js          # Pure normal and high-contrast shadow style resolver
  fx/splashes.js           # Cosmetic goo
  fx/crumble.js            # Short crumbling effect
  fx/postprocess.js        # Optional CRT pass, lazy targets, and shader precompile
  fx/crt-shader.js         # Static CRT shader source
  fx/crt-settings.js       # Pure CRT preference, development override, and quality precedence
  fx/shadow-portals.js     # Cosmetic entry/exit pools and creature portal pose
  fx/time-vignette.js      # Advance/rewind tint from the resolved time direction
  fx/interact-prompt.js    # Lamp prompt from the session's nearest-lamp query
  fx/gameplay-feedback.js  # Time vignette and projected lamp prompt over the canvas while a stage steps
  i18n.js                  # Pure supported locales, saved-locale validation, and English catalog fallback
  ui/copy.js               # English catalog composition, translated catalogs, and live COPY binding
  ui/copy/                 # English text by namespace; stages/<stageId>.js per stage; locales/pt-BR.js and locales/es.js
  ui/hud.js                # Persistent HUD plus per-stage text and widgets
  ui/curtain.js            # Persistent parchment curtain and the stage card behind it
  ui/stage-copy.js         # resolveStageCopy: a stage's HUD text from its stage file
  ui/stage-card.js         # Stage name lookup and card labels (Stage N)
  ui/announcer.js          # Visually hidden live region for screen-reader announcements
  ui/graphics-notice.js    # "Restoring" notice while a lost WebGL context is pending
  ui/castle-map.js         # Pure map positions, node states, initial focus, and climb navigation
  ui/clock.js              # Sun/moon dial display, window arc, marks, and limit feedback
  ui/clock-dial.js         # Pure dial angles, window arc, and mark layout
  ui/hint-card.js          # Progressive hint card inside pause
  ui/confirm-dialog.js     # In-game confirmation dialog (Cancel first)
  ui/ornaments.js          # Static SVG ornaments
  ui/menu-background.js    # Static menu image with cosmetic leaves and parallax on title-origin menus
  ui/input-modality.js     # Pointer, keyboard, and controller modality; visible navigation focus (data-ui-focus)
  ui/audio.js              # UI hover and select sounds
  ui/*.css                 # Per-screen parchment styles (victory, pause, hints, options, profiles, castle map, credits, story pages)
  ui/screens/host.js       # Shared screen host: one mounted view, focus memory, live region
  ui/screens/registry.js   # Screen view registry (one view per flow screen)
  ui/screens/views/        # Gate, title, profiles, profile creation, castle map, pause, Options, victory, story pages, reunion, credits, fatal
  ui/screens/              # DOM helpers, menu lists, keyboard menu navigation, remapping panel, victory/fatal adapters
  ui/hud-widgets.js        # The single list of per-stage HUD widgets (hint notice, rewind card)
  ui/widgets/              # Persistent Hint button with optional offer notice, and rewind card
  types.js                 # Shared JSDoc typedefs
  globals.d.ts             # Web-platform globals allowed in pure modules
  style.css                # Interface styles
  debug/overlay.js         # Development-only diagnostics
  debug/perf-probe.js      # ?perf console probe: frame times, renderer counters, quality level
  debug/readout.js         # Pure overlay data: typed debug segments, probe statuses, readout lines
  debug/temporary/        # Removable development-only Shift+1 light immunity
  dev/params.js            # Pure development-only URL parameters (?hour=, ?unlockAll=, ?resetSave=)
  dev/carry-over.js        # Pure development-only clock fast-forward and free-position check
  dev/level-update.js      # Pure development-only level hot-reload check: JSON, id, registry, validation
tests/                     # Essential logic regression tests
  helpers/level-harness.js # Shared level test harness
  helpers/time-expanded-search.js # Walk-and-clock route search over the harness samples
  levels.contract.test.js  # Checks applied to every registered level
  levels/                  # Per-stage assertions (NN-id.test.js, <id>.test.js for extras)
  fixtures/levels/         # Removed prototype levels and the archived courtyard, for generic mechanics tests only
  helpers/fixture-registry.js # Registry over the fixture campaign
  helpers/stage-checks.js  # Shared per-stage helpers: variants, legs, ablations, open hours, crossing width
  __snapshots__/           # Compiled geometry of three fixture levels; never regenerate to hide a change
```

Tunable constants live in a closed list of domain files under `src/config/`: `world`, `player`, `time`, `sim`, `sun`, `shadow`, `view`, `islands`, `forest`, `castle`, `fx`, `input`, `mechanisms`, `lamps`, `night`, `crt`, `settings`, `flow`, `hints`, `audio`, `graphics`, and `ending`. Add a new constant to the matching domain file and import it from `src/config.js`; each name is exported by exactly one file, and domain files hold only data with no imports. Player-facing text lives in the namespaces under `src/ui/copy/`: `hud`, `screens`, `clock`, `debug`, `hints`, `rewind-card`, `save`, and `ending`; import it through `COPY` from `src/ui/copy.js`. Each registered stage's name, chapter, HUD `area` line, canvas `canvas` label, and optional hints go in `src/ui/copy/stages/<stageId>.js`, named after the stage `id` in its level JSON, and are collected automatically into `COPY.stages`; a test fails when a registered stage lacks any required field. `resolveStageCopy(stageId)` in `src/ui/stage-copy.js` reads a stage's copy for the HUD and every stage name lookup; there is no per-scene fallback namespace. The pt-BR and es catalogs in `src/ui/copy/locales/` mirror these namespaces and stage ids; `src/ui/copy.js` composes them with English fallback per key. Adding a domain or namespace file requires updating this list and the matching index in the same change.

`app/flow.js` is the single pure owner of which app screen is active (`boot`, `fatal`, `title`, `profiles`, `profileCreate`, `levelSelect`, `playing`, `paused`, `options`, `departing`, `victory`, `storyPages`, `transition`, `reunion`, `summitDeparture`, `credits`). `reduce(state, event, ctx)` returns the next state and an ordered list of plain effects (profile and progress changes, then `persistSave`, then stage loads, then `clearInput`/`resetFrameTiming` when the simulation starts or stops, then screen-reader announcements) for an impure controller to run; `ctx` carries the campaign order, the final stage id, unlock and profile data, and whether the reunion may be skipped. `isSimulationRunning(state)` is true only while `playing`. Death is not a screen, a new profile sees the opening story and then starts the first stage, a stage that fails to load leads to the fatal screen (see [Graphics context loss](#graphics-context-loss)), quitting from pause never asks for confirmation, and the reunion can be skipped (into the ending pages) only once it has been seen. A transition's `afterLoad` (`reunion` or `endingPages`) opens a resumed ending instead of gameplay. The timed screens' durations, and the curtain and stage card fade times, are `FLOW` in `src/config/flow.js`. `app/stage-lifecycle.js` is the controller that runs the reducer in the game. Each frame the app sends it a `tick` while the state has a timer (`stateTicks`: the `screenTicks` screens `transition`, `reunion`, `departing`, and `summitDeparture`, or a covered handoff in progress; every other screen ignores it, and a flow test enforces that), lets its loader swap stages, steps the session only while the flow says so, sends a `stageCompleted` in the same frame as the session's `completed` event (the flow decides whether it counts), and reports the end of the frame after rendering. It runs the effects in the reducer's order: profile and progress changes through `app/save-effects.js` (see [Saved progress](#saved-progress)), `persistSave` as an immediate `commitIfDirty`, so a completion is written before the victory card appears, then `startStage` through `app/stage-loader.js`, which closes the curtain, builds the stage only once it covers the screen (`FLOW.curtainCloseSeconds`), and dispatches `stageReady` only after that stage has been rendered once behind it. A failed load dispatches `stageFailed`, which the flow turns into the fatal screen (a message and a reload button). When a campaign stage becomes ready, the active profile's map cursor (`lastStageId`) moves to it without a write of its own. Restart and interact presses made while the session does not step (victory card, curtain) are dropped, and arrival clears them. The shared screen host in `ui/screens/host.js` mounts click-to-play, title, profile selection and creation, the castle map, pause, Options, victory, reunion, credits, and fatal views, and skips rendering while a viewless gameplay screen has no menu to update. The lifecycle uses `app/controller.js` and `app/effects.js` for synchronous queued events, fresh save context, and ordered isolated effects; screen presentation is notified after saving. Implemented menus freeze the session and decorative animation. Every screen in the lifecycle's `HELD_SCREENS` list now has a view, so its held-screen fallback (a menu screen without a view keeps the loaded stage stepping and holds the flow timer) runs only for hosts that register no views, such as tests.

## Night presentation

The playable island draws the active analytical light field: a silver overlay marks moonlit ground, directional shadows stay dark, and amber lamp pools cut out each lamp's own shadows. Reach polygons circumscribe the lethal disc and clip to the stage bounds; every layer leaves chasm voids empty. Stencil bits keep shadows from darkening twice and overlapping lamp pools from adding brightness. Each lamp has a thin reach rim. Earlier islands retain their existing shadow-only backdrop renderer.

Sun and moon use separate, permanently attached directional lights driven only by the active session lights. Lamp point lights remain attached and change intensity, with a short cosmetic range to preserve their safe shadow wedges. No GPU shadow map feeds presentation or gameplay. A camera-relative moon disc sits behind the scene, shares its cosmetic phase with the dial, and disappears when the moon is inactive. Stage unload clears it; all stage buffers are disposed by the scene builder. `NIGHT_VIEW` centralizes the prototype night palette and intensities; sky and ambient keyframes remain in `DAYLIGHT`. The active island owns stencil bits 0–2 (directional shade and outlines, a lamp's own shadow mask, lit pools); earlier islands write whole values from `BACKDROP_STENCIL_BASE` (8) upward. Final palette approval remains pending; performance is covered in [Performance](performance.md).

## Saved progress

Progress is saved per browser in `localStorage`, as one JSON document under `backlabs.half-past-shade/save`; `npm run dev` uses the `backlabs.half-past-shade.dev` namespace instead, so development never touches a production save opened on the same `localhost` origin (`npm run preview` uses the real key). Every write first copies the previous valid document to `…/save.bak`; an unreadable main document is copied to `…/save.corrupt` (up to 64 KB) and replaced by the backup or by defaults. The document has a `schema` and a `version` (`SAVE_VERSION`, 1), three named profile slots (`slots`, identified by index, with `activeSlot`), and device-level `settings` (`locale`, `shiftMode`, four volumes, `highContrast`, `crt` where `null` follows the build default, `hintNotice`, and binding overrides) that survive profile deletion. Each profile has a name (empty names become `Shade 1`–`Shade 3` by slot, at most 16 characters; anything that displays it must use `textContent`), timestamps, a castle-map cursor (`lastStageId`), `stages` keyed by stage id (unknown ids are kept, so cutting a stage never loses data), and boolean `flags` (`reunionSeen`, `campaignComplete`, `endingSeen`, `rewindCardSeen`, `chapterInterludeSeen`, and `finalPagesSeen`). No clock, position, or mid-stage state is ever saved.

- `src/save/storage.js` is the only module that touches browser storage. Its web adapter never throws, even when reading `localStorage` itself raises a `SecurityError`, and reports `unavailable`, `quota`, `security`, or `unknown`; `createMemoryStorageAdapter` is the fallback and the test double.
- `src/save/schema.js` sanitizes every loaded document field by field (only pattern-checked dynamic keys, so `__proto__` is never copied) and owns `migrateSave` with the sequential `MIGRATIONS` table, empty in v1. Any incompatible format change must increment `SAVE_VERSION` and add `MIGRATIONS[previous]` with a test; a new flag or stage id needs no migration.
- `src/save/save-store.js` (`createSaveStore`) loads once at boot with a status of `fresh`, `loaded`, `migrated`, `recovered-backup`, `corrupt-reset`, `newer-version`, or `memory-only`. `update(reducer)` changes only memory; `commit()` and `commitIfDirty()` write. Unreadable storage, storage that cannot be written, or a failed write switches to memory for the session without retries; a document from a newer game version loads read-only and no key is ever written. The bootstrap in `src/main.js` flushes pending changes when the page is hidden (`visibilitychange`, `pagehide`) and logs the load status in development. Consumers write at meaningful moments (profile changes, stage completion, settings after a short debounce), never every frame.
- `src/game/progress.js` holds the pure reducers (`createProfile`, `selectProfile`, `renameProfile`, `deleteProfile`, `recordStageComplete`, `setLastStage`, `setFlag`, `updateSettings`), which return the same reference when nothing changes, and the derived queries (`getActiveProfile`, `listProfiles`, `isStageUnlocked`, `listUnlockedStages`, `countCompletedStages`, `continueStageId`). Unlocking is never stored: the first stage, every completed stage, and the stage after a completed one in the current campaign order are unlocked.
- `src/app/save-effects.js` connects the flow reducer: `profileFlowContext(save, order)` builds the profile part of its context (profile ids are `slot-0`–`slot-2`), and `runSaveEffects(store, effects)` applies `createProfile` (the chosen slot, or the first empty one), `selectProfile`, `deleteProfile`, `recordCompletion` (completion plus the map cursor), `markCampaignComplete` (idempotent `campaignComplete` and `endingSeen` flags), and `markReunionSeen`, then commits on `persistSave`. The rewind lesson writes `rewindCardSeen` directly through the store.

To clear the save while testing, open the developer tools' Application → Local Storage panel and delete the `backlabs.half-past-shade.dev/…` keys (or the production keys for `npm run preview`), or load the development build once with `?resetSave=1`. In development, `__halfPastShade.save` exposes the store and the progress reducers for manual checks.

The simulation runs at a fixed 60 Hz step (`SIM` in `src/config/sim.js`): each rendered frame runs zero to five fixed steps through `app/fixed-step.js` and then renders the latest state, so the same inputs produce the same clock, positions, deaths, and completions at any frame rate. Frame time beyond five steps is discarded, and focus loss, tab visibility changes, stage switches, and stage arrival clear the accumulator, and the accumulator does not run while the victory card or the curtain is up. Simulation edge actions such as restart and interact apply once, on the first step after they are pressed, so one press never toggles a lamp twice on a slow frame. `VIEW.maxFrameDelta` only limits presentation deltas.

Simulation uses `x`/`y` for the ground and `z` for height. Three.js maps those to `x`/`z` for the ground and `y` for height. Broad collision footprints remain axis-aligned rectangles; shadows can use the actual vertices of convex volumes. Fine masonry, plants, and furniture details use simplified analytical occluders. Ground shadows and safety queries always share the exact resulting polygons.

## Graphics context loss

The app listens for `webglcontextlost` and `webglcontextrestored` on the canvas and feeds them to the pure reducer in `app/graphics-recovery.js`. While the context is lost, every frame returns early: no input is read, the session does not step, the flow receives no `tick` (so the curtain, loader, and reunion timers hold), and nothing is drawn. A loss during `playing` dispatches `pause`; on any other screen nothing is dispatched, because `pause` on the pause screen would resume the game. A discreet notice (`COPY.graphicsRestoring`) stays up until the context returns. On restore, `sceneManager.rebuildView()` builds a new view for the same level, compiled data, world, and history, without validating or compiling again; the session, hints, and ending state carry over, and the player resumes from the pause menu. The context must come back within `GRAPHICS.restoreTimeoutSeconds` of visible frames (each frame counts at most `GRAPHICS.maxTickSeconds`, so hidden tabs never time out), and a page load tolerates `GRAPHICS.maxContextLosses` losses; past either limit, or when the rebuild fails, the loop stops and the flow goes to `fatal` with `contextLost`. Every fatal reason shows its own message on the single fatal screen (`fatalCopyKey` in `app/fatal.js`) with a reload button; when no WebGL context can be created at all, `createApp` mounts the same screen directly, since the flow never starts. In development, `__halfPastShade.loseContext()` and `__halfPastShade.restoreContext()` simulate a loss and a restore.
