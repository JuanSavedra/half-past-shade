# PRD — Half Past Shade (Game Off 2026)

> Product requirements document for guiding development in Claude Code.
> Status: draft v6 — November 4, 2026. **Castle setting and cartoon low-poly PS1 direction defined; two floating opening islands, flag-driven ascent, and earlier-island scenery implemented; courtyard preserved; remaining campaign pending** (see sections 2 and 9). All project content uses **US English (en-US)**.

---

## 1. Jam context

| Item | Value |
|---|---|
| Jam | GitHub Game Off 2026 — https://itch.io/jam/game-off-2026 |
| Theme | **SHIFT** |
| Submission deadline | **December 1, 2026, 1:37 PM PST = 6:37 PM Brasilia time** |
| Internal submission target | November 29 (leave a two-day buffer) |
| Voting | By participants, through January 1, 2027 |
| Judging categories | Overall, Gameplay, Graphics, Audio, Innovation, Theme Interpretation |

### Mandatory rules

- The source code must be in a **public GitHub repository**, pushed before the deadline.
- The game must be **submitted on the jam's itch.io page**.
- **AI use:** this year's submission form will include an AI disclosure field. The organizer said it might include levels distinguishing no AI, some assistance, and mostly AI-made work. Community members have requested filters to separate AI-made games. **Code written with Claude Code counts as AI assistance and must be disclosed.** Avoid AI-generated art, as it could affect Graphics votes (see section 9.4).

### Theme interpretation

The theme works on three levels, supporting Innovation and Theme Interpretation:

1. **The Shift key:** it controls time.
2. **Time shift:** the player moves the sun across the sky.
3. **Shifting shadows:** paths open and close.

The jam page suggests night-shift horror and games about moving between worlds as inspiration. Many entries may take those approaches; Half Past Shade deliberately takes a different direction.

---

## 2. Product vision

**Pitch:** you are a little creature made of shadow that survives only in the dark. You cannot move a shadow wherever you want, but you can move the sun.

**Player fantasy:** "I control the day." Each level is a puzzle of space and time, in which the player stretches, shrinks, and rotates shadows to build a path to the exit.

**Tone and world identity:** cheerful, engaging, and cozy, with the feel of an old puzzle game. The setting is an original world whose shapes and rules serve the intended experience. Proportions, architecture, and colors can be invented; realism is not a goal.

**Castle story (user decisions, November 4):** the shadow ascends an unconventional castle whose sections occupy separate floating islands, eventually reaching a friendly little sun at the summit. Joining the sun ends the shadow's vulnerability to sunlight. Island one is a simple grass field with one central tree and a fallen flag; touching the flag ascends to island two, the existing cave/forest entrance. Each later stage shows earlier islands below and behind it, so the world accumulates along the journey. The first-to-second transition and earlier-island presentation are implemented. The warm courtyard remains preserved for future reuse; the remaining campaign, summit character, ending, and sunlight immunity remain planned.

**Design pillars**

1. **One mechanic, explored deeply.** Everything follows from "Shift changes time → shadows change."
2. **Instant readability.** Players should distinguish light and shadow in under one second.
3. **Low-cost failure, quick retries.** Restarting a level takes less than 0.5 seconds.
4. **Determinism.** The entire world is a function of clock time. Same time, same state, without randomness.

**Reference and differentiation:** Schim (2025) already features a shadow creature that jumps between shadows. Half Past Shade's distinguishing feature is **controlling the sun and time of day**, which must be clear from the first level.

**Audience:** jam players and judges. They play each game in the browser for 5–15 minutes, without a long tutorial.

**Target playtime:** 15–25 minutes to complete the 12 main levels.

---

## 3. Technical constraints (decided)

| Decision | Value |
|---|---|
| Language | JavaScript, selected during setup |
| Rendering | **Three.js** (library, not engine) |
| Build | Vite → static site |
| Platform | **Browser (HTML5)**, because browser games in jams receive more ratings |
| Delivery | Build ZIP uploaded to itch.io as HTML5; GitHub Pages is optional |
| Engine | None. Do not use Babylon, PlayCanvas, or similar engines. |
| Extra dependencies | Keep to the minimum needed. Physics is **not** required. |

---

## 4. Core mechanic

### 4.1 Game loop

1. The level starts with the creature in shadow and the exit visible elsewhere.
2. The player observes and plans.
3. **Outside time mode:** move the creature with WASD or arrow keys.
4. **While holding left Shift:** enter time mode. In the current scenes, the creature stays still and the clock advances directly while the key is held. The earlier A/D (or ←/→) forward/backward scrubbing scheme remains a future design proposal.
5. If the creature's center enters the light, it **crumbles** and the level restarts.
6. Reaching the exit door without touching light completes the level.

### 4.2 Key source of tension

**The shadow containing the creature also moves when time changes.** Advancing time to open a path can expose the creature where it stands. Much of the level design revolves around this: the player must advance time in stages, walk, advance again, and go back.

### 4.3 Time

- Time **only changes when the player changes it**. Outside time mode, the world freezes, except for decorative animations such as leaves and birds.
- **Current clock prototype (requested November 4):** start at 06:00; hold left Shift to advance at a configurable constant rate (initially one in-game hour per second), release to freeze, and wrap every 24 hours. R resets to 06:00. Right Shift retains immobilization without advancing time. A circular dial shows opposite sun/moon icons orbiting with the clock, without numeric time or text underneath. Numeric simulation time remains available only in the development F1 overlay. The clock also controls the world sun direction, ambient lighting, background, and analytical ground shadows. Solar shadow polygons exist during daytime only and are restored at the next sunrise. This cycle does not implement nighttime levels or decide nighttime gameplay lighting rules.
- Each level defines `timeMin`, `timeMax`, and `timeStart`. Restricting the time window is a puzzle-design tool.
- Scrubbing speed is configurable. Suggestion: one in-game hour per second, accelerating while the key remains held.
- **Optional:** Shift + mouse wheel for fine control.

### 4.4 Sun model

- Daytime runs from 6:00 AM to 6:00 PM, with `t = (hour − 6) / 12` ranging from 0 to 1.
- **Azimuth:** east to west, with a per-level rotation (`sunAzimuthOffset`).
- **Elevation:** `elev = maxElev · sin(π · t)`, clamped to at least `minElev` (suggestion: 8°). Without this limit, shadows become infinitely long near the horizon.
- **Shadow length** for an object of height h: `h / tan(elev)`.
- **Visuals:** light and sky color and intensity change with the time of day to convey "I changed the time," within section 9's warm, cozy direction. Transitions can be stylized; they do not need to reproduce real daylight colors.
- **Implemented castle-courtyard lighting:** a pure sun model supplies direction and elevation from the clock, using a configurable 65° noon peak, 8° daytime minimum, and azimuth offset. Presentation interpolates configurable lighting keyframes, including ambient sky/ground colors, direct sunlight, and background. Direct sunlight fades out at sunset; ambient illumination preserves visibility at night. Releasing left Shift freezes the environment immediately, and reset restores dawn. Analytical ground shadows use the same sun direction (section 6.2), and sun exposure death uses those polygons. GPU shadows, edge danger feedback, and moonlight mechanics are not implemented. The colors and intensities are temporary prototype settings pending section 9.3 validation.

### 4.5 Death

- Death is determined by the creature's **center**.
- Four edge samples (at about 0.6 times the radius) control a visual and audio **warning**, such as smoke and sizzling, when the edge touches light.
- An optional tolerance of about 0.1 seconds before death can compensate for edge imprecision. This is tunable.
- **Implemented prototype (requested November 4):** immediately begin death when the center is outside every analytical shadow during daytime, without automatically blocking movement at shadow boundaries. Edge probes do not cause death. The user requested a very quick crumbling animation: small procedural fragments replace the model for a configurable **0.28 seconds**, followed by an automatic restart. Movement and clock input freeze during this interval. The original melting/smoke presentation is superseded by crumbling for this prototype; smoke and edge danger feedback remain unimplemented. No exposure tolerance is currently applied.
- Each scene defines its `start`: the default grass island starts at (-20, 2.5) in the central tree's actual projected 06:00 shade; island two starts in its cave at (13.2, -2); the preserved courtyard starts in its west cloister at (-8, -8). All starts are collision-free and analytically shaded at dawn. The cave and cloister also have full-cycle protection, verified by tests. The grass island deliberately has only its tree: advancing time can expose the start. Do not add an invisible shelter or exempt it from normal sun death.
- Automatic reset and R use the same logical reset path: restore the sheltered position, heading, traveled distance/movement state, 06:00 clock, sun, shadows, and alive state. Presentation clears fragments/splashes and restores character animation. Both campaign cameras remain fixed; only the preserved courtyard restores camera follow. R also works during death. The state lifecycle and timer live in `game/session.js`, without Three.js or the DOM, with essential-rule tests; appearance has no automated tests.
- Without the sun there is no solar exposure death. This does not implement lamp safety or decide the stretch-goal nighttime mechanics.

### 4.6 Controls

| Action | Key |
|---|---|
| Move | WASD / arrow keys |
| Advance time while standing still (current scenes) | Hold left Shift |
| Immobilize without advancing time (current scenes) | Hold right Shift |
| Time −/+ (future proposal) | Shift + A/D or ←/→ (optional: mouse wheel) |
| Restart level | R |
| Pause / menu | Esc |
| Debug: show shadow polygons and rays | F1 (development builds only) |

**Accessibility:** an option to toggle Shift instead of holding it; adjustable time-scrubbing speed.

### 4.7 Opening islands and ascent (implemented November 4)

The default campaign starts with `levels/first-shade.json`: a flat grass island, one central low-poly tree, and a fallen banner on the opposite side from the creature. The creature begins in the tree's real dawn shadow at (-20, 2.5); the flag is at (20, -2.5). The player alternates movement and time control to bring the broad canopy shadow inward, turn it around the tree, and stretch it east toward the banner in the afternoon. The flag is a nonblocking objective: the creature's circular footprint touching its trigger radius completes the island. Sunlight death takes priority over flag contact. Pure tests protect failure of a direct 06:00 walk and a full daylight traversal using actual movement, shadow queries, and clock changes; the former nearby-flag movement-only route is superseded.

Completion freezes movement/time, briefly fades the view, then enters the existing `levels/forest-entrance.json` as island two. Arrival creates a fresh 06:00 session in the cave, clears held keys and cosmetic effects, and resets character animation. R resets only the active stage and can cancel the flag fade before ascent. Death never advances the campaign.

Both islands have fixed orthographic overviews and faceted rocky undersides, surrounded by cosmetic clouds. Player movement, death, reset, and wheel input do not move or zoom the camera. Stage entry selects its fixed framing; viewport resizing keeps the playable overview.

The forest backdrop displays an actual smaller copy of island one, lower and farther away: the same island surface, central tree, fallen flag, and analytical shadows, without a player. The ordered campaign list supplies earlier-stage scenery; it is not an unrelated decorative landscape. Earlier islands have no gameplay colliders or safety queries in the active stage. Geometry remains deterministic and the current island uses local ground height; this does not add stairs, falling, or traversable vertical terrain.

The user removed tutorial cards and their learning system, along with idle/movement/time/death/completion status messages. Location headings and keyboard controls remain. The forest's rectangular gate still completes when the creature's center safely enters. Its completion ends the currently available two-stage sequence until R; the courtyard is preserved separately, not automatically selected as stage three. Saved progress and the remaining castle stages are pending.

Essential tests cover actual dawn spawn safety and traversal to the flag, footprint contact, exposed-goal failure, guarded advancement, fresh forest arrival, active-stage reset, canceling pending advancement, and ordered earlier-stage history. Existing full-cycle cave safety and forest traversal coverage remain. No visual tests are used.

---

## 5. Castle objects and mechanics

The castle replaces the former playground and the earlier urban setting. Main-stage art uses simple, faceted, cartoon low-poly models with a PS1-inspired feel. Cars and the urban progression are superseded; no replacement moving-object mechanic is assumed.

| Object | Analytical model | Role |
|---|---|---|
| Curtain wall, pier, stair, planter | Grounded rectangular prism | Casts a shadow and blocks ground movement |
| Gallery roof | Convex pitched volume above the ground | Detached ground shadow; passable underneath |
| Stone arch | Individual convex wedge volumes and solid piers | Keeps the arch opening clear for movement and sunlight |
| Tower and spire | Faceted convex volumes | Large architectural shadows and castle silhouette |
| Table, barrel, bench, chair | Simplified solid footprints and convex/prismatic occluders | Courtyard props with collision and shade |
| Flower cluster | Simplified floating occluder | Small decorative ground shadow |
| Banner, ivy, lantern details | Cosmetic geometry | Atmosphere; lantern emission does not create a gameplay light |
| Distant hills and turrets | Noninteractive backdrop | Suggests the larger castle world without affecting gameplay |

**Preserved courtyard:** `levels/castle-courtyard.json` defines the rectangular courtyard bounds, sheltered start, architecture, and prop placements. `castle-layout.js` generates renderer-independent parts, convex vertices, and solid footprints. Presentation uses that data for the main architectural volumes, with decorative masonry and furniture details modeled on top. Every ground shadow and safety query uses the same resulting analytical polygons. Fine decorative details use simplified occluders, not GPU shadow maps.

The courtyard player starts inside the west cloister at (-8, -8). Unit tests verify that the actual spawn is beneath a roof, clear of solid footprints, and protected through a full clock cycle. The modeled stairway and distant towers are scenic at this stage; traversable elevation and castle-stage progression remain future work.

**Current grass island:** `levels/first-shade.json` defines the first floating surface, one central tree, initial shade, and fallen flag. Its natural volumes use the same pure tree compiler as the forest, without adding rocks, a roof, or castle architecture. The flag is an objective, not a sun shelter.

**Second island:** `levels/forest-entrance.json` defines the user's new reference layout: a narrow, elongated island with the cave on the right, one central oak along the broad paved route, and an open crenellated gate on the left. Rock banks, flower clusters, ivy, banners, and lanterns belong to the current island. The previous islands remain the backdrop; the reference's distant castle and bridge are deliberately omitted. Connected side and rear walls enclose the gate area; entering through the arch is the only route inside. The gate's decorative stairs sit beyond the completion region and do not add traversable height. Surface size, paving around the cave/gate, and garden placement derive from scene data rather than the old clearing's coordinates.

`forest-layout.js` reuses the castle compiler and generates pure faceted branch/ellipsoid vertices. The same convex volumes build visible trees/rocks and analytical shadows. Trunks and grounded rocks have conservative solid rectangular footprints; branches, floating cave cover, and elevated canopies remain passable below. Camera sightlines selectively fade occluding cave stones/rocks and canopy batches; attached rock vegetation follows its rock's opacity. Those presentation bounds never affect collision, sun projections, or safety. Cosmetic grass, flowers, ivy, banners, lanterns, and distant scenery never establish safety. Essential tests protect the actual cave start throughout the clock cycle, the open gate versus its solid piers, and a complete traversal to the gate at 06:00 with the single central oak. The shared castle kit and preserved courtyard remain reusable.

### 5.1 Nighttime levels (stretch goal, only if time permits)

- Streetlights are **point lights** with a range radius. The geometry reverses: shadows point away from each light.
- **Safety rule:** a point is safe if, for **every** lamp that reaches it, it is in the shadow of some occluder. Outside every lamp's range, it is dark and safe.
- **Open question:** what does Shift do at night? Proposals, in order of preference:
  1. Time remains controllable, and lamps turn on and off at fixed times ("the plaza lamp turns off at 2:00 AM").
  2. Car headlights act as moving lights tied to the clock.
  3. The moon acts as a second, weaker sun.

---

## 6. Technical architecture

### 6.1 Source of truth: analytical geometry, not the shadow map

**Decision:** gameplay **does not** depend on the GPU shadow map. It uses geometry computed from the same occluder data. Reasons:

- Shadow maps have aliasing, acne, and bias settings, so visible shadows and gameplay logic could disagree ("I was in the shadow!").
- Analytical geometry is exact, inexpensive, and testable with unit tests.

**Ground shadow of an occluder under directional light** (sun horizontal direction `s`, unit length, pointing toward the sun, at elevation `elev`):

```text
 offset(z) = -s * (z / tan(elev))
 shadow    = convexHull(base + offset(z0) ∪ base + offset(z1))
```

When z0 = 0, this joins the footprint with its offset copy.

**Ground shadow under point light** (lamp at position `L`, height `H`; valid only for z < H):

```text
 project(P, z) = L_xy + (P_xy - L_xy) * H / (H - z)
 shadow        = convexHull(project(vertices, z0) ∪ project(vertices, z1))
```

**Gameplay query:** the creature is in shadow when its point is inside any shadow polygon (point-in-polygon). As an equivalent verification method, cast a ray from the point toward the sun against the occluder boxes.

### 6.2 Shadow rendering

| Option | Pros | Cons |
|---|---|---|
| **A. Analytical polygons drawn on the ground** (recommended) | Match gameplay completely; easy to style with crisp edges, solid colors, and outlines | Do not cast shadows onto other buildings' walls |
| B. Three.js shadow map (DirectionalLight) | Realistic appearance with little setup | May diverge from logic; the shadow camera must cover long late-afternoon shadows |
| C. Hybrid | A on the ground + B to add volume to objects (ground uses `receiveShadow = false`) | More tuning work |

**Recommendation:** start with A. After the playable greybox, consider C only if it helps volume and readability within section 9's visual direction.

**Implemented castle-courtyard shadow prototype:** option A. Pure `shadow/geometry.js` computes convex hulls of both prism-height projections, clips them to the yard, and supplies boundary-inclusive point-in-polygon queries without Three.js. `shadow/query.js` builds the solar shadow field from every structure part, including floating roofs. The field is cached while the shared sun state is unchanged. `shadow/render.js` draws those exact convex polygons in one reusable ground batch with configurable translucent shading and a stencil mask that shades each ground pixel once, preserving paving detail at overlaps. The 8° sun elevation minimum prevents unbounded daylight projections. Solar shadows are present from 06:00 to before 18:00, disappear at night, and restore on sunrise/reset. Structure transparency does not affect the field. Convex volume vertices keep individual arch openings and pitched roof ridges accurate. There are no shadows on walls or the creature, and no GPU shadow map. The same polygons determine center-based daytime death. F1 shows world-space polygon outlines, center/edge shadow probes, and the alive/crumbling state; nighttime probes are inactive and edge danger feedback remains pending. Geometry, containment, clock, and death/reset behavior have unit tests; appearance has no automated tests. Point-light projection remains deferred with nighttime mechanics and has not been implemented or tested.

### 6.3 Camera

- **Opening islands, user decision November 4:** fixed angled orthographic overviews frame the current playable island and its rocky underside. No player following, movement/reset camera animation, or wheel zoom. Stage entry selects the island's framing; resize retains the overview. Cave and canopy cutaways reveal the creature without affecting geometry or safety. Earlier islands are smaller and lower in the forest backdrop.
- The archived courtyard retains its angled orthographic overview, restrained follow, and wheel zoom. The campaign-wide final camera remains open.
- Architecture uses low foreground parapets, open arcades, and a roof cutaway when the player is underneath. Cutaway opacity is presentation only and never changes collision or safety.
- Preserve the ability to locate the character in shadow and keep readable ground boundaries. Avoid realism-driven proportions that compromise puzzles.

### 6.4 Level format (JSON)

The default stage is `levels/first-shade.json`; its flag ascends automatically to `levels/forest-entrance.json`. `?preview=forest-entrance` explicitly previews island two, including island one's backdrop. `?preview=castle-courtyard` selects the preserved prototype outside the campaign. Normal launches always start at island one; legacy `scene` parameters are ignored and removed. Ascending no longer writes a stage identifier to the normal game URL, so a reload cannot accidentally resume island two. All use Vite reload support. The courtyard format remains:

```json
{
  "id": "castle-courtyard",
  "name": "The Sunlit Court",
  "bounds": { "minX": -16.5, "maxX": 16.5, "minY": -11.5, "maxY": 13 },
  "start": { "x": -8, "y": -8 },
  "structures": [
    { "id": "cloister", "type": "tunnel", "x": -8, "y": -8, "w": 6.4, "d": 6, "clearance": 5.5 },
    { "id": "archway", "type": "arch", "x": -8, "y": -5.1, "w": 6.4, "d": 0.85, "spring": 2.6, "radius": 2.5, "ring": 0.55 }
  ],
  "banners": [],
  "lanterns": [],
  "ivy": []
}
```

The compiler also supports walls, decorative stairs, roofs, towers, tables, barrels, and planters. Rectangular bounds constrain the full player circle and clip shadows. The forest adds `exit`, `path`, `trees`, and `rocks`. Campaign islands also define their surface radii, cliff depth, and deterministic seed. A flag exit uses `kind: 'flag'`, ground coordinates, and a contact radius; forest gate rectangles retain center-entry semantics. `game/campaign.js` owns the ordered two-stage sequence and safe advancement, while `world/level.js` compiles pure gameplay worlds. Direct preview selection uses the explicit `preview` query parameter. Per-stage time limits, the remaining stage transitions, menus, and saved progress remain pending.

### 6.5 Suggested repository structure

```text
/src
  main.js            // Bootstrap and loop
  config.js          // Tunable constants: speeds, radii, tolerances
  time/clock.js      // Current time, limits, scrubbing
  time/sun.js        // Time → azimuth, elevation, light color
  world/level.js     // Load JSON and instantiate occluders
  world/occluders.js // Types and positions as functions of time
  shadow/geometry.js // Convex hulls, projections, point-in-polygon; pure and testable
  shadow/query.js    // isInShadow(point, time)
  shadow/render.js   // Draw ground polygons
  player/creature.js // Movement, footprint collisions, sampling, death
  fx/                // Melting, smoke, transitions
  audio/             // Time-dependent ambience and effects
  ui/                // Clock, sun arc, menus, level selection
  debug/overlay.js   // F1: polygons, rays, sample points
/levels/*.json
/tests/shadow.test.js // Vitest: shadow geometry
```

### 6.6 Collision and movement

- The creature is a circle and collides with building, trunk, and pole footprints (2D circle-versus-polygon collision on the ground plane).
- It can walk into light, but that kills it. There is no automatic blocking at shadow boundaries.
- Constant speed, without inertia or with minimal inertia, for precision.
- **Implemented castle-courtyard subset:** pure circle-versus-axis-aligned-rectangle collision for blocks, canopy posts, and passage side walls. Movement sweeps each axis to prevent tunneling through thin obstacles and slides along walls; roof footprints are excluded from ground collisions. Canopies and the passage can be entered and exited underneath their roofs. Rendering fades roofs and passage walls when the creature is under them to preserve visibility; transparency never changes collision or establishes shadow safety. General convex-polygon collision remains future work.

### 6.7 Performance

A few dozen occluders, recalculated only when the time changes. Processing cost is negligible. Rendering is the main performance budget: keep draw calls low.

---

## 7. Castle progression (12 main stages targeted)

The story climbs a chain of floating islands. The implemented opening is the grass island and fallen flag, followed by the cave/forest island. Each earlier island appears below and behind later stages. The courtyard remains preserved as a separate prototype. Later islands carry the castle sections on the way to the summit. The previous urban level list is superseded. The following working outline proposes pacing; individual puzzles, names, transitions, and the ending still need design and implementation.

| Stage group | Setting | Intended teaching |
|---|---|---|
| 1–2 | Floating grass island, then cave/forest entrance | Movement, flag ascent, sunlight danger, then clock control |
| 3–4 | Arcaded galleries | The player's own shadow moves; advance time in stages |
| 5–6 | Gardens and terraces | Connect narrow and broad shadows; plan a return route |
| 7–8 | Covered walks and upper courts | Elevated roofs and detached shadows |
| 9–10 | Ramparts and towers | Combine the established rules in tighter spaces |
| 11–12 | Summit approach and reunion | Final combined puzzle, then reach the friendly sun |

No stairs/elevation mechanic, moving gate, carriage, or additional ability is selected by this outline. The first flag automatically advances to island two. The forest gate completes the currently available sequence; further castle stages and transitions are not implemented.

**Level quality criterion:** each stage has one central idea. A player who understands it can solve it in under two minutes, and the first failed attempt teaches something useful. Preserve the original scope-cut rule: ship 10 stages if week 3 falls behind.

---

## 8. Interface and feedback

- A **circular clock** is always visible, showing only opposite sun and moon icons on their orbit. It has no numeric time, hint text, ornamental plaque, botanical motifs, or heraldic ribbon.
- **Implemented castle UI prototype:** compact circular sun/moon dial, serif location heading, and framed keyboard controls. These are SVG/CSS, responsive to smaller viewports, with en-US copy separate from logic. Status messages and the entire tutorial system were removed at the user's request.
- Island I/II headings and a short ascent fade communicate progression. Fixed island overviews omit the courtyard's wheel-zoom hint. The development-only F1 overlay retains numeric simulation time and stage controls.
- **While holding Shift:** highlight time mode visually and audibly, through a vignette, clock sound, or time-wind sound.
- A **danger warning** appears on the creature when its edge touches light.
- A **short victory screen**, followed by the next level. Unlocked levels can be selected from the menu.
- A **minimal title screen:** title, Play, Levels, Options (volume, Shift toggle or hold, time speed).
- **Progress** saved in `localStorage`, with reads and writes protected by try/catch.
- All interface text, accessibility labels, and debug text use **en-US**, separated from gameplay logic for future localization.

---

## 9. Art direction — **DEFINED; VALIDATION PENDING**

### 9.1 Visual intent

A cheerful, engaging, cozy game with extremely simple low-poly models and the feel of an old puzzle game. Charm comes from shapes, colors, and the world's personality, with few details per object.

The world is invented to serve the puzzles and intended atmosphere. Buildings, trees, vehicles, and other elements can have their own proportions and appearances, as long as players understand their functions and the rules remain consistent. Presentation does not need to simulate real life.

Retained constraints:

- Do not use AI-generated art as the basis for the visuals.
- Keep a reusable castle kit: stone walls, arches, piers, roofs, stairs, towers, banners, plants, furniture, lanterns, doors, paving, and the creature.
- **Top requirement: light and shadow readability.** The style must never make the boundary between light and shadow ambiguous.
- On November 4, the user explicitly requested replacing the playground with a castle environment and improving the UI before the complete puzzle progression. This authorizes the current modeling/UI prototype and supersedes the earlier ordering restriction for this scope. Validate it by playing before calling it final art. The character remains procedural.

### 9.2 Presentation guidelines

| Element | Defined direction |
|---|---|
| Models | Extremely simple, faceted low-poly forms with cartoon proportions and PS1-inspired styling; do not literally reproduce the reference image's models |
| Colors | Predominantly warm colors for coziness and cheerfulness; the exact palette will be tuned after the greybox |
| World | Invented shapes, proportions, and combinations that fit the puzzles and game identity |
| Retro reference | PS1-inspired appearance with subtle visual treatment |
| CRT | Subtle filter that preserves visual comfort and the readability of the playfield and interface |
| Shadows | Enough contrast to instantly distinguish safe and illuminated areas at every time of day |

The retro treatment should reinforce the cozy mood. The combination of effects and their intensities will be validated by playing; reproducing every PS1 hardware limitation has not been decided. Filters belong to presentation and do not change the analytical geometry used by gameplay.

Both opening islands use fixed overviews, preserving the user's forest-camera requirement. The campaign-wide camera remains open; the preserved courtyard overview is still a modeling prototype. The reference image guides composition, warm colors, and UI craftsmanship; the user's explicit follow-up retains the original cartoon low-poly PS1 style instead of literal or realistic model replication. All models are authored procedurally in code; the image is not a texture or backdrop. No CRT or hardware-specific PS1 postprocessing is claimed as implemented.

### 9.3 Visual validation (end of week 1)

1. Play both opening islands and the flag transition, then build the next short castle-island puzzle using the preserved courtyard and working mechanics.
2. Render **the same level** in two or three variations within the defined direction, adjusting palette, materials, lighting, and filter intensity through configuration.
3. Capture a five-second GIF of each, scrubbing from noon to late afternoon.
4. Show them to outside players and ask: "Where can the creature walk?" Prioritize fast, correct readability, then evaluate whether the result conveys cheerfulness, coziness, and the feel of an old puzzle game.
5. Play to check that filters preserve the readability of shadow edges, the creature, and the interface.
6. Record the selected palette, settings, and camera in this document. Validation target: November 9.

### 9.4 Asset sources (if needed)

- **Kenney** (kenney.nl): 3D and 2D, CC0, attribution not required.
- **OpenGameArt** and free itch.io assets: check each pack's license.
- **Rule:** use one asset family. Mixing creators can make the game inconsistent.
- **AI-generated 3D models** (Meshy, Tripo, Hunyuan 3D, Rodin): static-object quality is already reasonable, but stylistic consistency is difficult, characters require rigging, and the jam includes AI disclosure. **Do not use them for the main visuals.**

### 9.5 The creature

The first prototype uses a **fully procedural low-poly 3D model**, requested by the user based on their visual reference: a dark, rounded teardrop body, large expressive eyes, short arms and feet, and small shadow extensions. Do not import the image as a texture or use external models. This character prototype can be evaluated in the castle courtyard before final level art.

The walk has decorative hops and deformations, with breathing and blinking at rest. These animations do not change the logical position or introduce a jump mechanic. The visual representation is separate from movement and center-based ground safety. At the user's request, death now uses a very short procedural crumbling burst, followed by reset, rather than the originally proposed melting effect. Smoke remains unimplemented.

While walking, the arms lift upward and gently swing forward and backward in opposite phases. When movement stops, they smoothly lower to a downward rest pose. A fixed oval contact shadow follows the creature's ground position with constant size, color, and opacity. The ground trail was removed at the user's request. Goo droplets emit continuously while alive, including while idle or holding Shift. They fly backward while moving and scatter outward while idle, land, flatten, and shrink away quickly, with no distance cutoff. Death clears and suspends normal goo emission, replacing the character with fragments. Reset clears effects, restores the initial animation state, and resumes goo at the sheltered position. The contact shadow, splashes, and fragments are cosmetic, independent of the world clock and shadow-safety queries, and never create safe areas. Their settings and arm transitions are configurable.

Expressions and animations should fit the cheerful, cozy tone, keeping the form simple and easy to locate in shadow. Danger warnings and melting must remain clear within that tone.

---

## 10. Audio

- **Time-dependent ambience:** morning birds, afternoon cicadas, and crickets at dusk. Crossfading by clock time makes sound part of the mechanic's feedback.
- **Effects:** soft footsteps, sizzling when the edge touches light, melting, victory, and time scrubbing (ticking or wind).
- **Music:** a short, calm looping theme. Optional: change tempo or instrumentation with the time of day.
- **CC0 sources:** Kenney audio packs, Freesound (CC0 filter), OpenGameArt. Original composition can distinguish the game in Audio.

---

## 11. Schedule (November 3 → December 1)

| Week | Dates | Deliverables |
|---|---|---|
| 1 | November 3–9 | Setup (Vite + Three.js + Vitest + public repository). Clock and sun. Castle occluders and tested analytical geometry. Movement, collision, death, exit. JSON loader. Debug overlay. Castle environment/UI modeling prototype and playable greybox stages 1–4. **Validate the defined visual direction and tune palette, filters, and camera by November 9.** |
| 2 | November 10–16 | Validate and refine the castle style. Creature shading and feedback. Interface (clock, sun arc). Castle obstacle variants and stages 5–8. |
| 3 | November 17–23 | Levels 9–12. Audio. Menus, level selection, saved progress. **Outside playtesting**, difficulty and progression tuning. |
| 4 | November 24–30 | Nighttime levels (only if time permits) **or** polish. Web build, itch.io page (cover, GIFs, description, AI disclosure). **Submit by November 29.** November 30–December 1 remain as a buffer. |

**Scope-cut rule:** if week 2 falls behind, nighttime levels are cut without discussion. If week 3 falls behind, the game ships with 10 levels.

---

## 12. Acceptance criteria (MVP)

- [ ] The game runs in desktop browsers (Chrome, Firefox, Edge) at 60 fps on an ordinary laptop.
- [ ] Players understand the objective and Shift in levels 1–2 without reading a long tutorial.
- [ ] Visible shadows and death logic never disagree (verified with the F1 overlay).
- [ ] Restarting a level takes less than 0.5 seconds.
- [ ] Twelve completable levels with a difficulty curve tested by at least three outside players.
- [ ] Ambient audio changes with the time of day.
- [ ] Public GitHub repository, HTML5 build on itch.io, and submission before December 1 at 6:37 PM Brasilia time.
- [ ] AI use disclosed on the submission form.

---

## 13. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Visible shadows diverge from logic | Analytical geometry as the single source of truth (section 6.1) |
| Buildings hide the creature | Elevated camera, transparency or clipping, visible creature outline |
| Shallow puzzles | Introduce one idea per level; playtest with outside players in week 3 |
| Infinitely long late-afternoon shadows | Clamp `minElev`; set per-level time limits |
| Resemblance to Schim | Show sun control by level 2; cover and GIFs show time changing |
| Retro filters hurt readability or comfort | Subtle, tunable effects, validated by playing after the greybox; prioritize readability (section 9.3) |
| Nighttime level scope | Stretch goal; automatically cut under the rule in section 11 |

---

## 14. Instructions for Claude Code

1. Follow **section 11, week 1**, including the user-authorized castle environment/UI modeling prototype. Keep models cartoon low-poly and PS1-inspired. The reference guides atmosphere and composition; do not literally copy its models or use it as a background. Validate the prototype and playable puzzles before calling the art final.
2. `shadow/geometry.js` must be **pure** (without Three.js) and covered by Vitest tests: convex hulls, directional projection, point-light projection, point-in-polygon, and edge cases (minimum elevation, floating occluder, z ≥ H for point lights).
3. All tunable constants belong in `config.js`.
4. The F1 debug overlay is required from the start: shadow polygons, creature samples, and current time. Clearly identify features not implemented yet.
5. Levels use JSON files in `/levels`, with automatic reloading.
6. Materials, lighting, and filters must be tunable through configuration to validate variations within the defined visual direction (section 9.3).
7. Update section 15 after each milestone.
8. Project content must use **en-US**, including documentation, code comments, player-facing text, debug labels, and commit messages. Conversation with the user may use **pt-BR**, as requested on November 4. Keep `AGENTS.md` and `CLAUDE.md` identical.

---

## 15. Decision log

| Date | Decision |
|---|---|
| November 3 | Initial setup: JavaScript ES modules, Three.js, Vite, and Vitest at the root, pinned dependencies, and relative build paths for HTML5. README and identical context files created; the original scene was a demonstration and the suite remained empty until the first mechanic. |
| November 3 | Chose **Half Past Shade** over the night-watchman game (see appendix A). |
| November 3 | No engine; **JavaScript + Three.js**; browser target. |
| November 3 | Gameplay uses analytical geometry, not the shadow map. |
| November 3 | No AI-generated art for the main visuals. |
| November 3 | Visual direction defined by the user: an original, cheerful, engaging, cozy world; extremely simple low-poly models, predominantly warm colors, and subtle PS1 and CRT treatment. Realism is not a goal. Final visual implementation, exact palette, and effect intensity await the playable greybox and section 9.3 validation. |
| November 3 | First test yard requested by the user: a checkered 120 x 120-unit floor and procedural 3D character inspired by the supplied reference, without external assets. Pure movement with WASD/arrows, normalized diagonal speed, yard boundaries, Shift immobilization, and R recreating the initial state. First movement tests; removed `--passWithNoTests`. Orthographic follow camera with zoom is temporary. F1 shows the center, radius, and reference samples only in development. Clock, analytical shadows, obstacle collisions, death, and levels are not implemented; the mark beneath the character is visual only. Final art and retro filters follow the playable greybox. |
| November 4 | The user changed the project language to **US English (en-US) for everything**, including documentation, responses, player-facing text, accessibility and debug labels, code, tests, and commit messages. Existing commit messages should follow the new language standard; updating a message must preserve committed content and uncommitted work. |
| November 4 | Lowered the temporary test-yard camera from approximately 57° to 38° above the ground at the user's request, preserving its horizontal direction, framing scale, follow behavior, and zoom. Final camera selection remains pending. |
| November 4 | Refined the character at the user's request: raised walking arms with subtle opposite-phase forward/backward motion and an eased return to a downward rest pose. Replaced attached droplets with world-space splashes that land, flatten, and shrink; added a fading black trail along the traveled path. Effects use bounded instance pools, age after stopping, and clear on R. All changes are presentation only and do not affect movement or shadow safety. |
| November 4 | Replaced the original oval contact shadow with continuously renewed goo ground marks, wider than the creature and fading in 0.2 seconds to stay nearby with a short trailing extension. Goo emits while moving, idle, or holding Shift. Splashes remain independent and can fly beyond the ground marks without a distance cutoff before landing and shrinking. These changes are cosmetic only. |
| November 4 | Removed the ground trail entirely at the user's request, including its shader, sampled positions, emission logic, and configuration. Restored the original oval contact shadow with constant size and opacity. Preserved continuous world-space splashes while walking, idle, and holding Shift, with no distance cutoff. These effects remain cosmetic only. |
| November 4 | At the user's request, conversation may use **pt-BR**; project content remains **en-US**. Added the test-yard clock only: 06:00 start, continuous advancement while holding left Shift at a configurable one in-game hour per second, immediate freeze on release, a repeating 24-hour cycle, and reset to 06:00 with R. The top-center dial shows the sun and moon in opposite positions and the time in 24-hour format. Right Shift retains immobilization only. Pure unit tests cover clock input, pause, progression, wrapping, reset, and frame-rate independence; F1 now reports the time. Time-dependent lighting, analytical shadows, and nighttime gameplay remain unimplemented. The earlier Shift + A/D scheme is a future proposal. |
| November 4 | Connected the clock to test-yard daylight at the user's request: deterministic sun direction and elevation, time-dependent direct and ambient lighting, background transitions through dawn/day/dusk/night, and dawn restored on R. The ground base now responds to lighting along with its tiles. The pure sun model has tests for daylight boundaries, east-to-west travel, noon/minimum elevation, unit directions, azimuth offsets, and repeatability. F1 reports active lighting and the sun state. Palette and intensities remain configurable prototype settings, not final art decisions; nighttime uses ambient illumination only. Analytical shadows, safety queries, death, and nighttime gameplay remain unimplemented. |
| November 4 | Added user-requested prototype structures to the test yard: four standing rectangular blocks, two supported canopies, and a passage with side walls, a roof, and two open ends. Layout data lives in `levels/test-yard.json` and reloads through Vite. Rendering and pure ground collision share prism data; the creature slides along solid footprints and can walk beneath roofs. Covered roofs and passage walls fade for visibility without changing collision. New logic tests protect rectangle collision, thin-wall sweeps, rounded corners, wall sliding, and open passages with solid supports/walls. Appearance and layout have no automated tests. These are prototype forms; analytical shadows, death, exits, and playable puzzle levels remain unimplemented. |
| November 4 | Added clock-driven analytical ground shadows at the user's request. Every structure prism projects from both `z0` and `z1`, preserving detached roof shadows; convex hulls and floor clipping produce the polygons shared by rendering and point queries. A reusable opaque ground batch prevents cumulative darkening at overlaps. The shared sun state freezes geometry when time is unchanged; reset and sunrise recreate it, while night removes solar shadows. F1 now shows polygon outlines/count and center/four edge queries, with inactive nighttime probes. Pure unit tests cover hulls, directional projections, elevated occluders, minimum elevation, boundary containment, clipping, overlap, and clock transitions/determinism. No visual tests were added. Styling remains configurable prototype presentation. Point lights, death, danger feedback, and nighttime safety rules remain unimplemented. |
| November 4 | Added user-requested sun death and a very short crumbling/reset cycle. The level JSON now defines a spawn inside the covered passage, beneath its roof and protected from the 06:00 sun by analytical wall shadows. A renderer-independent session module evaluates the creature's center against the existing shadow polygons after movement/time input; edges do not kill, and light does not block movement. Death freezes movement/clock, shows a bounded procedural fragment burst for 0.28 seconds, then restores the initial sheltered player state and 06:00 environment. R uses the same reset path and can interrupt death. Effects, animation state, and camera follow restore on reset. Tests protect actual spawn safety through a full clock cycle, center/edge rules, time-change exposure, death locking, automatic/manual reset, and timer behavior across frame rates. Night has no solar death; point-light/nighttime gameplay and edge danger feedback remain pending. No visual tests were added. |
| November 4 | Replaced the playground with the user-requested castle environment and parchment UI modeling prototype. The user defined the story: the shadow climbs castle stages to meet a friendly sun at the summit and stop being harmed by sunlight. The follow-up explicitly preserves cartoon low-poly PS1 styling; the image is atmospheric/UI reference, not literal models or an asset. Added procedural paving, masonry, real open stone arches, pitched terracotta roofs, crenellations, a faceted tower, decorative stairs, banners, gardens, props, and distant scenery. Removed the old playground layout and renderer. Analytical vertex projection supports arch wedges and roof ridges; rectangular stage bounds constrain movement. Translucent stencil-masked polygons preserve stone detail without overlap darkening, while death still queries the same geometry. Updated safe-start coverage for the actual castle and added essential arch/furniture/bounds/projection tests; no visual tests. Manually inspected local browser previews and exercised movement, death, and sheltered respawn. Final art/filter validation, traversable elevation, exits, stage progression, summit character, reunion, and immunity remain pending. |
| November 4 | Preserved the courtyard and its procedural assets at `?scene=castle-courtyard`, and made the user-requested forest entrance the default opening. Added a cave, faceted oak trees, rocks, grass and flowers, stone approach, castle passage, and distant castle scenery using the shared castle kit. The reference guides composition while modeling remains cartoon low-poly and procedural. The forest camera is fixed with no player follow or wheel zoom and fits the playable area on resize. Cave/canopy cutaways are cosmetic. Pure tree/rock vertices supply both rendering and analytical shadows; trunks/grounded rocks collide while elevated canopies and branches do not. Contextual tutorial learning survives death resets; R restarts it. Safe center entry into the gate completes the introduction and freezes input until R; death takes priority. Tests protect a full-cycle safe cave spawn, trunk/passage collisions, tutorial state, exit rules, and an actual shadow-route traversal at 16:00. Browser previews were manually reviewed for scene framing, cave visibility, smaller-screen UI, and courtyard preservation. No visual tests or dependencies were added. Automatic stage loading, saved progress, remaining campaign stages, summit reunion, immunity, audio, and final retro filters remain pending. |
| November 4 | The user redefined the castle as an ascending chain of floating islands. Added the default first grass island with one central tree and a fallen banner; the existing forest is now island two. Both have procedural faceted undersides, fixed cameras, and cosmetic clouds. The first spawn uses real dawn tree shade, with no hidden roof or full-cycle safety exemption. Footprint contact with the flag completes the stage, then a short fade loads the forest with fresh 06:00 state, safe cave spawn, cleared keys/effects, and a fresh tutorial. R resets the active island and can cancel pending advancement; death takes priority and cannot advance. A pure ordered campaign supplies both progression and earlier-island history. The forest replaces its old distant castle/valley with an actual smaller, lower copy of island one, including the same tree, flag, grass, cliff, and clock-driven shadows. Reused convex mesh batching; isolated stage disposal avoids leaving old scene resources behind. Tests protect actual dawn traversal/contact, exposed-goal failure, guarded advancement, safe arrival, reset, and history; browser input exercised flag ascent and manually reviewed both islands and smaller-screen UI. No visual tests or dependencies were added. The courtyard remains separately accessible. The forest gate ends the available sequence; further islands, saved progress, vertical traversal, summit reunion, and immunity remain pending. |
| November 4 | Fixed normal entry reopening the wrong initial island. The previous stage mount wrote `?scene=forest-entrance` after ascent and then treated that URL as a stage selection on reload. Normal launches now always start on The First Shade, legacy `scene` parameters are ignored/removed, and ascent leaves the launch URL unchanged. Explicit developer previews use `?preview=...`, including the preserved courtyard. Added pure regression tests for stale forest/courtyard links, ordinary launch parameters, and deliberate previews; no visual tests. |
| November 4 | Added user-requested stage buttons to the development-only F1 panel. The buttons list every registered stage, including the preserved courtyard, and mark the active one. Selection reuses fresh campaign creation and the existing stage mount/reset path: 06:00, safe spawn, cleared held input/effects, and canceled pending ascent. The debug overlay stays open, its polygons refresh for the selected stage, and the launch URL and campaign order remain unchanged. Native buttons support keyboard activation; panel key presses do not also move the creature. This is debug UI wiring over existing tested mechanics, so no new unit or visual tests were added. Existing logic tests and the production build were run; browser input checks cover stage switching and F1 visibility. |
| November 4 | Moved island one's flag from beside the creature to the opposite end at (20, -2.5), preserving the dawn start, central tree, controls, and analytical safety rules. The opening now teaches changing the shadow's direction to cross the island. Updated its contextual hints. Replaced the obsolete short dawn-walk test with a complete daylight route that alternates walking and time advancement, reaching the far flag at 17:30 and safely entering the forest; added a regression case proving a direct frozen-dawn walk dies instead of completing. A browser keyboard/Shift playthrough also reached the far flag at 17:30 and automatically arrived safely in the forest at 06:00. The later island's backdrop inherits the new flag location from shared scene data. No visual tests or additional objects were added. |
| November 4 | Rebuilt island two around the user's new layout reference: a narrow clearing with a rock-framed cave on the right, three path oaks, and a crenellated gate on the left, bordered by flowers, grass, ivy, and boulders. Added decorative steps beyond the gate's completion region; no traversable height. Ground dimensions, cave/gate paving, and garden clusters now follow level data. Reframed the fixed camera and added selective cosmetic cave/canopy cutaways for creature visibility. The backdrop remains earlier islands and existing clouds, with no unrelated distant castle or bridge. Adapted the existing gate-collision test to the new opening and retained full-clock cave protection and an actual 16:00 shadow-route traversal. Visual cutaways and modeling have no automated appearance tests. |
| November 4 | Simplified island two to the user's requested single central oak, preserving its position and dimensions and removing the other four trees from the shared scene data. Rendering, collisions, and analytical shadows inherit the removal. Updated tutorial wording and the existing essential traversal test to protect a complete safe daylight route at 06:00; the previous 16:00 tree chain no longer applies. Full-cycle cave protection remains covered. No appearance tests were added for this scene-data change. |
| November 4 | Closed island two's castle perimeter with connected side and rear masonry walls, using the shared parts for rendering, collision, and analytical shadows. Set the entrance assembly back by 1.5 ground units and moved its exit, banners, ivy, and lanterns with it so a safe daylight approach through the arch remains possible; the central tree is unchanged. Removed the obsolete cosmetic gate-back panel. Added a collision regression that reproduces the former side/rear bypass by sealing the arch temporarily and searching for another route inside. The existing actual 06:00 traversal and full-cycle cave tests remain intact. No visual tests were added. |
| November 4 | Removed the HUD status messages and the entire tutorial system at the user's request: cards, localized copy, campaign learning state and updates, thresholds, and the dedicated module/tests. Reduced the clock to opposite sun/moon icons orbiting on a circular dial, removing the numeric readout, hint, plaque, ribbon, botanical ornaments, unused exports, and related responsive styles. The simulation clock and its lighting/shadow behavior remain intact; only the development F1 overlay retains numeric time, without importing the deleted HUD formatter. Kept essential clock, movement, death/reset, collision, and campaign traversal tests; removed six tutorial-only tests and the obsolete campaign tutorial assertion. Manually reviewed desktop/mobile previews and exercised Shift, reset, and F1 stage switching, including the archived courtyard, without runtime errors. No visual tests were added for presentation changes. |
| — | Campaign-wide final camera: **pending**; the forest entrance has a user-selected fixed overview, while the archived courtyard retains follow and zoom. |
| — | Nighttime Shift behavior: **pending**. |

---

## Appendix A — Why Half Past Shade instead of the Night Watchman

### Alternative concept summary

You are the new night watchman at an isolated location; the previous watchman disappeared. Shift takes you to the "Other Side," a distorted version of the same place. Each night lasts five to eight minutes (midnight to 6:00 AM), with tasks involving the generator, phone, lights, and doors. On the normal side, an instability meter rises; on the Other Side, something hunts you. The concept had a roguelike structure with randomized tasks and progression across runs (journal, tools), a story told through journal pages, and a final choice with multiple endings.

### Why it became a secondary option

- **Limited originality relative to the jam itself:** the Game Off page suggests night-shift horror and moving between worlds. The concept closely combines two official suggestions.
- **Too much scope for one month:** roguelike structure, story, two maps, an AI creature, tasks, progression, and multiple endings.
- **Judges play for five to ten minutes** and would not reach the progression or ending.

### Suggested improvements if revisited

1. **The Other Side is the previous watchman's final night.** Shift changes the time period, not the dimension. Actions on one side leave traces on the other, giving the final choice more weight.
2. **The clock runs backward on the Other Side.** Staying there costs progress toward 6:00 AM.
3. **Noise crosses between sides.** Noisy actions on the normal side attract the creature to the equivalent location on the Other Side.
4. **Scope cuts:** three fixed nights instead of randomized ones, one small map, two endings.
