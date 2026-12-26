// World layout shared by the offline baker (tools/) and the game.
// Units are metres, y = 0 is the sea. x runs east, z runs south. The sun hangs over the western sea.

export const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
export const SUN = norm([-0.80, 0.34, 0.46]);           // direction *towards* the sun
export const SIZE = 5120, HALF = SIZE / 2;              // the detailed, flyable square
export const TILE = 320, TILES = SIZE / TILE;           // terrain is drawn in tiles
export const SDF = { cell: 16, min: [-HALF, -64, -HALF], n: [321, 72, 321] };   // distance-to-rock grid
export const LIGHT_SCALE = 6;                           // baked light is stored as sqrt(L / scale)
export const SUN_COLOR = [5.6, 3.55, 1.85];
export const BOUNDS = 2250;                             // the wind turns you back before the edge

// The river, from the sea up to the foot of the falls: [x, z, water level, half width of floor, width of wall]
export const RIVER = [
  [-2100, 660, 0, 210, 300], [-1700, 600, 0, 110, 200], [-1330, 700, 1, 62, 170], [-960, 655, 3, 50, 150], [-630, 450, 6, 44, 150],
  [-270, 350, 9, 40, 130], [60, 465, 12, 40, 125], [390, 660, 16, 66, 190], [730, 620, 20, 84, 235], [1050, 420, 25, 62, 190],
  [1290, 310, 32, 76, 150], [1500, 285, 38, 128, 90],
];
export const LAKES = [                                  // [x, z, level, radius]
  { x: 2060, z: 240, y: 341, r: 230 }, { x: -80, z: -1900, y: 236, r: 210 }, { x: 620, z: 1560, y: 214, r: 190 },
];
// Tunnel through the western mountain: [x, y, z, radius]
export const CAVE = [
  [-640, 452, -1340, 58], [-760, 436, -1315, 44], [-890, 398, -1265, 42], [-1020, 345, -1200, 66], [-1150, 312, -1150, 112],
  [-1275, 268, -1125, 72], [-1400, 216, -1085, 44], [-1530, 168, -1030, 46], [-1660, 130, -985, 54], [-1790, 112, -950, 66],
];
export const CAVE_LAKE = { x: -1150, z: -1150, y: 226, r: 150 };
export const CAVE_ROOF = { from: [-1130, 380, -1165], r: 26 };  // a hole in the chamber roof that lets the sky in
export const ISLANDS = [                                // floating islands: [x, y, z, radius]
  [-170, 566, -1590, 128], [-440, 622, -1440, 78], [90, 664, -1400, 70], [-90, 505, -1250, 52], [-380, 515, -1760, 66],
  [330, 598, -1690, 92], [-590, 556, -1640, 48], [150, 742, -1560, 40], [-250, 716, -1420, 34], [480, 520, -1450, 44],
];
export const PEAKS = [                                  // summits that stand above the cloud sea: [x, z, height, radius]
  [820, -760, 905, 420], [1230, -1120, 800, 380], [1720, -640, 860, 430], [560, -1230, 690, 260], [1500, -1650, 980, 520], [900, -1700, 780, 380],
  [2150, -1250, 900, 500], [1120, -520, 610, 200], [340, -820, 610, 260],
];
export const CLOUD_SEA = { x: 1160, z: -1080, r: 1420, y: 462 };

// The scenic tour: a closed loop, flown from the river mouth up the canyon and round by the north.
export const ROUTE = [
  [-1850, 92, 640], [-1540, 86, 625], [-1290, 88, 690], [-960, 90, 655], [-660, 92, 470], [-280, 88, 345], [60, 84, 462], [390, 92, 645], [730, 104, 615],
  [1040, 122, 425], [1270, 142, 318], [1440, 172, 235], [1560, 222, 285], [1470, 278, 385], [1330, 330, 330], [1370, 384, 200], [1520, 438, 90], [1600, 490, -90],
  [1510, 536, -330], [1400, 556, -600], [1225, 572, -770], [1078, 582, -905], [995, 584, -1060], [870, 584, -1210], [640, 586, -1390], [430, 592, -1530], [250, 604, -1520], [60, 600, -1500],
  [-120, 604, -1390], [-300, 580, -1330], [-470, 510, -1345], [-640, 452, -1340], [-760, 434, -1315], [-890, 396, -1265], [-1020, 345, -1205], [-1150, 306, -1150],
  [-1275, 264, -1125], [-1400, 215, -1085], [-1530, 167, -1030], [-1660, 128, -985], [-1800, 106, -935], [-1960, 96, -780], [-2030, 88, -540], [-2010, 82, -260],
  [-1960, 80, 20], [-1970, 84, 300], [-2010, 90, 520],
];

// Rising warm air: [x, z, radius, bottom, top, strength m/s]
export const THERMALS = [
  [1455, 290, 175, 40, 520, 9], [390, 655, 95, 20, 420, 7], [-660, 470, 80, 20, 380, 7], [-1760, 330, 130, 0, 420, 7], [-1930, -420, 140, 0, 420, 7],
  [60, -1080, 150, 240, 660, 8], [-560, -900, 150, 240, 640, 8], [900, 1250, 170, 200, 640, 7], [-700, 1350, 170, 150, 600, 7], [1350, -330, 150, 380, 720, 7],
];

export const ZONES = [
  { name: 'The River Gate', line: 'Where the canyon opens to the sea', at: [-1650, 610], r: 330, chord: [98, 146.8, 220, 293.7] },
  { name: 'The Amber Canyon', line: 'Two hundred million years of evening light', at: [30, 480], r: 1330, chord: [110, 164.8, 220, 277.2] },
  { name: 'The Thunder Stair', line: 'Keep the sun behind you and look for the rainbow', at: [1480, 290], r: 330, chord: [123.5, 185, 247, 370] },
  { name: 'The Sea of Clouds', line: 'Only the oldest mountains reach this high', at: [1150, -950], r: 950, chord: [130.8, 196, 293.7, 392] },
  { name: 'The Untethered Isles', line: 'They let go of the ground long ago', at: [-60, -1500], r: 480, chord: [146.8, 220, 329.6, 440] },
  { name: 'The Lantern Deep', line: 'The mountain keeps its own stars', at: [-1150, -1150], r: 0, chord: [82.4, 123.5, 196, 246.9] },
  { name: 'The Last Light Coast', line: 'The day ends here, and takes its time', at: [-1950, -250], r: 720, chord: [98, 146.8, 246.9, 293.7] },
  { name: 'The Long Meadows', line: 'Warm air rises over the southern hills', at: [100, 1600], r: 1000, chord: [110, 165, 247, 330] },
];

// Hidden things. `at` is where you have to fly; the scene itself is built in src/finds.js.
export const FINDS = [
  { id: 'balloon', name: 'The Quiet Balloon', line: 'Someone else came up to watch the evening', at: [1960, 640, -960] },
  { id: 'wreck', name: 'The Cove Wreck', line: 'The sea brought her in, and the sand kept her', at: [-1572, 26, -325] },
  { id: 'lighthouse', name: 'The Old Light', line: 'Still burning, though no ships come', at: [-1790, 95, 215] },
  { id: 'stones', name: 'The Sky Circle', line: 'Raised before the island ever left the ground', at: [90, 690, -1400] },
  { id: 'colossus', name: 'The Keeper of the Falls', line: 'Carved by hands no one remembers', at: [1640, 170, 285] },
  { id: 'heart', name: 'The Heart of the Mountain', line: 'It beats about once a minute', at: [-1135, 292, -1072] },
  { id: 'cabin', name: "The Hermit's Window", line: 'The kettle is always on', at: [655, 238, 1378] },
  { id: 'whale', name: 'The Evening Whale', line: 'She surfaces when the light turns gold', at: [-2130, 20, -120] },
];

// Built things to fly around: [x, z, bottom, top, radius]
export const SOLIDS = [[1634, 285, 30, 165, 27], [-1790, 215, 50, 92, 6], [1986, -980, 636, 668, 12]];

export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
// Catmull-Rom through a closed or open list of points; returns evenly parameterised samples.
export function spline(pts, per, closed = false) {
  const n = pts.length, out = [], g = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
    for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t; out.push(b.map((_, q) => .5 * (2*b[q] + (c[q]-a[q])*t + (2*a[q]-5*b[q]+4*c[q]-d[q])*t2 + (3*b[q]-a[q]-3*c[q]+d[q])*t3))); } }
  if (!closed) out.push(pts[n - 1]); return out;
}
