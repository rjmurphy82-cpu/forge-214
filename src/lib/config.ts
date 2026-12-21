// Product identity. Change the name here and it updates everywhere.
export const APP_NAME = "Forge 214";
export const APP_TAGLINE = "Strength & performance tracking for District 214";
export const DISTRICT_NAME = "High School District 214";
export const DISTRICT_SHORT = "D214";

// Default weight classes (lbs) used by the record board filters.
export const WEIGHT_CLASSES: Record<"M" | "F", number[]> = {
  M: [132, 148, 165, 181, 198, 220, 242, 275],
  F: [105, 114, 123, 132, 148, 165, 181, 198],
};

// Lifts that make up the "Power Total" board (by exercise slug).
export const TOTAL_LIFTS = ["back-squat", "bench-press", "power-clean"];
export const TOTAL_CLUBS: Record<"M" | "F", number> = { M: 1000, F: 500 };
