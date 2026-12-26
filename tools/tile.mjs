// Worker: meshes, lights and simplifies one terrain tile at a time, and paints rows of the ground map.
import { parentPort, workerData } from 'node:worker_threads';
import { MeshoptSimplifier } from 'meshoptimizer';
import { TILE, TILES, HALF, SUN, SUN_COLOR, SDF, LIGHT_SCALE, norm, rng, CAVE } from '../src/world.js';
import { CELL, N, bil, density, islandSdf, stackSdf, caveAir, coastX, islandTop } from './height.mjs';
import { ISLANDS } from '../src/world.js';
import { clamp, lerp, sstep, noise, noise2, mix3, fbm } from './noise.mjs';
import { rock, ground, snowAt } from './colour.mjs';

const g = workerData, HV = 4, Y0 = -64, NY = 292, M = TILE / HV, NX = M + 3;
const F = new Float32Array(NX * NY * NX), sx = 1, sy = NX, sz = NX * NY;
export const sdfAt = (x, y, z) => { const [nx, ny, nz] = SDF.n, c = SDF.cell; x = clamp((x - SDF.min[0]) / c, 0, nx - 1.001); y = clamp((y - SDF.min[1]) / c, 0, ny - 1.001); z = clamp((z - SDF.min[2]) / c, 0, nz - 1.001);
  const i = x | 0, j = y | 0, k = z | 0, o = i + j * nx + k * nx * ny, A = g.sdf, s = nx * ny; x -= i; y -= j; z -= k; return lerp(lerp(lerp(A[o], A[o+1], x), lerp(A[o+nx], A[o+nx+1], x), y), lerp(lerp(A[o+s], A[o+s+1], x), lerp(A[o+s+nx], A[o+s+nx+1], x), y), z); };
const mapAt = (A, n, ch, x, z, q) => { const i = clamp(((x + HALF) / (2 * HALF) * n) | 0, 0, n - 1), j = clamp(((z + HALF) / (2 * HALF) * n) | 0, 0, n - 1); return A[(i + j * n) * ch + q]; };
export const shadowTop = (x, z) => { const n = g.SN; x = clamp((x + HALF) / (2 * HALF) * n - .5, 0, n - 1.001); z = clamp((z + HALF) / (2 * HALF) * n - .5, 0, n - 1.001); const i = x | 0, j = z | 0, o = i + j * n; x -= i; z -= j; const A = g.shade; return lerp(lerp(A[o], A[o+1], x), lerp(A[o+n], A[o+n+1], x), z); };

function mesh(t) {
  const X0 = -HALF + (t % TILES) * TILE - HV, Z0 = -HALF + (t / TILES | 0) * TILE - HV, isl = ISLANDS.some(I => Math.abs(I[0] - X0 - 160) < 160 + I[3] * 2 && Math.abs(I[2] - Z0 - 160) < 160 + I[3] * 2), cav = X0 < -480 && X0 > -2240 && Z0 < -780 && Z0 > -1800;
  for (let k = 0; k < NX; k++) for (let i = 0; i < NX; i++) { const x = X0 + i * HV, z = Z0 + k * HV, h = bil(g.H, x, z), q = Math.sqrt(1 + Math.min(3.2, bil(g.G, x, z)) ** 2), st = stackSdf(x, 30, z) < 60 || stackSdf(x, 165, z) < 60;
    for (let j = 0; j < NY; j++) { const y = Y0 + j * HV, a = (y - h) / q; F[i + j*sy + k*sz] = Math.abs(a) < 22 || st && y < 240 || isl && y > 330 && y < 860 || cav && y < h + 40 && y > 40 ? density(g, x, y, z) : a; } }
  const at = (x, y, z) => { x = clamp((x - X0) / HV, 0, NX - 1.001); y = clamp((y - Y0) / HV, 0, NY - 1.001); z = clamp((z - Z0) / HV, 0, NX - 1.001); const i = x | 0, j = y | 0, k = z | 0, o = i + j*sy + k*sz; x -= i; y -= j; z -= k; return lerp(lerp(lerp(F[o],F[o+1],x), lerp(F[o+sy],F[o+sy+1],x), y), lerp(lerp(F[o+sz],F[o+sz+1],x), lerp(F[o+sz+sy],F[o+sz+sy+1],x), y), z); };
  const VI = new Int32Array(NX * NY * NX).fill(-1), P = [], Nr = [], Q = [], c = new Float32Array(8);
  for (let k = 0; k < NX - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const o = i + j*sy + k*sz; let m = 0; for (let q = 0; q < 8; q++) { const v = c[q] = F[o + (q&1) + (q>>1&1)*sy + (q>>2)*sz]; if (v > 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, n = 0; for (let q = 0; q < 8; q++) for (const ax of [1,2,4]) if (!(q & ax)) { const a = c[q], b = c[q|ax]; if (a > 0 === b > 0) continue; const s = a / (a - b); x += (q&1) + (ax === 1 ? s : 0); y += (q>>1&1) + (ax === 2 ? s : 0); z += (q>>2) + (ax === 4 ? s : 0); n++; }
    VI[o] = P.length / 3; P.push(X0 + (i + x/n) * HV, Y0 + (j + y/n) * HV, Z0 + (k + z/n) * HV); }
  for (let k = 1; k < NX - 2; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 2; i++) { const o = i + j*sy + k*sz, a = F[o] > 0; for (const [d, u, v] of [[sx,sy,sz],[sy,sz,sx],[sz,sx,sy]]) if (a !== F[o+d] > 0) { const q = [VI[o-u-v], VI[o-v], VI[o], VI[o-u]]; if (q.some(e => e < 0) || q.every(e => P[e*3+1] < -13)) continue; Q.push(...(a ? q.reverse() : q)); } }
  // keep only used vertices
  const map = new Int32Array(P.length / 3).fill(-1), pos = [], idx = []; for (const v of Q) { if (map[v] < 0) { map[v] = pos.length / 3; pos.push(P[v*3], P[v*3+1], P[v*3+2]); } idx.push(map[v]); }
  const nv = pos.length / 3, tri = new Uint32Array(idx.length * 1.5), nor = new Float32Array(nv * 3), ao = new Float32Array(nv);
  const len = (a, b) => (pos[a*3]-pos[b*3])**2 + (pos[a*3+1]-pos[b*3+1])**2 + (pos[a*3+2]-pos[b*3+2])**2; for (let q = 0, w = 0; q < idx.length; q += 4) { const [a, b, d, e] = [idx[q], idx[q+1], idx[q+2], idx[q+3]]; for (const v of len(a, d) < len(b, e) ? [a,b,d,a,d,e] : [a,b,e,b,d,e]) tri[w++] = v; }
  for (let v = 0; v < nv; v++) { const x = pos[v*3], y = pos[v*3+1], z = pos[v*3+2], e = 2.6, n = norm([at(x+e,y,z)-at(x-e,y,z), at(x,y+e,z)-at(x,y-e,z), at(x,y,z+e)-at(x,y,z-e)]); nor.set(n, v*3); let a = 0; for (const [s, w] of [[3,.35],[6.5,.35],[11,.3]]) a += w * clamp(at(x+n[0]*s, y+n[1]*s, z+n[2]*s) / s * 1.25); ao[v] = a; }
  return { pos: new Float32Array(pos), nor, ao, tri };
}
const DIRS = []; for (let i = 0; i < 256; i++) { const y = 1 - 2 * (i + .5) / 256, r = Math.sqrt(1 - y * y), a = i * 2.39996; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
export function sky(d) { const s = Math.max(0, d[0]*SUN[0] + d[1]*SUN[1] + d[2]*SUN[2]), h = Math.pow(1 - Math.max(0, d[1]), 3), w = s ** 4; if (d[1] < 0) return [.42 + w, .34 + w * .5, .30 + w * .2]; return [lerp(.30, .86, h) + 1.5 * w, lerp(.46, .66, h) + .75 * w, lerp(.86, .66, h) + .22 * w]; }
function light(t, { pos, nor, ao }) {
  const nv = pos.length / 3, L = new Float32Array(nv * 3), sun = new Float32Array(nv), alb = new Float32Array(nv * 3), ext = new Float32Array(nv * 4), R = rng(t + 11), cx = -HALF + (t % TILES + .5) * TILE, cz = -HALF + ((t / TILES | 0) + .5) * TILE, lights = g.lights.filter(l => Math.abs(l.p[0] - cx) < 160 + l.r && Math.abs(l.p[2] - cz) < 160 + l.r);
  for (let v = 0; v < nv; v++) {
    const x = pos[v*3], y = pos[v*3+1], z = pos[v*3+2], nx = nor[v*3], ny = nor[v*3+1], nz = nor[v*3+2], h = bil(g.H, x, z), k = bil(g.K, x, z), isl = y > 330 && islandSdf(x, y, z) < 5, stack = stackSdf(x, y, z) < 4, ca = caveAir(x, y, z), cave = ca > -9 && y < h - 4 && x > -1800;
    const coast = sstep(300, 90, x - coastX(z)) * sstep(190, 100, y) * (x < 0 ? 1 : 0); let c = rock(x, y, z, Math.max(k, stack && x > -1700 ? 1 : 0), stack && x < -1700 ? 1 : coast, isl), glow = 0;
    const top = !isl && !stack && !cave && Math.abs(y - h) < 5 ? sstep(.35, .6, ny) : 0;
    if (isl) { const gr = sstep(.45, .75, ny + .15 * noise2(x / 9, z / 9)); c = mix3(c, mix3([.24,.34,.09], [.50,.44,.15], clamp(.5 + fbm(x / 40, z / 40, 3))), gr); const vine = sstep(.1, .5, noise(x / 9, y / 70, z / 9)) * (1 - gr) * sstep(-.6, .1, ny); c = mix3(c, [.16,.25,.07], vine * .8); }
    if (cave) { const q = clamp(.5 + 1.1 * noise(x / 28, y / 22, z / 28)); c = mix3([.30,.20,.17], [.62,.45,.33], q); const vein = sstep(.80, .96, 1 - 2 * Math.abs(noise(x / 34, y / 30, z / 34 + 60))) * sstep(-.25, .2, noise(x / 70 + 30, y / 60, z / 70)); glow = vein; }
    c = mix3(c, [.92,.92,.97], snowAt(x, y, z, ny + .24) * (cave || isl ? 0 : 1)); alb.set(c, v*3); ext.set([glow, k, cave ? 1 : 0, top], v*4);
    // sun
    const px = x + nx * 5, py = y + ny * 5 + 1, pz = z + nz * 5; let s;
    if (cave || isl || y > 330 && ISLANDS.some(I => Math.hypot(I[0] - x, I[2] - z) < 900)) { s = 0; for (let q = 0; q < 3; q++) { let e = 7, hit = 0; const j = (q - 1) * .02; while (e < 1100) { const X = px + (SUN[0] + j) * e, Y = py + (SUN[1] + j * .5) * e, Z = pz + (SUN[2] - j) * e; if (Y > 1080) break; const d = sdfAt(X, Y, Z); if (d < 1.5 && (d < -4 || density(g, X, Y, Z) < 0)) { hit = 1; break; } e += clamp(d * .8, 3, 60); } s += (1 - hit) / 3; } }
    else s = sstep(-3, 3, py - shadowTop(px, pz));
    if (stack || top < .5) { const X = x + nx * 6, Z = z + nz * 6; let e = 4; while (e < 160 && s > 0) { if (stackSdf(X + SUN[0]*e, py + SUN[1]*e, Z + SUN[2]*e) < 0) s = 0; e += 6; } }
    sun[v] = s;
    // sky and light bounced off the land
    let r = 0, gg = 0, b = 0, w = 0; const st = R() * 256 | 0; for (let q = 0; q < 64; q++) { const d = DIRS[(st + q * 4) & 255], cs = d[0]*nx + d[1]*ny + d[2]*nz; if (cs <= .03) continue; w += cs; let e = 9, hit = false, X, Y, Z;
      while (e < 900) { X = px + d[0]*e; Y = py + d[1]*e; Z = pz + d[2]*e; if (Y > 1080 || Y < -40) break; const f = sdfAt(X, Y, Z); if (f < 1.2) { hit = true; break; } e += clamp(f * .85, 5, 120); }
      if (!hit) { const S = cave && ny > 2 ? [0,0,0] : sky(d); r += S[0]*cs; gg += S[1]*cs; b += S[2]*cs; continue; }
      const H = bil(g.H, X, Z), inC = cave && Y < H - 12; if (inC) { r += .010*cs; gg += .012*cs; b += .016*cs; continue; }
      const kk = bil(g.K, X, Z), a = kk > .05 ? [.62,.33,.18] : [mapAt(g.alb, 512, 3, X, Z, 0), mapAt(g.alb, 512, 3, X, Z, 1), mapAt(g.alb, 512, 3, X, Z, 2)], E = 8, dn = norm([sdfAt(X+E,Y,Z)-sdfAt(X-E,Y,Z), sdfAt(X,Y+E,Z)-sdfAt(X,Y-E,Z), sdfAt(X,Y,Z+E)-sdfAt(X,Y,Z-E)]), nl = Math.max(0, dn[0]*SUN[0] + dn[1]*SUN[1] + dn[2]*SUN[2]) * sstep(-12, 12, Y + 6 - shadowTop(X + dn[0]*8, Z + dn[2]*8));
      r += a[0] * (SUN_COLOR[0]*nl + 1.0) / 3.14 * 1.25 * cs; gg += a[1] * (SUN_COLOR[1]*nl + 1.05) / 3.14 * 1.25 * cs; b += a[2] * (SUN_COLOR[2]*nl + 1.3) / 3.14 * 1.25 * cs; }
    const m = Math.PI / (w || 1); L[v*3] = r*m; L[v*3+1] = gg*m; L[v*3+2] = b*m;
    if (cave) for (const l of lights) { const dx = l.p[0]-x, dy = l.p[1]-y, dz = l.p[2]-z, d2 = dx*dx + dy*dy + dz*dz; if (d2 > l.r*l.r) continue; const d = Math.sqrt(d2), cs = (nx*dx + ny*dy + nz*dz) / (d || 1) * .7 + .3; if (cs <= 0) continue; const f = cs / (1 + d2 * .012) * (1 - d / l.r) ** 2; for (let q = 0; q < 3; q++) L[v*3+q] += l.c[q] * f; }
  }
  return { L, sun, alb, ext };
}
await MeshoptSimplifier.ready;
function pack(t, { pos, nor, ao, tri }, { L, sun, alb, ext }) {
  // smooth the ray-traced light a little along the mesh
  const nv = pos.length / 3; for (let it = 0; it < 3; it++) { const s = L.slice(), c = new Float32Array(nv).fill(1); for (let i = 0; i < tri.length; i += 3) for (let e = 0; e < 3; e++) { const a = tri[i+e], b = tri[i+(e+1)%3]; for (let q = 0; q < 3; q++) { s[a*3+q] += L[b*3+q]; s[b*3+q] += L[a*3+q]; } c[a]++; c[b]++; } for (let v = 0; v < nv; v++) for (let q = 0; q < 3; q++) L[v*3+q] = s[v*3+q] / c[v]; }
  const at = new Float32Array(nv * 8); for (let v = 0; v < nv; v++) { const tp = ext[v*4+3]; at.set([nor[v*3], nor[v*3+1], nor[v*3+2], ao[v] * (1 - tp * .6), sun[v] * (1 - tp), alb[v*3] * (1 - tp), alb[v*3+1] * (1 - tp), Math.sqrt((L[v*3] + L[v*3+1]) / 4)], v*8); }
  const S = MeshoptSimplifier, simp = (src, e, w) => S.simplifyWithAttributes(src, pos, 3, at, 8, w, null, 0, e, ['ErrorAbsolute'])[0];
  const l0 = simp(tri, .9, [.32,.32,.32,.2,.5,.3,.3,.35]), l1 = simp(l0, 2.6, [.4,.4,.4,.2,.8,.35,.35,.4]), l2 = simp(l1, 8, [.6,.6,.6,.2,1.4,.4,.4,.5]);
  const map = new Int32Array(nv).fill(-1), vs = [], drop = [], use = v => map[v] < 0 ? (map[v] = (drop.push(0), vs.push(v) - 1)) : map[v];
  // tiles of different detail meet without gaps: every open edge gets a short skirt tucked under the surface
  const lod = (tris, depth) => { const o = Array.from(tris, use), open = new Map(); for (let i = 0; i < tris.length; i += 3) for (let e = 0; e < 3; e++) { const a = tris[i+e], b = tris[i+(e+1)%3], k = b * nv + a; if (open.has(k)) open.delete(k); else open.set(a * nv + b, [a, b]); } const sk = new Map(), down = v => { if (!sk.has(v)) { sk.set(v, vs.push(v) - 1); drop.push(depth); } return sk.get(v); }; for (const [a, b] of open.values()) { const A = down(a), B = down(b); o.push(map[b], map[a], A, map[b], A, B); } return o; };
  const i2 = lod(l2, 14), i1 = lod(l1, 7), i0 = lod(l0, 3), n = vs.length; if (n > 65535) throw Error('tile too big ' + n);
  const lo = [1e9,1e9,1e9], hi = [-1e9,-1e9,-1e9]; for (const v of vs) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], pos[v*3+q] - (q === 1 ? 20 : 0)); hi[q] = Math.max(hi[q], pos[v*3+q]); } const size = Math.max(...hi.map((h, q) => h - lo[q]), 1);
  const p = new Uint16Array(n*4), nm = new Int8Array(n*4), al = new Uint8Array(n*4), li = new Uint8Array(n*4), ex = new Uint8Array(n*4), B = x => Math.round(255 * clamp(x));
  vs.forEach((v, i) => { for (let q = 0; q < 3; q++) { p[i*4+q] = Math.round(clamp((pos[v*3+q] - (nor[v*3+q] * .7 + (q === 1 ? .7 : 0)) * drop[i] - lo[q]) / size) * 65535); nm[i*4+q] = Math.round(127 * nor[v*3+q]); al[i*4+q] = B(Math.sqrt(alb[v*3+q])); li[i*4+q] = B(Math.sqrt(L[v*3+q] / LIGHT_SCALE)); } nm[i*4+3] = Math.round(127 * clamp(ao[v])); li[i*4+3] = B(sun[v]); for (let q = 0; q < 4; q++) ex[i*4+q] = B(ext[v*4+q]); });
  return { lo, hi, size, nv: n, counts: [i0.length, i1.length, i2.length], buf: [p, nm, al, li, ex, new Uint16Array([...i0, ...i1, ...i2])] };
}
const cache = new Map();
parentPort.on('message', ({ id, job, arg }) => { let out;
  if (job === 'mesh') { const m = mesh(arg); cache.set(arg, m); out = { pos: m.pos, nor: m.nor, n: m.tri.length / 3 }; }
  if (job === 'sync') { Object.assign(g, arg); out = 1; }
  if (job === 'light') { const m = cache.get(arg); out = m && m.tri.length ? pack(arg, m, light(arg, m)) : null; cache.delete(arg); }
  if (job === 'paint') { const [j0, j1, S] = arg, c = [0,0,0], step = 2 * HALF / S; for (let j = j0; j < j1; j++) for (let i = 0; i < S; i++) { const x = (i + .5) * step - HALF, z = (j + .5) * step - HALF, h = bil(g.H, x, z), gx = (bil(g.H, x + 3, z) - bil(g.H, x - 3, z)) / 6, gz = (bil(g.H, x, z + 3) - bil(g.H, x, z - 3)) / 6; ground(x, z, h, 1 / Math.sqrt(1 + gx*gx + gz*gz), bil(g.K, x, z), 0, c); const o = (i + j * S) * 4; for (let q = 0; q < 3; q++) g.map[o+q] = Math.round(255 * Math.sqrt(c[q])); } out = 1; }
  parentPort.postMessage({ id, out }); });
