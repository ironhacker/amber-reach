// How the dragons decide where to go. No three.js, so the tests can follow them round the world.
// Each keeps to its own part of the sky. Now and then, if you are near, one comes over for a look and then goes home.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), len = v => Math.hypot(v[0], v[1], v[2]);
export const LENGTH = 34, NODES = 20, STEP = 1;         // metres from nose to tail; points along the spine sent to the shader
export const HOMES = [                                   // centre, radii of the loop, height swing, colour
  { name: 'gold',    at: [420, 750, -1180], r: [820, 420], rise: 40, hue: [[.62,.36,.09], [.95,.70,.34]] },
  { name: 'crimson', at: [-2060, 175, -180], r: [250, 640], rise: 45, hue: [[.42,.055,.045], [.86,.44,.26]] },
  { name: 'jade',    at: [330, 455, 640],  r: [980, 330], rise: 40, hue: [[.045,.19,.15], [.66,.66,.38]] },
];
export class Dragon {
  constructor(home, sdf, rnd = Math.random, k = 0) { this.home = home; this.sdf = sdf; this.rnd = rnd; this.a = k*2.1 + 1; this.p = this.loop(this.a); const q = this.loop(this.a + .02); this.yaw = Math.atan2(-(q[0]-this.p[0]), -(q[2]-this.p[2])); this.pitch = 0; this.turn = 0; this.speed = 19; this.wait = 25 + k*20 + rnd()*30; this.visit = 0; this.beat = 0; this.flap = .8; this.fire = -1; this.nextFire = 12 + rnd()*20; this.trail = []; const f = this.dir(); for (let i = 0; i <= LENGTH/STEP + 4; i++) this.trail.push([this.p[0]-f[0]*i, this.p[1]-f[1]*i, this.p[2]-f[2]*i]); this.odo = 0; }
  loop(a) { const h = this.home; return [h.at[0] + Math.cos(a)*h.r[0], h.at[1] + Math.sin(a*2 + h.r[0])*h.rise, h.at[2] + Math.sin(a)*h.r[1]]; }
  dir() { const c = Math.cos(this.pitch); return [-Math.sin(this.yaw)*c, Math.sin(this.pitch), -Math.cos(this.yaw)*c]; }
  // you = { p: {x,y,z}, yaw, speed } or null when nobody may be visited (in the cave, in the menu)
  step(dt, you) {
    let goal, want = 19; const p = this.p, d = you ? Math.hypot(you.p.x-p[0], you.p.y-p[1], you.p.z-p[2]) : 1e9;
    if (this.visit > 0) { this.visit -= dt; if (!you || d > 900) this.visit = 0; if (this.visit <= 0) this.wait = 70 + this.rnd()*110; }
    else if ((this.wait -= dt) < 0 && d < 620) { this.visit = 20 + this.rnd()*16; this.side = this.rnd() < .5 ? -1 : 1; this.gap = 38 + this.rnd()*26; this.up = -6 + this.rnd()*22; }
    if (this.visit > 0) { // draw level, a wingspan or two away, slide past, then lift off and away
      const fx = -Math.sin(you.yaw), fz = -Math.cos(you.yaw), ahead = 95 - Math.min(1, this.visit/14)*62; goal = [you.p.x + fx*ahead - fz*this.gap*this.side, you.p.y + this.up, you.p.z + fz*ahead + fx*this.gap*this.side]; const g = [goal[0]-p[0], goal[1]-p[1], goal[2]-p[2]], along = g[0]*fx + g[2]*fz; want = clamp(you.speed + along*.16, 13, 58); goal = [goal[0] + fx*45, goal[1], goal[2] + fz*45]; }
    else { const q = this.loop(this.a), far = Math.hypot(q[0]-p[0], q[2]-p[2]); if (far < 150) this.a += dt*19/((this.home.r[0]+this.home.r[1])*.52); goal = this.loop(this.a + .14); if (far > 400) want = 27; }
    const f = this.dir(); let yaw = Math.atan2(-(goal[0]-p[0]), -(goal[2]-p[2])), pit = clamp(Math.atan2(goal[1]-p[1], Math.max(45, Math.hypot(goal[0]-p[0], goal[2]-p[2]))), -.45, .5), rate = .42;
    // steer round land, and never crowd the glider
    let push = 0; for (const t of [0, 1.6, 3.4]) { const x = p[0]+f[0]*this.speed*t, y = p[1]+f[1]*this.speed*t, z = p[2]+f[2]*this.speed*t, s = Math.min(this.sdf.f(x,y,z), y), R = 52; if (s < R) { const e = 12, g = [this.sdf.f(x+e,y,z)-this.sdf.f(x-e,y,z), this.sdf.f(x,y+e,z)-this.sdf.f(x,y-e,z)+(y < R ? 6 : 0), this.sdf.f(x,y,z+e)-this.sdf.f(x,y,z-e)], l = len(g)||1, k = (R-s)/R; push = Math.max(push, k); pit = Math.max(pit, .75*Math.min(1, k*2.2)); if (Math.hypot(g[0],g[2])/l > .3) { const e = wrap(Math.atan2(-g[0],-g[2]) - this.yaw); yaw = this.yaw + clamp(e, -1, 1)*(.4 + k); } rate = .42 + k*.6; } }
    if (you && d < 34) { const e = wrap(Math.atan2(-(p[0]-you.p.x), -(p[2]-you.p.z)) - this.yaw); yaw = this.yaw + clamp(e, -1, 1); rate = .9; }
    const w = clamp(wrap(yaw - this.yaw)*1.1, -rate, rate); this.turn += (w - this.turn)*Math.min(1, dt*1.6); this.yaw = wrap(this.yaw + this.turn*dt); this.pitch += clamp(pit - this.pitch, -.5, .5)*Math.min(1, dt*(1.1 + push*2)); this.speed += clamp(want - this.speed, -6, 7)*Math.min(1, dt*1.4);
    // beats harder when climbing or hurrying, glides on the way down
    const work = clamp(.38 + this.pitch*1.8 + (want - this.speed)*.10 + .30*Math.sin(this.a*23 + this.odo*.011), .05, 1); this.flap += (work - this.flap)*Math.min(1, dt*1.2); this.beat += dt*(2.0 + this.flap*1.9);
    const g = this.dir(), q = this.speed*dt; let cx = 0, cy = 0, cz = 0; if (you && d < 26) { const k = (26-d)*dt*1.5/Math.max(d, 1); cx = (p[0]-you.p.x)*k; cy = (p[1]-you.p.y)*k; cz = (p[2]-you.p.z)*k; }
    p[0] += g[0]*q + cx; p[1] += g[1]*q + Math.cos(this.beat)*this.flap*-.9*dt + cy; p[2] += g[2]*q + cz; this.odo += q;
    const s0 = Math.min(this.sdf.f(p[0],p[1],p[2]), p[1]); if (s0 < 16) p[1] += (16 - s0)*Math.min(1, dt*2);
    if ((this.nextFire -= dt) < 0) { const to = you ? [(you.p.x-p[0])/d, (you.p.y-p[1])/d, (you.p.z-p[2])/d] : g; if (d > 90 || to[0]*g[0]+to[1]*g[1]+to[2]*g[2] < .3) { this.fire = 0; this.nextFire = 22 + this.rnd()*34; } else this.nextFire = 2; } if (this.fire >= 0 && (this.fire += dt) > 3.4) this.fire = -1;
    // the body follows where the head has been
    const T = this.trail; for (let k = 0; k < 8; k++) { const l = Math.hypot(p[0]-T[0][0], p[1]-T[0][1], p[2]-T[0][2]); if (l < STEP) break; const u = STEP/l, t = T.pop(); for (let i = 0; i < 3; i++) t[i] = T[0][i] + (p[i]-T[0][i])*u; T.unshift(t); }
    this.away = d; }
  spine(out) { // evenly spaced points from the nose back to the tail
    const T = this.trail, p = this.p, l0 = Math.hypot(p[0]-T[0][0], p[1]-T[0][1], p[2]-T[0][2]); for (let i = 0; i < NODES; i++) { const s = i/(NODES-1)*LENGTH; let a, b, t; if (s <= l0) { a = p; b = T[0]; t = l0 ? s/l0 : 0; } else { const q = (s-l0)/STEP, k = Math.min(T.length-2, q|0); a = T[k]; b = T[k+1]; t = q-k; } for (let c = 0; c < 3; c++) out[i*3+c] = a[c] + (b[c]-a[c])*t; } return out; }
}
