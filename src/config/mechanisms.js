// @ts-check
// Clock-driven mechanisms.

// Portcullis gate: geometry defaults, push clearance, free-side sampling, and cosmetic lift ramps.
export const GATE = {
  barSpacing: 0.5, // default spacing used to derive the bar count
  barWidth: 0.14, // bar size along the gate length
  railHeights: [0.3, 0.75], // fractions of h where the horizontal rails sit
  railThickness: 0.16, // vertical size of each rail
  pushClearance: 0.001, // extra gap between the pushed creature and the bars
  validationStep: 0.05, // lateral and normal sampling step of the free-side check
  viewRiseHours: 0.25, // cosmetic: bars start rising this long before openFrom (still closed)
  viewDropHours: 0.05, // cosmetic: bars finish dropping this long after openTo (already closed)
};

// Awning: a floating striped fabric slab that unrolls from its anchor edge and rolls back up.
export const AWNING = {
  transitionHours: 0.25, // default unroll/roll duration in clock hours
  postWidth: 0.65, // square anchor posts; same as STRUCTURES.postWidth
  minSlabLength: 1e-6, // slabs shorter than this are treated as retracted
};

// Awning view (cosmetic only; never an occluder).
export const AWNING_VIEW = {
  stripeColors: [0xc8574f, 0xf4dcb8], // warm red and cream fabric
  stripeWidth: 0.6, // stripes run perpendicular to the anchor edge
  rollDiameter: 0.22, // rolled fabric along the anchor edge
  hemDepth: 0.12, // darker hem strip along the free edge, inside the slab
  hemColor: 0x9c3f43,
  hoodOverhang: 0.12, // cassette hood over the roll, against the facade
  hoodRise: 0.16, // hood top above the roll
  barSize: 0.12, // rigid front bar under the free edge
  armThickness: 0.07, // folding lateral arms just under the fabric
  armDrop: 0.08, // arm centerline below the fabric's underside
  armSlack: 0.05, // each arm half is this much longer than half the full projection
  armSpacing: 5, // about one arm per this length of anchor edge (always an even count, at least two)
  armMargin: 0.35, // arm shoulders inset from the fabric's side edges
};

// Clock hand: the floating hour hand of a clock tower; an occluder only, never a collider.
export const CLOCK_HAND = {
  defaultDegreesPerHour: 30, // a real hour hand: twice the sun's 15°/h
  maxDegreesPerHour: 30, // faster rates (a minute hand) strobe at fast-forward and are rejected
  pivotTolerance: 1e-6, // how far the pivot may sit from the center of its tower
};

// Clock hand view (cosmetic only). Hour marks and the minute hand never cast analytical shadow.
export const CLOCK_HAND_VIEW = {
  color: 0xd1a155, // gilded hand; same as CASTLE.gold
  markColor: 0xf4e3b5, // hour marks on the spire eave
  markInnerRadius: 1.02, // fraction of the tower radius where a mark starts
  markOuterRadius: 1.22, // fraction of the tower radius where a mark ends; inside the 1.23 spire ring
  markWidth: 0.12,
  markNoonWidth: 0.24, // the mark at the hand's midnight/noon position is larger
  markHeight: 0.06, // rises this far above the eave
  minuteHandLengthFraction: 1.15, // of the tower radius, so it stays inside the mark ring
  minuteHandWidth: 0.18,
  minuteHandThickness: 0.04,
  minuteHandGap: 0.02, // below the hour hand's underside
  spindleRadius: 0.16, // cosmetic gilded spindle from the spire apex up to the hand's underside
  bossRadius: 0.42, // cosmetic cap on top of the hand at its pivot
  bossHeight: 0.14,
};

// Rotors: clock-driven parts that turn continuously with the unwrapped stage hour (the windmill).
export const ROTOR = {
  minClearance: 2.4, // lowest rotor point above the ground; above the creature's visual height
  maxRateDegreesPerHour: 180, // faster rotors strobe at fast-forward and are rejected
};

// Windmill: a static body, a floating hub, and sails turning in a vertical plane; only the body collides.
export const WINDMILL = {
  hubRadius: 0.35, // half the hub box size across the axis (horizontal and vertical)
  hubDepth: 0.4, // hub box size along the axis
  maxBlades: 8,
};

// Windmill view (cosmetic only). Spars and the axle never cast analytical shadow.
export const WINDMILL_VIEW = {
  sailColor: 0xe9d7b0, // canvas sails
  frameColor: 0x8a5a3c, // wooden spars, hub, and axle
  bodyColor: 0xcfae8e, // plastered body
  trimColor: 0xa4523f, // band on top of the body
  sparWidth: 0.2, // square spar along each sail's center line, from the hub to the tip; pokes out of the canvas
  trimHeight: 0.18,
};
