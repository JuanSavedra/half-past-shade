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
