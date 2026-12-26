// Questions about the land that the flight model asks. No three.js here, so the tests can fly without a browser.
import { SDF, SIZE, HALF, CAVE, SOLIDS } from './world.js';

// Heights on the CPU: ground level and the top edge of the land's shadow.
export function makeRelief({ head }) { const { n } = head.relief, D = head.reliefData, f = (x, z, c) => { x = Math.max(0, Math.min(n - 1.001, (x + HALF) / SIZE * n - .5)); z = Math.max(0, Math.min(n - 1.001, (z + HALF) / SIZE * n - .5)); const i = x | 0, j = z | 0, o = (i + j*n)*2 + c; x -= i; z -= j; return ((D[o]*(1-x) + D[o+2]*x)*(1-z) + (D[o+n*2]*(1-x) + D[o+n*2+2]*x)*z) / 24; }; return { ground: (x, z) => f(x, z, 0), shadow: (x, z) => f(x, z, 1) }; }
// Is everything in a box of land hidden behind a ridge? Looks along rays to points across its top; needs every one well blocked.
export function hiddenBehind(relief, p, lo, hi) {
  const y = hi.y + 26, n = 5; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const x = lo.x + (hi.x - lo.x)*a/(n-1), z = lo.z + (hi.z - lo.z)*b/(n-1), dx = x - p.x, dy = y - p.y, dz = z - p.z, L = Math.hypot(dx, dz); let shut = false;
    for (let s = 40; s < L - 20; s += s < 400 ? 24 : 40) { const t = s/L, q = p.y + dy*t; if (dy > 0 && q > 700) break; if (relief.ground(p.x + dx*t, p.z + dz*t) > q + 10) { shut = true; break; } } if (!shut) return false; }
  return true;
}
// Distance to the nearest rock or water in metres, used to steer away from it.
export function makeSDF({ head, view }) {
  const [nx, ny, nz] = SDF.n, D = view(Int8Array, head.sdf, nx*ny*nz), c = (v, m) => v < 0 ? 0 : v > m ? m : v;
  const f = (x, y, z) => { let d = rock(x, y, z); for (const [a, b, lo, hi, r] of SOLIDS) d = Math.min(d, Math.hypot(x - a, z - b, y < lo ? lo - y : y > hi ? y - hi : 0) - r); return d; };
  const rock = (x, y, z) => { x = c((x - SDF.min[0]) / SDF.cell, nx - 1.001); y = c((y - SDF.min[1]) / SDF.cell, ny - 1.001); z = c((z - SDF.min[2]) / SDF.cell, nz - 1.001); const i = x|0, j = y|0, k = z|0, o = i + j*nx + k*nx*ny, s = nx*ny; x -= i; y -= j; z -= k; const L = (a, b, t) => a + (b - a)*t; return L(L(L(D[o],D[o+1],x), L(D[o+nx],D[o+nx+1],x), y), L(L(D[o+s],D[o+s+1],x), L(D[o+s+nx],D[o+s+nx+1],x), y), z); };
  return { f, at: p => f(p.x, p.y, p.z), grad: (p, o, e = 9) => o.set(f(p.x+e,p.y,p.z)-f(p.x-e,p.y,p.z), f(p.x,p.y+e,p.z)-f(p.x,p.y-e,p.z), f(p.x,p.y,p.z+e)-f(p.x,p.y,p.z-e)) };
}
// How deep inside the mountain a point is: 0 outside, 1 well within the tunnel.
export function caveDepth(p) { if (p.x > -600 || p.x < -1720 || p.z < -1500 || p.z > -820) return 0; let b = 1e9, bx = 0; for (let i = 0; i < CAVE.length - 1; i++) { const a = CAVE[i], c = CAVE[i+1], dx = c[0]-a[0], dy = c[1]-a[1], dz = c[2]-a[2], t = Math.max(0, Math.min(1, ((p.x-a[0])*dx + (p.y-a[1])*dy + (p.z-a[2])*dz) / (dx*dx+dy*dy+dz*dz))), r = a[3] + (c[3]-a[3])*t, d = Math.hypot(p.x-a[0]-dx*t, p.y-a[1]-dy*t, p.z-a[2]-dz*t) / (r*1.5); if (d < b) { b = d; bx = a[0] + dx*t; } }
  const s = (a, b, x) => { x = Math.max(0, Math.min(1, (x-a)/(b-a))); return x*x*(3-2*x); }; return s(1.15, .9, b) * s(-740, -850, bx) * s(-1590, -1470, bx); }
