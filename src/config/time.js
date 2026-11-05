// @ts-check
// Player-controlled per-stage clock.
export const CLOCK = {
  hoursPerSecond: 1, // same rate for advancing and rewinding
  hoursPerDay: 24, // used only to map unwrapped hours to time of day
  maxHour: 48, // upper bound of the unwrapped hour range
  defaultWindow: { min: 6, max: 30 }, // fallback for levels and fixtures without "time"
};
