// Gradient noise and small maths helpers for the baker.
import { rng } from '../src/world.js';
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const P = new Uint8Array(1024), R = rng(4711); { const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = R() * (i + 1) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) P[i] = p[i & 255]; }
const g3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
  const u = x*x*x*(x*(x*6-15)+10), v = y*y*y*(y*(y*6-15)+10), w = z*z*z*(z*(z*6-15)+10), a = X & 255, b = Y & 255, c = Z & 255;
  const A = P[a] + b, B = P[a + 1] + b, aa = P[A] + c, ab = P[A + 1] + c, ba = P[B] + c, bb = P[B + 1] + c;
  return lerp(lerp(lerp(g3(P[aa],x,y,z), g3(P[ba],x-1,y,z), u), lerp(g3(P[ab],x,y-1,z), g3(P[bb],x-1,y-1,z), u), v),
    lerp(lerp(g3(P[aa+1],x,y,z-1), g3(P[ba+1],x-1,y,z-1), u), lerp(g3(P[ab+1],x,y-1,z-1), g3(P[bb+1],x-1,y-1,z-1), u), v), w);
}
const GX = [1,-1,1,-1,1.414,-1.414,0,0], GZ = [1,1,-1,-1,0,0,1.414,-1.414];
export function noise2(x, z) {                          // roughly -1..1
  const X = Math.floor(x), Z = Math.floor(z); x -= X; z -= Z; const u = x*x*x*(x*(x*6-15)+10), v = z*z*z*(z*(z*6-15)+10), a = P[X & 255] + (Z & 255), b = P[(X & 255) + 1] + (Z & 255);
  const g = (h, p, q) => GX[h & 7]*p + GZ[h & 7]*q;
  return lerp(lerp(g(P[a],x,z), g(P[b],x-1,z), u), lerp(g(P[a+1],x,z-1), g(P[b+1],x-1,z-1), u), v);
}
export const fbm = (x, z, o = 5, s = 0) => { let f = 0, a = .5; for (let i = 0; i < o; i++) { f += a * noise2(x + s + i*19.7, z - s + i*7.3); x *= 2.03; z *= 2.03; a *= .5; } return f; };
export const ridged = (x, z, o = 6, s = 0) => { let f = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(noise2(x + s + i*13.1, z + s*.7 + i*5.9)); n *= n; f += a * n * w; w = clamp(n * 1.6); x *= 2.07; z *= 2.07; a *= .5; } return f; };  // 0..~1
export const fbm3 = (x, y, z, o = 4) => { let f = 0, a = .5; for (let i = 0; i < o; i++) { f += a * noise(x + i*17.1, y + i*3.7, z + i*9.3); x *= 2.02; y *= 2.02; z *= 2.02; a *= .5; } return f; };
