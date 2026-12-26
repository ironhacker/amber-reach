// The shape of the land: a height map (carved, eroded, terraced) plus a 3D density field for everything
// a height map cannot do: overhangs, the arch, sea stacks, floating islands and the cave.
import { SIZE, HALF, RIVER, LAKES, CAVE, CAVE_ROOF, CAVE_LAKE, ISLANDS, PEAKS, rng, spline } from '../src/world.js';
import { noise, noise2, fbm, ridged, fbm3, lerp, clamp, sstep, smin, smax } from './noise.mjs';

export const CELL = 4, N = SIZE / CELL + 1;
const gauss = (x, w) => Math.exp(-x * x / (w * w));
export const coastX = z => -1690 + 150 * noise2(z / 560, 3.3) + 38 * noise2(z / 165, 9.1) + 125 * gauss(z + 330, 95) - 145 * gauss(z - 215, 75) - 60 * gauss(z + 700, 120);

export function baseHeight(x, z, far = false) {        // before erosion and rivers; also valid outside the square
  const s = x - coastX(z) + 14 * noise2(x / 55, z / 55);
  if (s < -400) return -46;
  let p = lerp(92, 345, sstep(-1700, 1350, x)) + 44 * fbm(x / 430, z / 430, 4, 5);
  const north = sstep(-60, -480, z + 90 * noise2(x / 400, 8)); p = lerp(p, 222 + 80 * fbm(x / 380, z / 380, 4, 31), north);
  p = lerp(p, 205 + 95 * fbm(x / 520, z / 520, 5, 77), sstep(820, 1180, z));                                           // southern hills
  p += sstep(1650, 2700, z + 160 * noise2(x / 500, 1)) * 640 * ridged(x / 900, z / 900, 6, 3);                          // southern range
  if (far) p = Math.max(p, 0) + 520 * sstep(-900, 1500, x) * sstep(2600, 5200, Math.hypot(x, z)) * ridged(x / 1700, z / 1700, 5, 8);
  p += sstep(2230, 2800, x + 120 * noise2(z / 300, 4)) * 520 * ridged(x / 800, z / 800, 6, 12) * (1 - .4 * far);
  p += sstep(-2150, -2800, z) * 560 * ridged(x / 850, z / 850, 6, 21) * sstep(-1700, -1100, x);
  const cd = Math.hypot(x - 1690, z - 280); p = lerp(p, 347 + 5 * noise2(x / 70, z / 70), sstep(460, 250, cd));          // the lip of the falls
  let m = p;
  const wx = x + 70 * fbm(x / 260, z / 260, 4, 40), wz = z + 70 * fbm(x / 260, z / 260, 4, 60);
  for (const [px, pz, h, r] of PEAKS) { const d = Math.hypot(wx - px, wz - pz) / (r * 1.32); if (d > 1.1) continue;
    const e = Math.max(0, 1 - d), rg = ridged(x / 330, z / 330, 6, px * .01); m = smax(m, 190 + (h - 190) * (Math.pow(e, 1.35) * .8 + e * (rg - .42) * .75), 34); }
  { const d = Math.hypot((wx + 1140) / 470, (wz + 1150) / 640), e = sstep(1.04, .3, d);                                 // the mountain with the cave in it
    m = smax(m, 60 + 520 * e + e * 420 * (ridged(x / 420, z / 420, 6, 91) - .3), 30); }
  const beach = 22 + 26 * noise2(z / 90, 5) + 70 * gauss(z + 330, 90), rise = 46 + 20 * noise2(z / 60, 15);
  if (s < 420) { const land = sstep(beach, beach + rise, s), low = s < 0 ? Math.max(-46, s * .16 - 1) : s * .085 - 1;
    m = lerp(low, m, s < beach ? 0 : land); }
  return m;
}
// ----- erosion: rain drops that pick up soil on slopes and drop it in hollows -----
function erode(H, W, drops, seed) {
  const R = rng(seed), rad = 2, brush = []; let bs = 0; for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) { const w = Math.max(0, rad + .5 - Math.hypot(i, j)); if (w) { brush.push([i + j * N, w]); bs += w; } } brush.forEach(b => b[1] /= bs);
  for (let d = 0; d < drops; d++) {
    let x = 4 + R() * (N - 9), z = 4 + R() * (N - 9), dx = 0, dz = 0, v = 1, water = 1, sed = 0;
    if (W[(x | 0) + (z | 0) * N] < .05) continue;
    for (let s = 0; s < 52; s++) {
      const i = x | 0, j = z | 0, o = i + j * N, u = x - i, w = z - j, a = H[o], b = H[o+1], c = H[o+N], e = H[o+N+1];
      const gx = (b - a) * (1 - w) + (e - c) * w, gz = (c - a) * (1 - u) + (e - b) * u, h = lerp(lerp(a, b, u), lerp(c, e, u), w);
      dx = dx * .1 - gx * .9; dz = dz * .1 - gz * .9; const l = Math.hypot(dx, dz); if (l < 1e-6) break; dx /= l; dz /= l; x += dx; z += dz; if (x < 4 || z < 4 || x > N - 5 || z > N - 5) break;
      const i2 = x | 0, j2 = z | 0, o2 = i2 + j2 * N, u2 = x - i2, w2 = z - j2, h2 = lerp(lerp(H[o2], H[o2+1], u2), lerp(H[o2+N], H[o2+N+1], u2), w2), dh = h2 - h, cap = Math.max(-dh / CELL, .01) * v * water * 5;
      if (sed > cap || dh > 0) { const q = dh > 0 ? Math.min(dh, sed) : (sed - cap) * .3; sed -= q; H[o] += q*(1-u)*(1-w); H[o+1] += q*u*(1-w); H[o+N] += q*(1-u)*w; H[o+N+1] += q*u*w; }
      else { const q = Math.min((cap - sed) * .34, -dh) * W[o]; for (const [k, bw] of brush) H[o+k] -= q * bw; sed += q; }
      v = Math.sqrt(Math.max(.1, v * v - dh * .6)); water *= .985;
    }
  }
}
const terrace = (e, per, bench, cliff) => { const k = Math.floor(e / per), f = e / per - k; return per * (k + (f < bench ? f / bench * (1 - cliff) : 1 - cliff + cliff * sstep(bench, .97, f))); };

export const RP = spline(RIVER, 24);                   // fine river centre line
export function buildHeights(log) {
  const f32 = () => new Float32Array(new SharedArrayBuffer(N * N * 4)), H = f32(), K = f32(), D = f32(), G = f32(), W = f32();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, h = H[i + j * N] = baseHeight(x, z), ed = Math.min(i, j, N - 1 - i, N - 1 - j) * CELL;
    W[i + j * N] = sstep(0, 260, ed) * sstep(2, 40, h) * (.35 + .65 * sstep(230, 420, h)); }
  log('base height'); erode(H, W, 900000, 5); log('erosion');
  for (const l of LAKES) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, d = Math.hypot(x - l.x, z - l.z); if (d > l.r * 2.2) continue; const q = d / l.r + .28 * noise2(x / 120, z / 120) + .08 * noise2(x / 34, z / 34), o = i + j * N;
    const bank = l.y + 3 + 9 * Math.max(0, q - 1); H[o] = lerp(H[o], bank, sstep(1.9, 1.15, q)); if (q < 1.08) H[o] = Math.min(H[o], l.y + 3 - 14 * sstep(1.08, .82, q)); }
  // channels from the high lake to the lip of each fall
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF; if (x < 1500 || x > 2060 || Math.abs(z - 285) > 330) continue;
    for (const f of FALLS) { const ax = 1900, az = 250, dx = f.x - ax, dz = f.z - az, L = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1.25), d = Math.hypot(x - ax - dx * t, z - az - dz * t) + 6 * noise2(x / 30, z / 30); const o = i + j * N; H[o] = Math.min(H[o], lerp(336.5, H[o], sstep(f.w * .36, f.w * .5 + 9, d))); } }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, o = i + j * N; let b = 1e18, q = null; D[o] = 9999; if (z < 0 || z > 1200) continue;
    for (const p of RP) { const d = (x-p[0])**2 + (z-p[1])**2; if (d < b) { b = d; q = p; } } const d = Math.sqrt(b), [, , yr, w, wall] = q; D[o] = d;
    const side = 62 * noise2(x / 230, z / 230) + 130 * Math.max(0, noise2(x / 370 + 4, z / 370) - .12) * 1.2 + 26 * noise2(x / 74, z / 74) + 10 * noise2(x / 27, z / 27), cirque = sstep(1330, 1460, x);
    const dw = d - side * sstep(w * .7, w * 1.7, d) * (1 - .8 * cirque), r = clamp((dw - w) / wall), rim = H[o]; if (r >= 1) continue;
    const bed = yr + 2.6 - 9 * sstep(w * .82, w * .5, d) + 3.5 * sstep(w * .8, w * 1.1, d) + 1.5 * noise2(x / 24, z / 24);
    let e = bed + Math.max(0, rim - bed) * lerp(r, r * r * (3 - 2 * r), .35); const st = sstep(0, .12, r) * sstep(1, .93, r);
    e = lerp(e, terrace(terrace(e + 7 * noise2(x / 150, z / 150), 71, .56, .74), 23.5, .5, .5), .9 * st); e = lerp(e, bed + (rim - bed) * sstep(.12, .5, r), cirque);
    H[o] = Math.min(rim, Math.max(bed, e)); K[o] = sstep(1, .97, r) * sstep(-1980, -1780, x); if (r <= 0) K[o] = .999; }
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = i + j * N; G[o] = Math.hypot(H[o+1] - H[o-1], H[o+N] - H[o-N]) / (2 * CELL); }
  { const s = G.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const o = i + j * N; let m = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) m += s[o + a + b * N]; G[o] = m / 9; } }
  log('canyon'); return { H, K, D, G };
}
const FC = [1500, 285];                                 // the falls stand round the head of the canyon: angle, width
export const FALLS = [[-41, 74], [33, 96], [-78, 26], [74, 30], [-12, 13], [11, 10]].map(([a, w]) => { const r = 176, t = a * Math.PI / 180; return { a: t, w, x: FC[0] + Math.cos(t) * r, z: FC[1] + Math.sin(t) * r }; });

export const bil = (A, x, z) => { x = clamp((x + HALF) / CELL, 0, N - 1.001); z = clamp((z + HALF) / CELL, 0, N - 1.001); const i = x | 0, j = z | 0, o = i + j * N; x -= i; z -= j; return lerp(lerp(A[o], A[o+1], x), lerp(A[o+N], A[o+N+1], x), z); };
const caps = (x, y, z, a, b) => { const dx = b[0]-a[0], dy = b[1]-a[1], dz = b[2]-a[2], t = clamp(((x-a[0])*dx + (y-a[1])*dy + (z-a[2])*dz) / (dx*dx + dy*dy + dz*dz)); return lerp(a[3], b[3], t) - Math.hypot(x-a[0]-dx*t, y-a[1]-dy*t, z-a[2]-dz*t); };
export const strata = (y, w = 0) => { const q = y + w; return noise2(q / 13, 2.2) * .7 + noise2(q / 5.2, 7.7) * .35 + noise2(q / 31, 5.1) * .6; };

export const STACKS = [                                 // [x, z, radius, top]: buttes in the canyon, stacks in the sea
  [648, 548, 25, 196], [812, 688, 31, 222], [985, 610, 20, 168], [470, 742, 22, 150], [-1868, 470, 20, 74], [-1985, 815, 27, 98], [-1850, -640, 25, 92], [-1902, -735, 14, 52], [-1888, -40, 19, 66], [-1935, 70, 11, 38], [-1800, -480, 12, 44], [-2080, -420, 17, 58],
];
const ARCH = { x: -452, z: 398, dx: .963, dz: -.267 };
export function stackSdf(x, y, z) { let d = 1e3;
  for (const [sx, sz, r, h] of STACKS) { const q = Math.hypot(x - sx, z - sz); if (q > r * 3 + 30) continue; const t = clamp(y / h), rr = r * (1.25 - .5 * t + .5 * Math.max(0, .16 - t) * 4) * (1 + .13 * strata(y, sx)) + 5 * noise(x / 19, y / 40, z / 19); d = smin(d, smax((q - rr) * .9, y - h - 5 * noise2(x / 12, z / 12), 9), 3); }
  { const ax = x - ARCH.x, az = z - ARCH.z, w = ax * ARCH.dx + az * ARCH.dz, u = -ax * ARCH.dz + az * ARCH.dx; if (Math.abs(w) < 70 && Math.abs(u) < 190) { const n = 5 * noise(x / 24, y / 24, z / 24), lo = 143 - 118 * (u / 74) ** 2, hi = 178 + 5 * noise2(u / 30, 3);
      d = smin(d, smax(smax(Math.abs(w) - 15 - 10 * (Math.abs(u) / 100) ** 2 - 2.5 * strata(y), y - hi, 8), (lo - y) / (1 + Math.abs(u) / 40), 8) + n, 12); } }
  return d; }
export function islandTop(I, x, z) { const [cx, cy, cz, r] = I, q = Math.hypot(x - cx, z - cz) / r; return cy + r * (.10 * fbm(x / (r * .8), z / (r * .8), 4, cx) * 2 + .13 * (1 - q * q)); }
export function islandSdf(x, y, z) { let d = 1e3;
  for (const I of ISLANDS) { const [cx, cy, cz, r] = I, X = x - cx, Z = z - cz, q = Math.hypot(X, Z); if (q > r * 1.9 || y > cy + r || y < cy - r * 2) continue;
    const R = r * (1 + .34 * noise2(X / (r * .75) + cx, Z / (r * .75)) + .12 * noise2(X / (r * .24), Z / (r * .24) + cz)), k = q / R, top = islandTop(I, x, z);
    const bot = cy - r * (1.02 * Math.pow(Math.max(0, 1 - k), .8) * (.8 + .75 * noise2(X / (r * .3) + 9, Z / (r * .3))) + .10), side = (q - R) * .8 + r * .035 * strata(y * 60 / r, cx);
    d = Math.min(d, smax(smax(y - top, (bot - y) * .62, r * .06), side, r * .09)); }
  return d; }
const cones = []; {                                     // drip-stone in the cave: [x, y, z, length (down is negative), radius]
  const R = rng(99), C = CAVE[4]; for (let i = 0; i < 46; i++) { const a = R() * 6.283, q = 26 + R() * 74, up = R() < .68; cones.push([C[0] + Math.cos(a) * q, C[1] + (up ? 1 : -1) * Math.sqrt(Math.max(400, 128 ** 2 - q * q)), C[2] + Math.sin(a) * q, up ? -(22 + R() * R() * 66) : 24 + R() * 34, 5 + R() * 6]); }
  for (let k = 0; k < 40; k++) { const i = 1 + R() * 7 | 0, t = R(), a = CAVE[i], b = CAVE[i+1], r = lerp(a[3], b[3], t); if (i === 3 || i === 4) continue; const s = (R() - .5) * r * 1.5; cones.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) + Math.sqrt(r * r - s * s) + 5, lerp(a[2], b[2], t) + s, -(12 + R() * 14), 4 + R() * 3]); } }
export function caveAir(x, y, z) {                      // positive inside the tunnel
  if (x > -520 || x < -1900 || z > -820 || z < -1480) return -1e3; let f = -1e3;
  for (let i = 0; i < CAVE.length - 1; i++) f = smax(f, caps(x, y, z, CAVE[i], CAVE[i+1]), 22);
  { const p = CAVE_ROOF.from, t = clamp((y - p[1]) / 330), X = p[0] + 40 * t, Z = p[2] - 25 * t; if (y > p[1] - 30) f = smax(f, CAVE_ROOF.r + 14 * t - Math.hypot(x - X, z - Z), 24); }
  if (f < -40) return f;
  f += 9 * noise(x / 46, y / 38, z / 46) + 6 * (1 - 2 * Math.abs(noise(x / 26, y / 19, z / 26))) - 3 + 2.4 * strata(y, 10 * noise2(x / 60, z / 60));
  if (f > -8) for (const [cx, cy, cz, l, r] of cones) { const q = Math.hypot(x - cx, z - cz); if (q > r * 2.2) continue; const t = (y - cy) / l; if (t < -.4 || t > 1) continue; f = smin(f, (q - r * (1 - Math.max(0, t)) ** .8 * (1.15 + .5 * Math.max(0, 1 - t * 3)) - .7 * Math.sin(y * .5 + cx)) * .9, 6); }
  return f; }
// Distance-like density: positive in air, negative in rock.
export function density(g, x, y, z) {
  const h = bil(g.H, x, z), s = Math.min(3.2, bil(g.G, x, z)), a = (y - h) / Math.sqrt(1 + s * s); let f = a;
  if (Math.abs(a) < 26) { const k = bil(g.K, x, z), st = sstep(.55, 1.5, s); if (st > 0 && y > 1) f -= st * (k > .02 ? 4.2 * strata(y, 9 * noise2(x / 130, z / 130)) + 3.5 * noise(x / 21, y / 34, z / 21) : 6.5 * (1 - 2 * Math.abs(noise(x / 41, y / 30, z / 41))) - 2 + 4.2 * noise(x / 15, y / 12, z / 15) + 1.8 * strata(y, 26 * noise2(x / 90, z / 90))); }
  f = Math.min(f, stackSdf(x, y, z)); if (y > 330) f = Math.min(f, islandSdf(x, y, z));
  const c = caveAir(x, y, z); if (c > -60) f = smax(f, c, 5);
  return f; }
