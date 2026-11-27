// @ts-check

/**
 * Presentation-only audio contracts. No sources exist until audio files are registered.
 * @typedef {'master'|'music'|'sfx'|'ambience'} AudioBus
 * @typedef {VolumeSettings} AudioVolumes
 * @typedef {'ambienceMorning'|'ambienceNight'|'clockBase'|'clockFuture'|'clockPast'|'gameMusic'|'footstep'|'uiHover'|'uiSelect'|'crumble'|'respawn'|'victory'|'hourTick'|'rewindTick'|'timeLock'|'lampOn'|'lampOff'|'gateMove'|'mechanismMove'|'push'|'sizzle'} CueId
 * @typedef {{bus:Exclude<AudioBus,'master'>,gainDb:number,loop:boolean,duckSeconds:number,minIntervalSeconds:number}} CueSpec
 * @typedef {{type:'play'|'startLoop'|'stopLoop',cue:CueId}|{type:'stopLoops'}} AudioCommand
 * @typedef {{screen:string,returnTo:string|null,running:boolean}} AudioFlowView
 * @typedef {'running'|'suspended'} AudioMode
 * @typedef {{start:number,holdSeconds:number}} DuckRequest
 */

/**
 * @typedef {{ x: number, y: number }} Point2
 * @typedef {{ x: number, y: number, z: number }} Point3
 * @typedef {{ minX: number, maxX: number, minY: number, maxY: number }} Bounds
 * Axis-aligned rectangle centered at (x, y), w along x, d along y.
 * @typedef {{ x: number, y: number, w: number, d: number }} Rect
 */

/**
 * Per-stage clock. Hours are unwrapped (0–48) and bounded by the stage window; every stage starts at min.
 * The clock is stored as whole fixed steps since window.min and converted to hours only where consumed.
 * @typedef {{ min: number, max: number }} TimeWindow 0 <= min < 24, min < max <= 48, max - min <= 24.
 * @typedef {'min' | 'max' | null} TimeLimit
 * @typedef {{ step: number, limit: TimeLimit }} ClockState step: integer in [0, getClockMaxStep(window)].
 * @typedef {-1 | 0 | 1} TimeDirection
 * @typedef {{ azimuthOffsetDegrees?: number, maxElevationDegrees?: number }} LevelSun
 * @typedef {{ sunriseHour: number, sunsetHour: number, maxElevationDegrees: number, minElevationDegrees: number, azimuthOffsetDegrees: number }} SunSettings
 */

/**
 * @typedef {object} SunState
 * @property {number} hour Normalized hour in [0, 24).
 * @property {boolean} isDaytime
 * @property {number} azimuth Radians.
 * @property {number} elevation Radians.
 * @property {Point3} direction Unit vector toward the sun; x/y ground plane, z height.
 */

/**
 * Shadow-casting part produced by a layout builder: a prism (footprint from x/y/w/d, heights z0..z1)
 * or a convex volume given by its vertices.
 * @typedef {Rect & { z0: number, z1: number, vertices?: Point3[], structureId?: string, role?: string }} OccluderPart
 * @typedef {{ polygon: Point2[], structureId?: string, role?: string, dynamic?: true }} ShadowPolygon
 *   dynamic marks shadows cast by mechanism parts.
 * @typedef {{ update(sun: SunState, dynamicParts?: readonly OccluderPart[]): ShadowPolygon[] }} ShadowField
 *   Returns the same array while both sun and dynamicParts are the same objects as in the previous call.
 */

/**
 * Moon (src/time/moon.js): same directional curve as the sun with a lower arc; phase is cosmetic only.
 * @typedef {{ riseHour: number, setHour: number, maxElevationDegrees: number, minElevationDegrees: number, azimuthOffsetDegrees: number, defaultPhase: number }} MoonSettings
 * @typedef {{ azimuthOffsetDegrees?: number, phase?: number }} LevelMoon
 * @typedef {{ azimuthOffsetDegrees: number, phase: number }} MoonOverrides
 * @typedef {object} MoonState
 * @property {number} hour Normalized hour in [0, 24).
 * @property {boolean} isUp True in [riseHour, setHour).
 * @property {number} azimuth Radians.
 * @property {number} elevation Radians; at least the minimum elevation while up.
 * @property {Point3} direction Unit vector toward the moon; x/y ground plane, z height.
 * @property {number} phase Cosmetic, in [0, 1); the simulation never reads it.
 */

/**
 * Lights and the multi-light exposure field (src/time/lighting.js, src/shadow/query.js).
 * @typedef {object} ShadowStyle
 * @property {'normal'|'highContrast'} id
 * @property {{fillColor:number,fillOpacity:number}} sun
 * @property {{fillColor:number,fillOpacity:number}} moon
 * @property {{color:number,opacity:number,width:number}|null} outline
 * @property {{color:number,opacity:number}|null} litGround
 * @property {{fillColor:number,fillOpacity:number,rimColor:number,rimOpacity:number,rimWidth:number,reachRingColor:number,reachRingOpacity:number,reachRingWidth:number}|null} lampPool
 * @property {{litColor:number,unlitColor:number,opacity:number}|null} danger
 *
 * @typedef {'sun' | 'moon' | 'lamp'} LightKind
 * @typedef {{ x: number, y: number, radius: number }} LightReach Ground disk; its edge counts as lit.
 * @typedef {object} Light
 * @property {string} id 'sun' | 'moon', or the lamp id for a point light.
 * @property {LightKind} kind
 * @property {Point3 | null} direction Directional lights only.
 * @property {LightReach | null} reach null reaches every point.
 * @property {Point3} [position] Point lights only: the lamp's ground x/y and its height z; reach must be set.
 * @typedef {{ x: number, y: number, h: number, radius: number }} PointLight Lamp at ground (x, y) and height h
 *   whose lit region is the ground disk of the given radius (edge lit). Extra fields are ignored.
 * @typedef {{ sun: SunSettings, moon: MoonOverrides | null }} Sky Normalized per-stage sky; moon null = no moon.
 * @typedef {object} Lighting
 * @property {number} hour Unwrapped stage hour, as received.
 * @property {SunState} sun Always present (isDaytime may be false).
 * @property {MoonState | null} moon null when the stage has no moon.
 * @property {Light[]} lights Active lights only, in fixed order: sun, moon, then point lights by id.
 * @typedef {{ id: string, kind: LightKind, reach: LightReach | null, shadows: ShadowPolygon[] }} LitRegion
 * @typedef {object} LightField
 * @property {number} hour
 * @property {LitRegion[]} lights One entry per active light, in the same order as Lighting.lights.
 * @property {ShadowPolygon[]} directionalShadows Sun and moon shadows concatenated (render/overlay).
 * @typedef {{ update(lighting: Lighting, extraParts?: readonly OccluderPart[]): LightField }} LightFieldBuilder
 *   Returns the same field while both lighting and extraParts are the same objects as in the previous call.
 */

/**
 * Edge exposure of the creature (src/game/exposure.js): a warning signal only; death reads the center alone.
 * @typedef {object} ExposureSample
 * @property {number} dx Offset from the creature center, world units.
 * @property {number} dy
 * @property {boolean} lit At least one active light lights this sample.
 * @property {string[]} lightIds Every light that lights this sample, in field order.
 * @typedef {object} Exposure
 * @property {number} fraction litCount / sampleCount, in [0, 1]; 0 when there are no samples.
 * @property {number} litCount
 * @property {number} sampleCount
 * @property {boolean} centerLit Diagnostic only; equals !isPointSafe(center, field). The session never kills with it.
 * @property {string | null} lightId Light lighting the most samples (ties: field order); null when nothing is lit.
 * @property {LightKind | null} lightKind
 * @property {readonly ExposureSample[]} samples Edge samples in offset order (+x first, counterclockwise).
 */

/**
 * @typedef {object} PlayerState
 * @property {number} x
 * @property {number} y
 * @property {number} heading Radians.
 * @property {number} distance Accumulated distance actually moved.
 * @property {boolean} moving
 * @property {boolean} timeMode
 * @typedef {{ x: number, y: number, timeMode: boolean }} MovementInput
 */

/**
 * Input consumed by stepSession, built in src/app/app.js from the resolved Intent. interact is an edge: true only in
 * the single fixed step that consumes one press.
 * @typedef {{ movement: MovementInput, timeDirection: TimeDirection, restart: boolean, interact?: boolean }} SessionInput
 */

/**
 * Player-toggled lamps (src/game/lamps.js). The log keeps whole clock steps, the same unit as ClockState.step.
 * @typedef {{ lampId: string, step: number }} LampLogEntry
 * @typedef {{ id: string, x: number, y: number, h: number, radius: number, active: boolean }} LampState
 */

/**
 * @typedef {'spawning' | 'alive' | 'dying' | 'complete'} SessionPhase
 * @typedef {object} Session
 * @property {PlayerState} player
 * @property {ClockState} clock
 * @property {Lighting} lighting Lighting at the current clock hour.
 * @property {LightField} field Exposure field for that lighting; the death rule reads it.
 * @property {SunState} sun Alias of lighting.sun (presentation compatibility).
 * @property {ShadowPolygon[]} shadows Alias of field.directionalShadows (presentation compatibility).
 * @property {SessionPhase} phase
 * @property {number} deathElapsed Seconds since death started.
 * @property {number} spawnSeconds Entry duration; zero for simulation-only hosts.
 * @property {number} spawnElapsed Entry timer; negative while the opening curtain clears.
 * @property {MechanismFrame} mechanisms Mechanism frame evaluated at the current clock hour.
 * @property {readonly LampLogEntry[]} lampLog Toggles at or before the current clock step; empty after a reset.
 * @property {LampState[]} lamps Lamp states at the current clock step, in level order (derived from lampLog).
 * @property {Readonly<LevelRules>} rules Effective rules (src/game/rules.js): world.rules under ruleOverrides; the death rule reads only this.
 * @property {Readonly<RuleOverrides> | null} ruleOverrides Runtime overrides of this stage load, kept by R and death resets
 *   and independent of the clock (rewinding never revokes them); null when there are none.
 * @property {Exposure} exposure Edge exposure after the last step; NO_EXPOSURE while spawning, dying, complete, or when light
 *   is not lethal. A rule switch between steps takes effect on the next step.
 */

/**
 * Discrete simulation changes returned by stepSession, in causal order within a step.
 * hourCrossed.hour is the unwrapped whole hour (0-48) whose boundary was crossed; direction is -1 when rewinding.
 * timeLimitReached fires once per push against a window bound.
 * @typedef {{ type: 'died' }} DiedEvent
 * @typedef {{ type: 'reset', cause: 'restart' | 'death' }} ResetEvent
 * @typedef {{ type: 'completed' }} CompletedEvent
 * @typedef {{ type: 'hourCrossed', hour: number, direction: 1 | -1 }} HourCrossedEvent
 * @typedef {{ type: 'timeLimitReached', edge: 'min' | 'max' }} TimeLimitReachedEvent
 * mechanismChanged fires once per mechanism whose state differs after the hour changed, in mechanism order;
 * pushed fires once per mechanism that moved the creature, after every mechanismChanged of the step.
 * @typedef {{ type: 'pushed', mechanismId: string, from: Point2, to: Point2 }} PushedEvent
 * @typedef {{ type: 'mechanismChanged', mechanismId: string, mechanismType: string, state: MechanismState, previous: MechanismState }} MechanismChangedEvent
 *
 * lampToggled fires when interact toggles a lamp; hour is the unwrapped clock hour and on the resulting state.
 * Rewinding past a toggle discards it without an event.
 * @typedef {{ type: 'lampToggled', lampId: string, hour: number, on: boolean }} LampToggledEvent
 *
 * dangerStarted / dangerEnded fire on an alive-to-alive step whose edge exposure turns on / off, after every
 * other event of the step. They never share a step with died, completed, or reset, which end any danger
 * implicitly (after a reset, read session.exposure). A change of responsible light while the danger lasts emits
 * nothing. Presentation signals only; gameplay never reads them.
 * @typedef {{ type: 'dangerStarted', lightId: string, lightKind: LightKind }} DangerStartedEvent
 * @typedef {{ type: 'dangerEnded' }} DangerEndedEvent
 *
 * @typedef {DiedEvent | ResetEvent | CompletedEvent | HourCrossedEvent | TimeLimitReachedEvent
 *   | LampToggledEvent | PushedEvent | MechanismChangedEvent | DangerStartedEvent | DangerEndedEvent} SessionEvent
 *
 * @typedef {{ session: Session, events: SessionEvent[] }} SessionStepResult
 */

/**
 * Stage exits: a touch flag (contact includes the creature radius) or a rectangle entered by the creature center.
 * @typedef {{ kind: 'flag', x: number, y: number, radius: number }} FlagExit
 * @typedef {Rect & { kind?: 'rect' }} RectExit
 * @typedef {FlagExit | RectExit} LevelExit
 * @typedef {{reunion: Point2}} EndingDef Frozen resume position for the dedicated cinematic set.
 */

/**
 * Compiled world passed to the session (built by createWorld in src/level/world.js).
 * Worlds built from a level also carry the CompiledLevel fields (parts, covers, level) read by scenery.
 * @typedef {object} World
 * @property {Point2} start
 * @property {Bounds} bounds
 * @property {LevelExit} [exit]
 * @property {EndingDef | null} [ending]
 * @property {Rect[]} colliders
 * @property {LightFieldBuilder} lightField
 * @property {TimeWindow} [time] Defaults to CLOCK.defaultWindow.
 * @property {Sky} [sky] Defaults to the configured sun and the default moon.
 * @property {LevelRules} [rules]
 * @property {Part[]} [parts]
 * @property {Cover[]} [covers]
 * @property {Level} [level]
 * @property {MechanismSystem} [mechanisms] Absent in hand-written test worlds, which then collide against colliders only.
 * @property {Lamp[]} [lamps] Player-toggled lamps in level order; absent means none.
 */

/**
 * Level data, schemaVersion 1. The complete schema and its rules live in src/level/validate.js.
 * Optional arrays are defaulted to [] by compileLevel; mechanic tests may pass partial levels ({ bounds, structures }).
 * @typedef {'meadow' | 'forest' | 'castle'} LevelTheme
 * @typedef {{ mode?: 'fixed' | 'follow', focus: Point3, offset?: Point3, verticalSpan: number, horizontalSpan: number, zones?: CameraZone[] }} LevelCamera
 * Presentation only: while the creature's ground position is inside the rectangle, a follow camera eases to these spans
 * and adds shift (ground units) to its target, e.g. to bring a tall mechanism into view.
 * @typedef {{ minX: number, maxX: number, minY: number, maxY: number, verticalSpan: number, horizontalSpan: number, shift?: Point2 }} CameraZone
 * @typedef {{ radiusX: number, radiusY: number, depth: number, seed: number }} LevelIsland
 * @typedef {{ lethalLight: boolean }} LevelRules
 * Runtime-only rule overrides (src/game/rules.js); never written to level JSON or saved progress.
 * @typedef {{ lethalLight?: boolean }} RuleOverrides
 * Stage load options; immune: true loads the stage with { lethalLight: false } as its runtime override.
 * @typedef {{ immune?: boolean, ending?: boolean }} StageLoadOptions ending: build the final stage's completed session at
 *   its reunion point (ending.reunion) at the solution's last clock target, for a resumed first ending.
 * @typedef {{ id: string, x: number, y: number, h: number, radius: number, initiallyOn: boolean }} Lamp
 * @typedef {{ id: string, type: string, [key: string]: unknown }} MechanismData
 * @typedef {{ id: string, type: string, x: number, y: number, rotationDegrees?: number, collision?: 'none', appearance?: 'cave' | 'vault' | 'masonry' | 'trim', cutaway?: boolean, [key: string]: any }} Structure
 * cutaway: presentation only; the castle model draws the structure translucent at all times. compileLevel never
 * copies it into parts, colliders or covers, so it cannot change shadows, collision or safety.
 * rotationDegrees: any finite angle about (x, y); colliders stay exact only at multiples of 90 degrees, so
 * any other angle requires collision: 'none' and compiles to scenery (see src/level/rotation.js).
 * Window wall (src/level/kit/window-wall.js): axis-aligned, w !== d; the long side carries the openings. offset is
 * the opening center along the long axis from the wall center (toward +x or +y); width runs along that axis; the
 * opening crosses the whole thickness from z = sill to z = lintel.
 * @typedef {{ offset: number, width: number, sill: number, lintel: number }} WindowOpening
 * @typedef {Structure & { type: 'window-wall', w: number, d: number, h: number, openings: WindowOpening[] }} WindowWallStructure
 * @typedef {{ x: number, y: number, w: number, d: number, z0: number, z1: number }} OpeningBox
 * @typedef {{ id: string, x: number, y: number, height: number, radius: number, seed: number }} Tree
 * @typedef {{ id: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, seed: number, floating?: boolean, cutaway?: boolean, appearance?: 'cave' }} Rock
 * @typedef {{ id: string, x: number, y: number, rx: number, ry: number, h: number, seed: number }} Bush
 * One solution operation: exactly one of advanceTo/rewindTo (unwrapped hour), walkTo ([x, y]), interact (lamp id)
 * or wait (idle ticks), plus optional expectPush.
 * @typedef {{ advanceTo?: number, rewindTo?: number, walkTo?: [number, number], interact?: string, wait?: number, expectPush?: true }} SolutionStep
 * @typedef {object} Level
 * @property {number} [schemaVersion]
 * @property {string} [id]
 * @property {LevelTheme} [theme]
 * @property {LevelCamera} [camera]
 * @property {LevelIsland} [island]
 * @property {Bounds} bounds
 * @property {Point2} [start]
 * @property {LevelExit} [exit]
 * @property {EndingDef} [ending]
 * @property {TimeWindow} [time]
 * @property {LevelSun} [sun]
 * @property {LevelMoon | null} [moon] Absent = default moon; null = stage without a moon.
 * @property {Lamp[]} [lamps]
 * @property {MechanismData[]} [mechanisms]
 * @property {LevelRules} [rules]
 * @property {SolutionStep[]} [solution] Replayed by the level tests; see SolutionStep.
 * @property {Structure[]} [structures]
 * @property {Tree[]} [trees]
 * @property {Rock[]} [rocks]
 * @property {Bush[]} [bushes]
 * @property {{ from: Point2, to: Point2, halfWidth: number }} [path]
 * @property {{ x: number, y: number, radius?: number, w?: number, d?: number, seed: number, flowers?: boolean }[]} [gardens]
 *   A round clump (radius) or a rectangular bed (w and d); presentation only.
 * @property {{ x: number, y: number, z: number, w: number, h: number }[]} [banners]
 * @property {Point3[]} [lanterns]
 * @property {{ x: number, y: number, z: number, length: number }[]} [ivy]
 * @property {{ x: number, y: number, z: number, w: number, h: number, motif: string }[]} [murals] Presentation only.
 */

/**
 * Compiled level geometry (src/level/compile.js). Colliders are the same objects as their parts.
 * @typedef {object} Part
 * @property {string} structureId
 * @property {string} role 'wall' | 'merlon' | 'roof' | 'pier' | 'arch' | 'trunk' | 'branch' | 'canopy' | 'rock' | ...
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} d
 * @property {number} z0
 * @property {number} z1
 * @property {string} [appearance] 'masonry' | 'trim' | 'roof' | 'arch' | 'cave-wall' | 'cave-roof' | 'forest-vault' | 'bark' | 'foliage' | 'rock' | ...
 * @property {Point3[]} [vertices]
 * @property {boolean} [collidable]
 * @property {number} [yaw] Radians; only on parts of a structure rotated by a non-right angle. Such parts always
 *   carry rotated vertices, and their x/y/w/d (local size around the rotated center) are not an axis-aligned footprint.
 * @property {number} [seed]
 * @property {number} [index] Position of a repeated mechanism part (a windmill sail) within its mechanism.
 * @property {boolean} [cutaway]
 * @typedef {{ structureId: string, x: number, y: number, w: number, d: number }} Cover
 * A rectangle drawn as a drop in the ground (chasm). Presentation only; never an occluder.
 * @typedef {{ structureId: string, x: number, y: number, w: number, d: number }} VoidRect
 * @typedef {{ parts: Part[], colliders: Part[], covers: Cover[], voids?: VoidRect[] }} PieceResult
 * @typedef {{ parts: Part[], colliders: Part[], covers: Cover[], voids: VoidRect[], bounds: Bounds, level: Level, mechanisms: MechanismData[], lamps: Lamp[], ending: EndingDef | null }} CompiledLevel
 *   voids: every piece's voids in structure order, for the presentation only.
 *   mechanisms: shallow copy of level.mechanisms (specs unchanged); never compiled into static parts.
 *   lamps: copies of level.lamps in level order; each lamp's post (role 'lamp-post', structureId = lamp id) is
 *   appended to parts and colliders.
 */

/**
 * Clock-driven mechanisms: one type module per file in src/mechanisms/<type>.js (see registry.js).
 * All hours are unwrapped stage hours in the same frame as the level time window.
 * @typedef {Rect} Collider Axis-aligned, w > 0, d > 0.
 * @typedef {Record<string, number | string | boolean | null>} MechanismState Flat object of primitives.
 * @typedef {{ parts: Part[], colliders: Collider[], state: MechanismState }} MechanismOutput
 *   parts use the compileLevel part format with structureId === spec.id; colliders are independent of parts.
 * @typedef {{ hour: number, kind: string }} MechanismMark kind: 'open' | 'close' | another type label.
 * @typedef {MechanismMark & { mechanismId: string, mechanismType: string }} CollectedMark
 * @typedef {{ colliders: readonly Collider[], bounds: Bounds, playerRadius: number }} ResolveContext
 *   colliders: static plus every mechanism collider at the new hour.
 * @typedef {{ registry: MechanismRegistry, kit?: Readonly<Record<string, KitPiece>> }} MechanismValidateOptions
 *   registry: the registry validating the level; kit: the structure kit it compiles with (the default kit when absent).
 * @typedef {object} MechanismType
 * @property {string} type Equals the file name without .js.
 * @property {(spec: any, level: any, options: MechanismValidateOptions) => string[]} validate Messages without path or id
 *   prefix; [] when valid; never throws. Must reject keys the type does not know. `level` is raw, possibly invalid data.
 * @property {(spec: any, hour: number) => MechanismOutput} evaluate Pure: the same hour always yields deeply equal output.
 * @property {(spec: any, level: Level) => MechanismData} [prepare] Runs once per spec when the world is built
 *   (prepareMechanisms), on a validated level, and returns a new spec (never mutating the input) with whatever level
 *   geometry evaluate needs. evaluate, marks, pushProbes, resolvePlayer and the views receive the prepared spec
 *   (world.mechanisms.specs); compiled.mechanisms keeps the raw specs.
 * @property {(spec: any, player: Point2, prevHour: number, hour: number, context: ResolveContext) => (Point2 | null)} [resolvePlayer]
 *   Called only when the hour changed (either direction); returns the new creature center or null.
 * @property {(spec: any) => MechanismMark[]} [marks] Discrete state changes worth marking on the dial rim.
 * @property {(spec: any, hour: number) => Array<{ from: Point2, to: Point2 }>} [pushProbes] Level-test hook: every creature
 *   center a collider of this mechanism can cover at `hour`, paired with its push target (always the spec's pushTo).
 *   Absent means the type never pushes; the level tests require every target to fit the creature clear of all colliders.
 * @typedef {{ get(type: string): MechanismType | undefined, has(type: string): boolean, types(): string[] }} MechanismRegistry
 * @typedef {object} MechanismFrame
 * @property {number} hour
 * @property {readonly Part[]} parts Every mechanism part, in spec order.
 * @property {readonly Collider[]} colliders Mechanism colliders only.
 * @property {readonly Collider[]} solidColliders Static plus mechanism colliders; the static array itself when there are none.
 * @property {Readonly<Record<string, MechanismState>>} states By mechanism id.
 * @typedef {{ mechanismId: string, from: Point2, to: Point2 }} MechanismPush
 * Portcullis gate (src/mechanisms/gate.js): w !== d; the smaller side is the thickness and pushTo lies on its axis.
 * Open while openFrom <= hour < openTo.
 * @typedef {{ id: string, type: 'gate', x: number, y: number, w: number, d: number, h: number, openFrom: number, openTo: number, pushTo: '+x' | '-x' | '+y' | '-y', bars?: number, rewindPrompt?: boolean }} GateDef
 * @typedef {{ open: boolean, lift: number }} GateState lift: cosmetic bar lift in [0, 1].
 * Awning (src/mechanisms/awning.js): x, y, w, d is the fully extended rectangle; the fabric unrolls from the anchor
 * edge (depth d for north/south, w for east/west) and never collides; posts sit on the anchor-edge corners.
 * @typedef {{ id: string, type: 'awning', x: number, y: number, w: number, d: number, z0: number, z1: number, anchor: 'north' | 'south' | 'east' | 'west', openFrom: number, openTo: number, transitionHours?: number, posts?: 'anchor' | 'none' }} AwningSpec
 * @typedef {{ phase: 'retracted' | 'extending' | 'extended' | 'retracting', extent: number }} AwningState extent: unrolled fraction in [0, 1].
 * Clock hand (src/mechanisms/clock-hand.js): a floating slab from the pivot to the tip, width centered on its axis.
 * Angle = angleAtMidnightDegrees + degreesPerHour × hour (unwrapped), normalized to [0, 360); 0° = east, 90° = south.
 * @typedef {{ id: string, type: 'clock-hand', pivot: Point2, z0: number, z1: number, length: number, width: number, angleAtMidnightDegrees: number, degreesPerHour?: number, towerId?: string, cosmeticMinuteHand?: boolean }} ClockHandDef
 * @typedef {{ type: 'clock-hand', hour: number, angleDegrees: number, nextChangeHour: null }} ClockHandState
 *   nextChangeHour is always null: the hand turns continuously and has no discrete change hour.
 * Windmill (src/mechanisms/windmill.js): sails turn in the vertical plane across the horizontal hub axis (axisDegrees
 * from +x toward +y). Sail i angle = phase0 + i·360/count + rate × hour (unwrapped), normalized to [0, 360);
 * 0° points along (sin axis, −cos axis) on the ground and 90° points up. Only the optional body collides: a grounded
 * body (a tower) with its footprint, or a raised body (z0 > 0, a post mill's buck) through its square post only.
 * @typedef {{ x: number, y: number, w: number, d: number, h: number, z0?: number, post?: number }} WindmillBody
 * @typedef {{ count: number, innerRadius: number, length: number, width: number, thickness: number }} WindmillBlades
 * @typedef {{ id: string, type: 'windmill', hub: Point3, axisDegrees: number, body?: WindmillBody, blades: WindmillBlades, phase0: number, rate: number }} WindmillDef
 * @typedef {{ type: 'windmill', hour: number, angleDegrees: number, nextChangeHour: null }} WindmillState
 *   angleDegrees: sail 0; nextChangeHour is always null because the rotor turns continuously.
 * Shutter (src/mechanisms/shutter.js): closes openings[opening] of the window-wall wallId while
 * closeFrom <= hour < closeTo (unwrapped, never wrapped by 24). Closed, it adds one occluder filling the opening box;
 * it never adds colliders. prepare attaches the opening box from the wall.
 * @typedef {{ id: string, type: 'shutter', wallId: string, opening: number, closeFrom: number, closeTo: number }} ShutterSpec
 * @typedef {ShutterSpec & { box: OpeningBox }} PreparedShutterSpec
 * @typedef {{ closed: boolean, nextChangeHour: number | null }} ShutterState
 *   nextChangeHour: closeTo while closed, closeFrom while open before it, null once open after closeTo.
 * @typedef {{ mechanismId: string, mechanismType: string, state: MechanismState, previous: MechanismState }} MechanismChange
 * @typedef {object} MechanismSystem
 * @property {readonly MechanismData[]} specs
 * @property {(hour: number, previous?: MechanismFrame) => MechanismFrame} frameAt
 * @property {<P extends Point2>(player: P, prevHour: number, hour: number, frame: MechanismFrame, bounds: Bounds, playerRadius: number) => { player: P, pushes: MechanismPush[] }} resolvePlayer
 * @property {(previous: MechanismFrame, next: MechanismFrame) => MechanismChange[]} changes
 */

/**
 * Structure kit (src/level/kit/<type>.js) and the static level validator (src/level/validate.js).
 * @typedef {{ path: string, message: string }} LevelIssue
 * @typedef {{ gt?: number, gte?: number, lt?: number, lte?: number, integer?: boolean, optional?: boolean }} NumberRule
 * @typedef {object} PieceCheck Created by the validator for one item, already bound to its path and id.
 * @property {(key: string, opts?: NumberRule) => void} number Finite number within the given limits.
 * @property {(key: string, opts?: { optional?: boolean }) => void} boolean
 * @property {(key: string, values: readonly unknown[], opts?: { optional?: boolean }) => void} oneOf
 * @property {(key: string, opts?: { optional?: boolean }) => void} ref Value must be an existing id in the level.
 * @property {(key: string, message: string) => void} fail Cross-field rules, e.g. w > 2 * radius; key '' reports on the item itself.
 * @property {Readonly<Record<string, any>>} level The whole raw level (read-only, possibly invalid), for bounds/exit/sibling checks.
 * @typedef {{ keys: readonly string[], appearances?: readonly string[], validate: (structure: Structure, check: PieceCheck) => void, compile: (structure: Structure) => PieceResult }} KitPiece
 *   appearances: values the piece accepts for `appearance` (replacing the default 'cave' | 'vault'); [] accepts none.
 */

/**
 * Current campaign state (src/game/campaign.js). The stage order comes from the level registry.
 * @typedef {{ stageId: string, session: Session }} CampaignState
 * @typedef {{ campaign: CampaignState, events: SessionEvent[] }} CampaignStepResult
 */

/**
 * One registered level (src/level/registry.js).
 * @typedef {object} LevelEntry
 * @property {string} id Level id (equals the JSON "id").
 * @property {number | null} number Campaign stage number (NN file prefix), null for extra levels.
 * @property {boolean} inCampaign True for campaign stages, false for extras outside the campaign.
 * @property {Level} level The raw level JSON as imported; never mutated.
 */

/**
 * Which levels exist and the order the campaign follows them in.
 * @typedef {object} LevelRegistry
 * @property {readonly string[]} plannedOrder Every id in levels/campaign.json, in order.
 * @property {readonly string[]} order Campaign ids that have a file, in campaign order.
 * @property {readonly string[]} pending Campaign ids without a file, in campaign order.
 * @property {readonly string[]} allIds order followed by extra ids sorted alphabetically.
 * @property {string} defaultLevelId order[0].
 * @property {(id: string) => boolean} has True for available campaign stages and extras.
 * @property {(id: string) => boolean} isPending
 * @property {(id: string) => LevelEntry | undefined} getEntry Undefined for unknown and pending ids.
 * @property {(id: string) => Level} getLevel Throws for ids that has() rejects.
 */

/**
 * Input contract produced by resolveActions (src/input/actions.js) and consumed by src/app/app.js.
 * move is screen space (x: +1 right, y: +1 down), independent of timeDirection.
 * timeDirection: 0 outside time mode, +1 advances, -1 rewinds. The remaining fields are fresh-press edges.
 * @typedef {object} Intent
 * @property {Point2} move Movement vector.
 * @property {-1 | 0 | 1} timeDirection
 * @property {boolean} interact
 * @property {boolean} restart
 * @property {boolean} pause
 * @property {boolean} hint
 * @property {boolean} debug
 */

/**
 * Player-facing text for one stage (en-US). File: src/ui/copy/stages/<stageId>.js.
 * @typedef {object} StageCopy
 * @property {string} name Stage title on the HUD, the curtain card, the victory card, and F1.
 * @property {string} chapter HUD chapter line and curtain card chapter.
 * @property {string} area HUD description line.
 * @property {string} canvas Canvas aria-label.
 * @property {string[]} [hints] Progressive: [vague, direct].
 */

/**
 * App screen flow (src/app/flow.js). The reducer owns which screen is active; an impure controller runs its effects.
 * @typedef {'boot' | 'fatal' | 'title' | 'profiles' | 'profileCreate' | 'levelSelect' | 'playing' | 'paused'
 *   | 'options' | 'departing' | 'victory' | 'storyPages' | 'transition' | 'reunion' | 'summitDeparture' | 'credits'} FlowScreen
 * @typedef {'webgl' | 'contextLost' | 'stageLoad'} FatalReason
 * @typedef {'paused' | 'stageCleared' | 'locked' | 'profilesFull' | 'invalidName'} AnnounceKey
 */

/**
 * @typedef {object} FlowBoot
 * @property {boolean} ready True once the controller read the save and created the renderer.
 * @property {boolean} activated True once the player made the click-to-play gesture.
 * @property {string | null} directStageId Development-only `?preview=` stage; null in production.
 */

/**
 * @typedef {object} FlowState
 * @property {FlowScreen} screen
 * @property {null | 'title' | 'paused'} returnTo Options back target; levelSelect always returns to title.
 * @property {null | 'playing'} resumeTo Screen that paused resumes into.
 * @property {string | null} stageId Stage loaded, loading, or just completed.
 * @property {boolean} stageReady True once the runtime confirmed stageId is built.
 * @property {number} elapsed Seconds in the current timed screen.
 * @property {null | { kind: 'deleteProfile', profileId: string }} confirm Pending confirmation dialog.
 * @property {SlotIndex | null} profileSlot Empty slot chosen for profile creation; null uses the first empty slot.
 * @property {string | null} mapProfileId Profile previewed in the castle map; browsing never activates a save.
 * @property {FlowBoot} boot
 * @property {FatalReason | null} fatalReason
 * @property {number} storyPage Current page while on storyPages.
 * @property {StorySet | null} storySet Page set shown on storyPages; null on every other screen.
 * @property {null | 'reunion' | 'endingPages'} afterLoad Where a transition goes once its stage is ready instead of
 *   playing: a pending first ending resumed without replaying the final stage. Null outside transition.
 * @property {FlowCover | null} cover While set, the parchment curtain is closing over the current screen, which stays
 *   mounted and handles only `tick`; once the curtain covers the screen, the flow moves to the target.
 * @typedef {'opening' | 'chapterInterlude' | 'ending'} StorySet
 * @typedef {{ kind: 'pages', storySet: StorySet } | { kind: 'stage', stageId: string } | { kind: 'reunion' }
 *   | { kind: 'summitDeparture' } | { kind: 'credits' } | { kind: 'title' }} CoverTarget Where a covered handoff goes: the first page of a set, a curtain-covered stage
 *   load, the dedicated reunion summit or shared jump, credits, or the title.
 * @typedef {{ elapsed: number, started: boolean, to: CoverTarget }} FlowCover `started` turns true on the first tick
 *   after the cover began; only later ticks add to `elapsed`.
 * @typedef {null | 'reunion' | 'pages'} EndingResume Where a pending first ending resumes; null when none is pending.
 */

/**
 * Read-only data rebuilt by the controller on every dispatch; the reducer never stores it.
 * @typedef {object} FlowContext
 * @property {readonly string[]} order Available campaign stages (levelRegistry.order).
 * @property {string} finalStageId Last planned campaign stage (levelRegistry.plannedOrder.at(-1)).
 * @property {(stageId: string) => boolean} isUnlocked False for unknown and pending ids.
 * @property {string | null} activeProfileId
 * @property {number} profileCount
 * @property {number} maxProfiles
 * @property {readonly string[]} [profileIds] Occupied save slots in slot order.
 * @property {(profileId: string, stageId: string) => boolean} [isUnlockedFor] Unlocks belonging to one saved profile.
 * @property {number} [portalExitSeconds] Frozen departure before victory; zero for hosts without portal animation.
 * @property {(name: string) => boolean} isValidName True for the empty name (a default name is applied later).
 * @property {number} [coverSeconds] Curtain closing time before a covered handoff completes (default
 *   FLOW.curtainCloseSeconds; 0 with reduced motion, which still waits for one tick).
 * @property {number} [summitDepartureSeconds] Shared jump duration; zero with reduced motion uses the curtain alone.
 * @property {boolean} [openingPending] The active profile has a new game whose opening story is not finished.
 * @property {(profileId: string) => boolean} [isOpeningPendingFor] The same question for a profile being selected.
 * @property {boolean} [interludePending] The active profile cleared the Chapter 1 finale but has not finished its pages.
 * @property {(profileId: string) => boolean} [isInterludePendingFor] The same question for a profile being selected.
 * @property {EndingResume} [endingResume] The active profile's pending first ending (cleared the final stage without
 *   confirming the last ending page): 'reunion' when the reunion was never fully watched, otherwise 'pages'.
 * @property {(profileId: string) => EndingResume} [endingResumeFor] The same question for a profile being selected.
 * @property {boolean} canSkipReunion True only when the active profile has already seen the reunion.
 * @property {(slot: SlotIndex) => boolean} [isProfileSlotEmpty] Checks a chosen creation slot against the current save.
 */

/**
 * @typedef {{ type: 'booted', webgl: boolean, directStageId?: string | null }} BootedEvent
 * @typedef {{ type: 'activate' }} ActivateEvent
 * @typedef {{ type: 'tick', seconds: number }} TickEvent Real frame seconds, dispatched every frame.
 * @typedef {{ type: 'play' | 'levels' | 'options' | 'profiles' | 'credits' }} MenuEvent
 * @typedef {{ type: 'back' | 'confirm' | 'previousPage' | 'resume' | 'restart' | 'quit' | 'hint' | 'pause' | 'skip' }} CommandEvent
 * @typedef {{ type: 'newProfile', slotIndex?: SlotIndex }} NewProfileEvent
 * @typedef {{ type: 'selectProfile', profileId: string }} SelectProfileEvent
 * @typedef {{ type: 'viewMapProfile', profileId: string }} ViewMapProfileEvent
 * @typedef {{ type: 'deleteProfile', profileId: string }} DeleteProfileEvent
 * @typedef {{ type: 'confirmYes' | 'confirmNo' }} ConfirmAnswerEvent
 * @typedef {{ type: 'submitName', name: string }} SubmitNameEvent
 * @typedef {{ type: 'chooseStage', stageId: string }} ChooseStageEvent
 * @typedef {{ type: 'stageReady', stageId: string }} StageReadyEvent
 * @typedef {{ type: 'stageFailed', stageId: string, reason?: string }} StageFailedEvent reason is diagnostic only.
 * @typedef {{ type: 'stageCompleted', stageId: string }} StageCompletedEvent From the session's completed event.
 * @typedef {{ type: 'fatal', reason: FatalReason }} FatalEvent
 * @typedef {BootedEvent | ActivateEvent | TickEvent | MenuEvent | CommandEvent | NewProfileEvent
 *   | SelectProfileEvent | ViewMapProfileEvent | DeleteProfileEvent | ConfirmAnswerEvent | SubmitNameEvent | ChooseStageEvent
 *   | StageReadyEvent | StageFailedEvent | StageCompletedEvent | FatalEvent} FlowEvent
 */

/**
 * Plain, serializable effects, run by the controller in array order.
 * @typedef {{ type: 'startStage', stageId: string, immune: boolean, ending?: true }} StartStageEffect Unload any stage,
 *   then load stageId; `ending` loads the final stage's completed session at its reunion point (a resumed ending).
 * @typedef {{ type: 'restartStage' }} RestartStageEffect Same path as R: the next session input restarts.
 * @typedef {{ type: 'unloadStage' }} UnloadStageEffect Idempotent.
 * @typedef {{ type: 'recordCompletion', stageId: string }} RecordCompletionEffect
 * @typedef {{ type: 'markCampaignComplete' }} MarkCampaignCompleteEffect Must be idempotent.
 * @typedef {{ type: 'markReunionSeen' }} MarkReunionSeenEffect
 * @typedef {{ type: 'markChapterInterludeSeen' }} MarkChapterInterludeSeenEffect
 * @typedef {{ type: 'markFinalPagesSeen' }} MarkFinalPagesSeenEffect
 * @typedef {{ type: 'markOpeningSeen' }} MarkOpeningSeenEffect
 * @typedef {{ type: 'createProfile', name: string, slotIndex?: SlotIndex }} CreateProfileEffect Also makes the new profile active.
 * @typedef {{ type: 'selectProfile', profileId: string }} SelectProfileEffect
 * @typedef {{ type: 'deleteProfile', profileId: string }} DeleteProfileEffect
 * @typedef {{ type: 'persistSave' }} PersistSaveEffect
 * @typedef {{ type: 'showHint', stageId: string }} ShowHintEffect
 * @typedef {{ type: 'playReunion', stageId: string }} PlayReunionEffect
 * @typedef {{ type: 'clearInput' }} ClearInputEffect Held keys and the time latch.
 * @typedef {{ type: 'resetFrameTiming' }} ResetFrameTimingEffect Fixed-step accumulator and previous frame time.
 * @typedef {{ type: 'announce', key: AnnounceKey }} AnnounceEffect Screen-reader message; its text lives in ui/copy.
 * @typedef {StartStageEffect | RestartStageEffect | UnloadStageEffect | RecordCompletionEffect
 *   | MarkCampaignCompleteEffect | MarkReunionSeenEffect | MarkChapterInterludeSeenEffect | MarkFinalPagesSeenEffect | MarkOpeningSeenEffect
 *   | CreateProfileEffect | SelectProfileEffect
 *   | DeleteProfileEffect | PersistSaveEffect | ShowHintEffect | PlayReunionEffect | ClearInputEffect
 *   | ResetFrameTimingEffect | AnnounceEffect} FlowEffect
 * @typedef {{ state: FlowState, effects: FlowEffect[] }} FlowResult
 */

/**
 * Local save (src/save/, src/game/progress.js). One JSON document per browser under a namespaced key.
 * @typedef {0 | 1 | 2} SlotIndex Profile slot; the index is the profile's identity.
 * @typedef {object} StageRecord
 * @property {boolean} completed
 * @property {string | null} firstCompletedAt ISO timestamp, or null when unknown.
 * @typedef {object} Profile
 * @property {string} name 1–16 code points; defaults to "Shade N" for slot N - 1.
 * @property {string} createdAt ISO timestamp.
 * @property {string} updatedAt ISO timestamp.
 * @property {string} lastPlayedAt ISO timestamp.
 * @property {string | null} lastStageId Castle map cursor.
 * @property {Record<string, StageRecord>} stages Keyed by stage id; ids unknown to the registry are kept.
 * @property {Record<string, boolean>} flags At most 32 names matching ^[a-z][a-zA-Z0-9]{0,31}$.
 * @typedef {object} VolumeSettings
 * @property {number} master 0..1
 * @property {number} music 0..1
 * @property {number} sfx 0..1
 * @property {number} ambience 0..1
 * @typedef {object} Settings Per device, not per profile.
 * @property {'en-US' | 'pt-BR' | 'es'} locale
 * @property {'hold' | 'toggle'} shiftMode
 * @property {VolumeSettings} volumes
 * @property {boolean} highContrast
 * @property {boolean | null} crt Null follows the build default.
 * @property {boolean} hintNotice False hides only the HUD's hint notice.
 * @property {Partial<Record<import('./input/bindings.js').BindingAction, import('./input/bindings.js').Binding[]>>} bindings
 *   Overrides for createBindings; {} keeps every default.
 * @typedef {object} SaveData
 * @property {string} schema Always 'half-past-shade.save'.
 * @property {number} version
 * @property {SlotIndex | null} activeSlot Always an occupied slot, or null.
 * @property {(Profile | null)[]} slots Exactly three entries.
 * @property {Settings} settings
 */

/**
 * @typedef {'unavailable' | 'quota' | 'security' | 'unknown'} StorageErrorCode
 * @typedef {{ ok: true, value: string | null } | { ok: false, error: StorageErrorCode }} StorageReadResult
 * @typedef {{ ok: true } | { ok: false, error: StorageErrorCode }} StorageWriteResult
 * @typedef {object} StorageAdapter Never throws.
 * @property {(key: string) => StorageReadResult} read
 * @property {(key: string, value: string) => StorageWriteResult} write
 * @property {(key: string) => StorageWriteResult} remove
 * @typedef {'fresh' | 'loaded' | 'migrated' | 'recovered-backup' | 'corrupt-reset' | 'newer-version'
 *   | 'memory-only'} SaveStatus
 * @typedef {{ save: SaveData, status: SaveStatus, persistent: boolean }} SaveLoadResult
 * @typedef {{ ok: true } | { ok: false, reason: 'not-persistent' | StorageErrorCode }} SaveCommitResult
 * @typedef {object} SaveStore
 * @property {() => SaveLoadResult} load Reads storage; call once at boot (calling again re-reads).
 * @property {() => SaveData} get Current in-memory document.
 * @property {SaveStatus} status
 * @property {boolean} persistent False for memory-only and newer-version.
 * @property {boolean} dirty
 * @property {() => string} now The injected clock, for reducers called by consumers.
 * @property {(reducer: (save: SaveData, now: string) => SaveData) => SaveData} update Marks dirty when the
 *   reference changes; never writes.
 * @property {() => SaveCommitResult} commit
 * @property {() => SaveCommitResult} commitIfDirty
 */

export {};
