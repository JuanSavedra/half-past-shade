// @ts-check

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
 * @typedef {{ polygon: Point2[], structureId?: string, role?: string }} ShadowPolygon
 * @typedef {{ update(sun: SunState): ShadowPolygon[] }} ShadowField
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
 * Input consumed by stepSession, built in src/main.js from the resolved Intent.
 * @typedef {{ movement: MovementInput, timeDirection: TimeDirection, restart: boolean }} SessionInput
 */

/**
 * @typedef {'alive' | 'dying' | 'complete'} SessionPhase
 * @typedef {object} Session
 * @property {PlayerState} player
 * @property {ClockState} clock
 * @property {SunState} sun
 * @property {ShadowPolygon[]} shadows
 * @property {SessionPhase} phase
 * @property {number} deathElapsed Seconds since death started.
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
 *
 * Reserved, not emitted yet; their owners may adjust the payload but not the type.
 * @typedef {{ type: 'lampToggled', lampId: string, hour: number, on: boolean }} LampToggledEvent
 * @typedef {{ type: 'pushed', mechanismId: string, from: Point2, to: Point2 }} PushedEvent
 * @typedef {Record<string, number | string | boolean | null>} MechanismStateRecord
 * @typedef {{ type: 'mechanismChanged', mechanismId: string, mechanismType: string, state: MechanismStateRecord, previous: MechanismStateRecord }} MechanismChangedEvent
 *
 * @typedef {DiedEvent | ResetEvent | CompletedEvent | HourCrossedEvent | TimeLimitReachedEvent
 *   | LampToggledEvent | PushedEvent | MechanismChangedEvent} SessionEvent
 *
 * @typedef {{ session: Session, events: SessionEvent[] }} SessionStepResult
 */

/**
 * Stage exits as they exist today: a touch flag (levels/first-shade.json, contact includes the
 * creature radius) or a rectangle entered by the creature center (levels/forest-entrance.json).
 * @typedef {{ kind: 'flag', x: number, y: number, radius: number }} FlagExit
 * @typedef {Rect & { kind?: undefined }} RectExit
 * @typedef {FlagExit | RectExit} LevelExit
 */

/**
 * Compiled world passed to the session (built by createLevelWorld in src/world/level.js).
 * @typedef {object} World
 * @property {Point2} start
 * @property {Bounds} bounds
 * @property {LevelExit} [exit]
 * @property {Rect[]} colliders
 * @property {ShadowField} shadowField
 * @property {TimeWindow} [time] Defaults to CLOCK.defaultWindow.
 * @property {SunSettings} [sun] Defaults to SUN.
 */

/**
 * Level JSON as it exists today (levels/first-shade.json, levels/forest-entrance.json,
 * levels/castle-courtyard.json). F-08 defines the validated schema and replaces this loose description.
 * @typedef {{ id: string, type: string, x: number, y: number } & Record<string, unknown>} LevelStructure
 * @typedef {object} Level
 * @property {string} id
 * @property {string} name
 * @property {Bounds} bounds
 * @property {Point2} start
 * @property {LevelExit} [exit]
 * @property {LevelStructure[]} [structures]
 * @property {TimeWindow} [time]
 * @property {LevelSun} [sun]
 */

/**
 * Current campaign state (src/game/campaign.js). F-09 replaces the hard-coded stage list with the registry.
 * @typedef {{ stageId: string, session: Session }} CampaignState
 * @typedef {{ campaign: CampaignState, events: SessionEvent[] }} CampaignStepResult
 */

/**
 * Input contract produced by resolveActions (src/input/actions.js) and consumed by src/main.js.
 * move is screen space (x: +1 right, y: +1 down) and is zero whenever timeDirection is nonzero.
 * timeDirection: 0 outside time mode, +1 advances, -1 rewinds. The remaining fields are fresh-press edges.
 * @typedef {object} Intent
 * @property {Point2} move Movement vector.
 * @property {-1 | 0 | 1} timeDirection
 * @property {boolean} interact
 * @property {boolean} restart
 * @property {boolean} pause
 * @property {boolean} debug
 */

/**
 * Player-facing text for one stage (en-US). File: src/ui/copy/stages/<stageId>.js.
 * @typedef {object} StageCopy
 * @property {string} name
 * @property {string} [chapter]
 * @property {string[]} [hints] Progressive: [vague, direct].
 */

export {};
