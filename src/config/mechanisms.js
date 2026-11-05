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
};
