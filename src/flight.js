// How the glider flies. No three.js in here, so the tests can fly the whole tour without a browser.
import { ROUTE, THERMALS, BOUNDS, spline } from './world.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const CRUISE = 26, TOP = 64, MAX_BANK = .24, MAX_TURN = .50;

export class Tour {                                     // the scenic route, evenly spaced along its length
  constructor() { const p = spline(ROUTE, 24, true), s = [0]; for (let i = 1; i <= p.length; i++) { const a = p[i-1], b = p[i % p.length]; s.push(s[i-1] + Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2])); } this.p = p; this.s = s; this.length = s.at(-1); this.k = 0; }
  at(d) { d = ((d % this.length) + this.length) % this.length; let lo = 0, hi = this.p.length; while (hi - lo > 1) { const m = lo + hi >> 1; if (this.s[m] <= d) lo = m; else hi = m; } const t = (d - this.s[lo]) / (this.s[hi] - this.s[lo] || 1), a = this.p[lo], b = this.p[hi % this.p.length]; return a.map((v, i) => v + (b[i] - v) * t); }
  nearest(p) { let b = 1e18, r = 0; this.p.forEach((q, i) => { const d = (q[0]-p.x)**2 + ((q[1]-p.y)*1.6)**2 + (q[2]-p.z)**2; if (d < b) { b = d; r = this.s[i]; } }); return r; }
}
export function liftAt(x, y, z) { let up = 0; for (const [tx, tz, r, lo, hi, k] of THERMALS) { const q = Math.hypot(x - tx, z - tz) / r; if (q < 1.5) up += k * Math.exp(-q * q * 2.2) * sm(lo - 20, lo + 40, y) * (1 - sm(hi - 60, hi + 20, y)); } return up; }

export class Flight {
  constructor(sdf) { this.sdf = sdf; this.tour = new Tour(); this.p = { x: 0, y: 0, z: 0 }; this.push = { x: 0, y: 0, z: 0 }; this.g = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }; this.auto = false; this.u = 0; this.lift = 0; this.climb = 0; this.near = 99; this.veer = 1; this.veerT = 0; this.reset(0); }
  reset(d) { const a = this.tour.at(d), b = this.tour.at(d + 40); Object.assign(this.p, { x: a[0], y: a[1], z: a[2] }); this.yaw = Math.atan2(-(b[0]-a[0]), -(b[2]-a[2])); this.speed = CRUISE; this.gamma = 0; this.turn = 0; this.bank = 0; this.u = d; this.push.x = this.push.y = this.push.z = 0; this.power = 0; }
  engage(on) { this.auto = on; if (on) this.u = this.tour.nearest(this.p); }
  distance(x, y, z) { return Math.min(this.sdf.f(x, y, z), y); }
  // input: turn -1 (left)..1, climb -1..1, pace -1..1, hop = instant turn in radians
  step(dt, { turn = 0, climb = 0, pace = 0, hop = 0 } = {}) {
    const p = this.p; let want = -Math.sign(turn) * Math.abs(turn) ** 1.5 * MAX_TURN, P0 = this.auto ? 0 : Math.max(0, pace, pace > -.2 ? (climb - .3) * .8 : 0); this.power += (P0 - this.power) * Math.min(1, dt * 2.2); const E = this.power;   // engine: 0 is a silent glide. A firm pull back brings some in by itself, unless the throttle is held back
    let gw = climb * (climb > 0 ? .36 + .30 * E : .42), vw = CRUISE + (pace > 0 ? pace * (TOP - CRUISE - 2) : pace * 8);
    if (this.auto) {
      const here = this.tour.at(this.u), gap = Math.hypot(here[0]-p.x, here[1]-p.y, here[2]-p.z); if (gap < 60) this.u += this.speed * dt * (gap < 30 ? 1 : .6); else if (gap > 260) this.u = this.tour.nearest(p);
      const look = 34 + Math.min(gap, 40) * .5, t = this.tour.at(this.u + look), dx = t[0]-p.x, dy = t[1]-p.y, dz = t[2]-p.z, e = wrap(Math.atan2(-dx, -dz) - this.yaw), h = Math.max(20, Math.hypot(dx, dz)); want = clamp(e * 1.25, -MAX_TURN * .9, MAX_TURN * .9); gw = clamp(Math.atan2(dy, h), -.42, .52); vw = 24; }
    // turning eases in, holds, and settles
    this.turn += (want - this.turn) * Math.min(1, dt * (Math.abs(want) > Math.abs(this.turn) ? 1.9 : 2.6)); this.yaw = wrap(this.yaw + this.turn * dt + hop);
    this.bank += (clamp(this.turn / MAX_TURN, -1, 1) * MAX_BANK - this.bank) * Math.min(1, dt * 2.2);
    if (!this.auto && gw > 0) gw *= sm(15.5, 22, this.speed); this.gamma += (gw - this.gamma) * Math.min(1, dt * 1.5);
    this.speed += (clamp((vw - this.speed) * (.32 + .5 * E), -7, 4 + 9 * E) - (this.auto ? 0 : Math.sin(this.gamma) * (4.2 - 2.2 * E))) * dt; this.speed = clamp(this.speed, 14, TOP + 4);
    const cg = Math.cos(this.gamma), fx = -Math.sin(this.yaw) * cg, fy = Math.sin(this.gamma), fz = -Math.cos(this.yaw) * cg; this.lift += ((this.auto ? 0 : liftAt(p.x, p.y, p.z)) - this.lift) * Math.min(1, dt * 1.2);
    let vx = fx * this.speed, vy = fy * this.speed + this.lift - (this.auto ? 0 : .55 * (1 - E)), vz = fz * this.speed;
    // slide away from rock and water: feel ahead, bend the path, never stop
    const edge = sm(BOUNDS - 120, BOUNDS + 160, Math.hypot(p.x, p.z)); if (edge > 0) { const k = edge * 34 / Math.hypot(p.x, p.z); vx -= p.x * k; vz -= p.z * k; }   // a steady wind blows back from the edge of the world
    this.veerT -= dt;   // once it starts to turn away it keeps to that side, so corners cannot trap it
    const g = this.g, P = this.push, fast = Math.max(1, this.speed / 30), R = this.auto ? 15 : 27 * fast;   // the faster you go, the sooner it feels the rock
    let felt = 99; for (const [t, w] of [[0, 1], [.7, .8], [1.5, .55]]) { const x = p.x + vx*t, y = p.y + vy*t, z = p.z + vz*t, d = this.distance(x, y, z); felt = Math.min(felt, d + t * 6); if (d >= R) continue; this.grad(x, y, z); const k = (R - d) / R * w * dt * 46 * fast; P.x += g.x*k; P.y += g.y*k; P.z += g.z*k; const into = fx*g.x + fz*g.z; if (into < 0) { if (this.veerT <= 0) this.veer = edge > 0 ? -Math.sign(wrap(Math.atan2(p.x, p.z) - this.yaw)) || 1 : Math.sign(fx*g.z - fz*g.x) || 1; this.veerT = 1.2; this.yaw = wrap(this.yaw - this.veer * into * -1 * (R - d) / R * w * dt * 1.5); } }
    this.near += (felt - this.near) * Math.min(1, dt * 4); const dk = Math.exp(-dt * 1.5); P.x *= dk; P.y *= dk; P.z *= dk; vx += P.x; vy += P.y; vz += P.z;
    const r = Math.hypot(p.x, p.z); if (r > BOUNDS) { const home = Math.atan2(p.x, p.z), e = wrap(home - this.yaw); this.yaw = wrap(this.yaw + clamp(e, -1, 1) * dt * .7 * sm(BOUNDS, BOUNDS + 140, r)); } if (p.y > 930) vy -= (p.y - 930) * .4;
    p.x += vx * dt; p.y += vy * dt; p.z += vz * dt; this.climb += (vy - this.climb) * Math.min(1, dt * 2);
    for (let i = 0; i < 6; i++) { const d = this.distance(p.x, p.y, p.z); if (d >= 8) break; this.grad(p.x, p.y, p.z); const k = Math.min(1.2, 8 - d); p.x += g.x*k; p.y += g.y*k; p.z += g.z*k; }
  }
  grad(x, y, z) { const g = this.g, e = 8, d = (a, b, c) => this.distance(a, b, c); g.set(d(x+e,y,z) - d(x-e,y,z), d(x,y+e,z) - d(x,y-e,z), d(x,y,z+e) - d(x,y,z-e)); const l = Math.hypot(g.x, g.y, g.z); if (l < 1e-4) g.set(0, 1, 0); else g.set(g.x/l, g.y/l, g.z/l); return g; }
}
