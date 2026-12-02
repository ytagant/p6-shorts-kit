// Boston 1919 geography, shared by the world builder (main.js) and the staging (story.js).
// Flat plain (y = 0) in every direction. Commercial Street runs north-south at x ~ 0.
// The giant molasses tank stands north (0, -38); brick warehouses flank the street;
// the fire station is east (x 16, z 8); the elevated railway runs west (x -16).
export const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const LAND_Y = 0, SEA_Y = 0;

/** normalised distance from the field centre (kept for engine compatibility) */
export const islandR = (x, z) => Math.hypot(x / 104, z / 88);

export const groundAt = (x, z, p = 0) => {
  void x; void z; void p;
  return LAND_Y;
};

// ---- world state derived from story progress p (here: 0 = the tank stands, 1 = the smell lingers) ----
/** story progress p (here: 0 = the tank stands, 1 = Boston remembers) */
export const shipsIn = (p) => sstep(0.55, 0.8, p);
